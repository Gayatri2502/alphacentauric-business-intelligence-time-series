"""Train reproducible demo models and prepare dashboard data from the workbook."""
from pathlib import Path
import json
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor, IsolationForest
from sklearn.linear_model import HuberRegressor
from statsmodels.tsa.statespace.sarimax import SARIMAX
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from xgboost import XGBRegressor, XGBClassifier

here=Path(__file__).parent
from dispatch import dispatch
root=here.parent
source=root/'public/downloads/final-solar-workbook.xlsx'
fields={'generation':['generation_kwh','ac_kw','expected_kw','poa_w_m2'],'demand':['demand_kwh'],
        'grid':['import_kwh','export_kwh','curtailment_kwh','self_consumed_kwh','actual_revenue'],
        'battery':['soc_kwh','charge_kwh','discharge_kwh'],'tariff':['import_rate','export_rate'],
        'inverter':['device','ac_kw','ghi_w_m2','module_c','rated_kw','dc_voltage','dc_current','downtime_hours','fault_code','maintenance_note','failure_event']}
with pd.ExcelFile(source) as w:
    source_counts={}
    for name in ['weather','irradiance']:
        source_counts[name]=len(w.parse(name,usecols=['timestamp']))
    sheets={name:w.parse(name,usecols=['timestamp',*columns]) for name,columns in fields.items()}
for name,f in sheets.items():
    f['timestamp']=pd.to_datetime(f.timestamp,utc=True).dt.tz_convert('Asia/Kolkata').dt.tz_localize(None)
    f.sort_values('timestamp',inplace=True)
    source_counts[name]=len(f)
base=sheets['generation'].set_index('timestamp').join([sheets[k].set_index('timestamp') for k in ('demand','grid','battery','tariff')])
assert base.index.is_unique and base.index.to_series().diff().dropna().eq(pd.Timedelta(minutes=15)).all()
daily=base[['generation_kwh','demand_kwh','import_kwh','export_kwh','curtailment_kwh','actual_revenue']].resample('D').sum()
daily['expected_kwh']=base.expected_kw.resample('D').sum()/4
daily['savings']=base.self_consumed_kwh.mul(base.import_rate).resample('D').sum()
daily['import_cost']=base.import_kwh.mul(base.import_rate).resample('D').sum()
daily['resource']=base.poa_w_m2.resample('D').sum()/4000
daily['pr_pct']=100*daily.generation_kwh/(1250*daily.resource)
daily['date']=daily.index.strftime('%Y-%m-%d')
days_json=json.loads((root/'data/replay-data.json').read_text())
models={}
def weekday(dates):
    return (dates.dayofweek<5).astype(int).reshape(-1,1)
def learn(name,y,dates,n):
    future=pd.date_range(dates[-1]+pd.Timedelta(days=1),periods=n)
    if name=='Seasonal Naive':
        return np.resize(y[-7:],n)
    if name=='SARIMAX':
        return SARIMAX(y,exog=weekday(dates),order=(1,0,1),seasonal_order=(1,0,0,7),
                       enforce_stationarity=False,enforce_invertibility=False).fit(disp=False,maxiter=120).forecast(n,exog=weekday(future))
    if name=='Holt-Winters':
        return ExponentialSmoothing(y,trend='add',damped_trend=True,seasonal='add',seasonal_periods=7).fit().forecast(n)
    if name=='ETS':
        return ExponentialSmoothing(y,trend=None,seasonal='add',seasonal_periods=7).fit().forecast(n)
    def features(history,date):
        return [history[-1],history[-7],history[-14],np.mean(history[-7:]),date.dayofweek]
    estimator=XGBRegressor(n_estimators=120,max_depth=3,learning_rate=.06,n_jobs=2,random_state=42)
    estimator.fit([features(y[:i],dates[i]) for i in range(14,len(y))],y[14:])
    history=list(y); forecast=[]
    for date in future:
        point=float(estimator.predict([features(history,date)])[0]);forecast.append(point);history.append(point)
    return np.array(forecast)
for key in ('generation','demand'):
    y=daily[key+'_kwh'].to_numpy()
    models[key]={}
    for name in ['Seasonal Naive','SARIMAX','XGBoost','Holt-Winters','ETS']:
        if key=='demand' and name in ('Holt-Winters','ETS'):continue
        # Earlier chronological calibration, then a disjoint holdout, then full refit.
        c=np.maximum(0,learn(name,y[:-38],daily.index[:-38],19))
        radius=float(np.quantile(np.abs(y[-38:-19]-c),.95,method='higher'))
        h=np.maximum(0,learn(name,y[:-19],daily.index[:-19],19))
        prediction=np.maximum(0,learn(name,y,daily.index,90))
        e=h-y[-19:]; mae=float(np.abs(e).mean()); rmse=float(np.sqrt(np.mean(e**2)))
        models[key][name]={'forecast':prediction.round(2).tolist(),'lower':np.maximum(0,prediction-radius).round(2).tolist(),
           'upper':(prediction+radius).round(2).tolist(),'holdout':h.round(2).tolist(),
           'mae':round(mae,2),'rmse':round(rmse,2),'wape':round(100*np.abs(e).sum()/y[-19:].sum(),2),
           'mase':round(mae/np.abs(y[7:-19]-y[:-26]).mean(),3),
           'coverage':round(100*(np.abs(e)<=radius).mean(),1)}
    hourly=base[key+'_kwh'].resample('h').sum()
    last=hourly.tail(48).to_numpy()
    days_json['summary'][key]['hourly']={'actual':last[-24:].round(3).tolist(),'prediction':last[-48:-24].round(3).tolist(),
        'forecast':last[-24:].round(3).tolist()}
inverter=sheets['inverter']
cut=inverter.timestamp.max().normalize()-pd.Timedelta(days=18)
training=inverter.timestamp.lt(cut)
day=inverter.ghi_w_m2.gt(50)
fault=inverter.fault_code.fillna('').astype(str).str.strip().ne('')
healthy=training & day & ~fault & inverter.downtime_hours.eq(0)
features=['ghi_w_m2','module_c']
inverter['expected_rf']=0.0;inverter['expected_xgb']=0.0;inverter['anomaly']=None
assets={}
for device,f in inverter.groupby('device'):
    ids=f.index; tr=ids[healthy.loc[ids]]; active=ids[day.loc[ids]]
    if len(tr)<50:raise ValueError('Insufficient healthy training rows')
    for label,model in [('expected_rf',RandomForestRegressor(n_estimators=40,max_depth=10,n_jobs=2,random_state=42)),
                        ('expected_xgb',XGBRegressor(n_estimators=100,max_depth=4,n_jobs=2,random_state=42))]:
        model.fit(inverter.loc[tr,features],inverter.loc[tr,'ac_kw'])
        inverter.loc[active,label]=np.clip(model.predict(inverter.loc[active,features]),0,float(f.rated_kw.iloc[0]))
    sx=inverter.loc[active,features].copy()
    sx['residual']=inverter.loc[active,'ac_kw']-inverter.loc[active,'expected_xgb']
    tr_residual=sx.loc[tr].copy()
    # Learn anomaly threshold from healthy training only.
    anomaly=IsolationForest(n_estimators=65,contamination=.025,random_state=42).fit(tr_residual)
    inverter.loc[active,'anomaly']=(-anomaly.decision_function(sx)).round(4)
    f=inverter.loc[ids].sort_values('timestamp').set_index('timestamp')
    eligible=f.ghi_w_m2.gt(200)&f.expected_xgb.gt(20)&f.fault_code.isna()&f.downtime_hours.eq(0)
    ratio=(100*f.ac_kw/f.expected_xgb.where(f.expected_xgb.gt(0))).where(eligible).resample('D').median()
    good=ratio.notna()
    x=np.arange(len(ratio)).reshape(-1,1)
    robust=HuberRegressor().fit(x[good],ratio[good])
    eligible_labels=f.failure_event.notna()
    train_label=eligible_labels & (f.index<cut)
    final_label=eligible_labels & (f.index>=cut)
    # A same-interval classifier is diagnostic only. Test on independent time periods.
    classifier={'state':'Unavailable','reason':'Need at least five labelled positive days in training and two in the holdout, with both classes.'}
    risk_features=['ghi_w_m2','module_c','ac_kw','dc_voltage','dc_current']
    def positive_days(mask):return f.index[mask & f.failure_event.eq(1)].normalize().nunique()
    if positive_days(train_label)>=5 and positive_days(final_label)>=2 and f.loc[train_label,'failure_event'].nunique()==2 and f.loc[final_label,'failure_event'].nunique()==2:
        from sklearn.metrics import average_precision_score
        m=XGBClassifier(n_estimators=90,max_depth=3,learning_rate=.08,n_jobs=2,random_state=42)
        m.fit(f.loc[train_label,risk_features],f.loc[train_label,'failure_event'].astype(int))
        prob=m.predict_proba(f.loc[final_label,risk_features])[:,1]
        classifier={'state':'Retrospective diagnostic','ap':round(float(average_precision_score(f.loc[final_label,'failure_event'],prob)),3),
            'probability':pd.Series(prob,index=f.index[final_label]).resample('D').max().reindex(ratio.index).tolist(),
            'reason':'Same-interval score from synthetic labels. It does not predict future failures.'}
    frame=pd.DataFrame({'actual':f.ac_kw,'xgb':f.expected_xgb,'rf':f.expected_rf,'anomaly':pd.to_numeric(f.anomaly),'downtime':f.downtime_hours})
    daylight_count=int((f.ghi_w_m2.gt(50)&(f.index>=cut)).sum())
    assets[device]={'rated':float(f.rated_kw.iloc[0]),'trend':ratio.round(2).tolist(),'fit':robust.predict(x).round(2).tolist(),
       'slope':round(float(robust.coef_[0]),4),'labelDays':[positive_days(train_label),positive_days(final_label)],'classifier':classifier,
       'dailyDowntime':f.downtime_hours.resample('D').sum().reindex(ratio.index).round(2).tolist(),
       'comparisonMAE':{m:round(float((f.loc[(f.index>=cut)&f.ghi_w_m2.gt(50),'ac_kw']-f.loc[(f.index>=cut)&f.ghi_w_m2.gt(50),k]).abs().mean()),2)
                        for m,k in [('XGBoost','expected_xgb'),('Random Forest','expected_rf')]},
       'holdoutDaylight':daylight_count,'replay':{date:frame.loc[date].round(4).to_dict('list') for date in days_json['days']}}
config=json.loads((root/'data/six-month-baseline.json').read_text())['plant']['config']
z=base[['generation_kwh','demand_kwh','import_rate','export_rate']].tail(96)
next_day=z.index.normalize()[-1]+pd.Timedelta(days=1)
future_labels=pd.date_range(next_day,periods=96,freq='15min')
aligned=[(t.isoformat(),float(g),float(d)) for t,(g,d,_,_) in zip(future_labels,z.itertuples(index=False,name=None))]
rates=list(z[['import_rate','export_rate']].itertuples(index=False,name=None))
try:
    schedule=dispatch(aligned,.25,config,rates,{'initial_soc_kwh':float(base.soc_kwh.iloc[-1])})
except ValueError as exc:
    schedule={'error':str(exc)}
events=inverter.loc[fault,['timestamp','device','fault_code','maintenance_note','downtime_hours']].tail(120).fillna('')
events['timestamp']=events.timestamp.dt.strftime('%Y-%m-%d %H:%M')
records={name:{'rows':len(f),'duplicateKeys':int(f.duplicated(['timestamp']+(['device'] if name=='inverter' else [])).sum()),
               'start':str(f.timestamp.min()),'end':str(f.timestamp.max())} for name,f in sheets.items()}
def clean(value):
    if isinstance(value,float) and not np.isfinite(value):return None
    if isinstance(value,dict):return {str(k):clean(v) for k,v in value.items()}
    if isinstance(value,list):return [clean(v) for v in value]
    return value
out={**days_json,'daily':daily.round(3).to_dict('list'),'models':models,'assets':assets,'schedule':schedule,
     'config':config,'counts':source_counts,'quality':records,'events':events.to_dict('records')}
(root/'data/module-data.json').write_text(json.dumps(clean(out),allow_nan=False))
print('Model candidates:',{k:list(v) for k,v in models.items()},'Classifier:',[(k,v['labelDays'],v['classifier']['state']) for k,v in assets.items()], 'Dispatch:',len(schedule.get('schedule',[])),flush=True)
