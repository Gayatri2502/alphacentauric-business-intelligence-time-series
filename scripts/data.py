from pathlib import Path
import json
import pandas as pd

directory=Path(__file__).parent
root=directory.parent
source=root/'public/downloads/final-solar-workbook.xlsx'
zone='Asia/Kolkata'
with pd.ExcelFile(source) as w:
    last={}
    for k in ('generation','demand','grid','weather','inverter','battery'):
        df=w.parse(k)
        df['timestamp']=pd.to_datetime(df.timestamp,utc=True).dt.tz_convert(zone)
        last[k]=df.tail(96*3*(4 if k=='inverter' else 1)).copy()
existing=json.loads((root/'data/six-month-baseline.json').read_text())['results']
days={}
for day,d in last['generation'].groupby(last['generation'].timestamp.dt.date):
    day=str(day)
    def select(k):
        f=last[k]
        return f[f.timestamp.dt.strftime('%Y-%m-%d').eq(day)].set_index('timestamp')
    d=d.set_index('timestamp')
    g,b,i=map(select,('grid','battery','inverter'))
    aligned=pd.concat([d[['ac_kw','expected_kw','poa_w_m2']], (g.import_kwh-g.export_kwh).mul(4).rename('exchange'), b.soc_kwh],axis=1)
    inverter=i.assign(specific=i.ac_kw/i.rated_kw).pivot(columns='device',values='specific').reindex(d.index)
    daylight=d.poa_w_m2.gt(50)
    alerts=i[i.fault_code.notna() & i.fault_code.astype(str).str.strip().ne('')].reset_index()
    alerts['time']=alerts.timestamp.dt.strftime('%H:%M')
    days[day]={'power':aligned.round(3).to_dict('list'),'heat':inverter.round(3).to_dict('list'),
               'metrics':{'energy':round(d.generation_kwh.sum(),1),'expected':round(d.expected_kw.sum()/4,1),'exchange':round(g.import_kwh.sum()-g.export_kwh.sum(),1),
               'availability':round(d.loc[daylight,'availability_pct'].mean(),1),'exportRevenue':round(g.actual_revenue.sum(),2)},
               'alerts':alerts[['time','device','fault_code']].astype(str).to_dict('records')}
summary={}
for key,r in existing.items():
    t=r['report']['final_test']
    f=pd.DataFrame(r['forecast'])
    dates=pd.to_datetime(f.period,utc=True).dt.tz_convert(zone).dt.strftime('%Y-%m-%d')
    summary[key]={'model':r['report']['model'],'points':len(f),'dates':dates.tolist(),
      'forecast':f.forecast.round(2).tolist(),'lower':f.lower.round(2).tolist(),'upper':f.upper.round(2).tolist(),
      'mwh':round(f.forecast.sum()/1000,1),'mae':round(t['mae'],1),'rmse':round(t['rmse'],1),
      'base':round(t['naive_rmse'],1),'test':t['test_points']}
(root/'data/replay-data.json').write_text(json.dumps({'days':days,'summary':summary},allow_nan=False))
