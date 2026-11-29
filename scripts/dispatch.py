"""Constraint-checked battery dispatch and its no-battery baseline."""
from collections import defaultdict
import math

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import lil_matrix


def number(value, name, minimum=0, maximum=1e9):
    value = float(value)
    if not math.isfinite(value) or not minimum <= value <= maximum:
        raise ValueError(f'{name} must be between {minimum} and {maximum}.')
    return value


def no_battery(g,d,export_limit):
    self_use = min(g,d)
    export = min(g-self_use,export_limit)
    return d-self_use,export,max(0,g-self_use-export),self_use


def dispatch(aligned, hours, config, rates, settings):
    n=len(aligned)
    if n>360:
        raise ValueError('Optimize at most 360 periods per run; choose a shorter horizon or a coarser resolution.')
    cap=config['battery_kwh']
    reserve=config['reserve_kwh']
    initial=number(settings.get('initial_soc_kwh',reserve),'initial battery state',reserve,cap)
    terminal=number(settings.get('terminal_soc_kwh',initial),'terminal reserve',reserve,cap)
    eta=config['battery_efficiency']
    imax=config['grid_import_kw']*hours
    emax=config['grid_export_kw']*hours
    cmax=config['charge_kw']*hours if cap else 0
    dmax=config['discharge_kw']*hours if cap else 0
    months=sorted({row[0][:7] for row in aligned})
    idx={m:8*n+i for i,m in enumerate(months)}
    size=8*n+len(months)
    cost=np.zeros(size)
    ub=np.zeros(size)
    lb=np.zeros(size)
    flags=np.zeros(size,dtype=int)
    a=lil_matrix((7*n+1,size))
    lower=np.full(7*n+1,-np.inf)
    upper=np.full(7*n+1,np.inf)
    for i,((period,g,d,*_),(buy,sell)) in enumerate(zip(aligned,rates,strict=True)):
        imp,exp,ch,dis,soc,curt,grid_mode,batt_mode=range(8*i,8*i+8)
        peak=idx[period[:7]]
        charge_limit=min(cmax,max(0,g-d)) if settings.get('solar_only_charge') else cmax
        ub[8*i:8*i+8]=[imax,emax,charge_limit,dmax,cap,g,1,1]
        lb[soc]=reserve
        flags[grid_mode]=flags[batt_mode]=1
        cost[imp],cost[exp],cost[curt]=buy,-sell,1e-7
        cycle=number(settings.get('cycling_cost_per_kwh',.001),'cycling cost')
        cost[ch]=cost[dis]=cycle
        cost[peak]=config['demand_charge_per_kw']
        ub[peak]=config['grid_import_kw']
        j=7*i
        for col,value in [(imp,1),(exp,-1),(ch,-1),(dis,1),(curt,-1)]:
            a[j,col]=value
        lower[j]=upper[j]=d-g
        a[j+1,soc],a[j+1,ch],a[j+1,dis]=1,-eta,1/eta
        if i:
            a[j+1,soc-8]=-1
        lower[j+1]=upper[j+1]=initial if i==0 else 0
        a[j+2,imp],a[j+2,grid_mode]=1,-imax
        a[j+3,exp],a[j+3,grid_mode]=1,emax
        a[j+4,ch],a[j+4,batt_mode]=1,-cmax
        a[j+5,dis],a[j+5,batt_mode]=1,dmax
        a[j+6,imp],a[j+6,peak]=1/hours,-1
        upper[j+2:j+7]=[0,emax,0,dmax,0]
    a[-1,8*(n-1)+4]=1
    lower[-1]=terminal
    solved=milp(cost,integrality=flags,bounds=Bounds(lb,ub),
                constraints=LinearConstraint(a.tocsr(),lower,upper),options={'time_limit':12})
    if not solved.success or solved.x is None:
        raise ValueError('No verified optimal dispatch within limits. Check import capacity, battery reserve or use a shorter horizon.')
    actual=a.tocsr()@solved.x
    if np.max(np.maximum(lower-actual,actual-upper))>1e-6 or np.max(np.maximum(lb-solved.x,solved.x-ub))>1e-6:
        raise ValueError('The proposed grid schedule exceeded the numerical verification tolerance.')
    output=[]
    baseline=0
    feasible=True
    peaks=defaultdict(float)
    for i,((period,g,d,*_),(buy,sell)) in enumerate(zip(aligned,rates,strict=True)):
        imp,exp,ch,dis,soc,curt=map(float,solved.x[8*i:8*i+6])
        bi,be,_,_=no_battery(g,d,emax)
        feasible &= bi<=imax+1e-6
        peaks[period[:7]]=max(peaks[period[:7]],bi/hours)
        baseline+=bi*buy-be*sell
        output.append({'period':period,'generation_kwh':g,'demand_kwh':d,'net_load_kwh':d-g,'import_kwh':imp,
                       'export_kwh':exp,'charge_kwh':ch,'discharge_kwh':dis,'soc_kwh':soc,'curtailment_kwh':curt})
    baseline+=sum(peaks.values())*config['demand_charge_per_kw']
    energy_cost=sum(r['import_kwh']*buy-r['export_kwh']*sell for r,(buy,sell) in zip(output,rates,strict=True))
    demand_cost=sum(float(solved.x[i]) for i in idx.values())*config['demand_charge_per_kw']
    cycling_cost=sum(r['charge_kwh']+r['discharge_kwh'] for r in output)*cycle
    return {'schedule':output,'cost':energy_cost+demand_cost+cycling_cost,'baseline_cost':baseline if feasible else None,
            'currency':config['currency'],'breakdown':{'energy':energy_cost,'demand':demand_cost,'cycling':cycling_cost},
            'initial_soc_kwh':initial,'terminal_reserve_kwh':terminal,'currency_basis':'Within modeled periods only.',
            'battery_throughput_kwh':sum(r['charge_kwh']+r['discharge_kwh'] for r in output),
            'max_energy_imbalance_kwh':max(abs(r['generation_kwh']+r['import_kwh']+r['discharge_kwh']-r['demand_kwh']-r['export_kwh']-r['charge_kwh']-r['curtailment_kwh']) for r in output),
            'advisory_only':True}
