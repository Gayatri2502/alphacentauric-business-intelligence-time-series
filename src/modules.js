const list=[
 ['operations','Operations'],['decisions','Decision Center'],['generation','Generation forecast'],['inverter','Inverter intelligence'],
 ['revenue','Revenue analytics'],['grid','Grid management'],['plant','Plant management'],
 ['data','Data management'],['models','Model analytics'],['alerts','Alerts']
];
const moduleView=$('module'), navigation=$('modules');
let section='operations', modelChoice='Seasonal Naive', rangeChoice=30, assetChoice='INV-01', expectedChoice='xgb';
let demandChoice='Seasonal Naive', scenario=.0, eventDevice='All devices';
const tail=(a,n)=>a.slice(-n);
const total=a=>a.reduce((a,b)=>a+(b??0),0);
const colors=[color.blue,color.amber,color.teal,'var(--trace-purple)'];
const money=v=>'₹'+fmt(v,0);
const targetDates=data.summary.generation.dates;
function card(parent,title,kind=''){
 const s=node('section',null,parent);s.className='card '+kind;node('h2',title,s);return s;
}
function chart(parent,title,series,labels,caption='',band=null){
 const p=card(parent,title,'modulechart');
 const l=node('div',null,p);l.className='legend';legend(l,series.map(({name,color,tone})=>[name,color,tone]));
 const canvas=node('canvas',null,p);canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title);
 const units=title.includes(' · ')?title.split(' · ').at(-1):'Score (unitless)';
 plot(canvas,series,labels,null,band,units);
 if(caption)node('p',caption,p).className='small';
 return p;
}
function trace(name,values,i=0){return {name,values,color:colors[i]};}
function grid(parent){const g=node('div',null,parent);g.className='modulegrid';return g;}
function summary(parent,values){
 const g=node('div',null,parent);g.className='kpis';values.forEach(line=>kpi(g,...line));
}
function selector(parent,label,options,current,callback){
 const l=node('label',label+' ',parent),s=node('select',null,l);
 s.setAttribute('aria-label',label);
 for(const [value,text] of options)node('option',text,s).value=value;
 s.value=current;s.onchange=()=>callback(s.value);return s;
}
function filters(parent){const f=node('div',null,parent);f.className='modulefilters';return f;}
function tableOf(parent,headers,rows){
 const wrap=node('div',null,parent);wrap.className='table-wrap';
 const t=node('table',null,wrap),hr=node('tr',null,node('thead',null,t));
 headers.forEach(h=>node('th',h,hr).scope='col');
 const body=node('tbody',null,t);
 for(const row of rows){
  const tr=node('tr',null,body);row.forEach(v=>node('td',String(v??'—'),tr));
 }
}
function bars(parent,title,entries,unit=''){
 const p=card(parent,title);
 const max=Math.max(1,...entries.map(x=>Math.abs(x[1])));
 for(const [name,value,hue] of entries){
  const line=node('div',null,p);line.className='statbar';
  node('span',name,line);const track=node('div',null,line);
  const fill=node('i',null,track);fill.style.width=100*Math.abs(value)/max+'%';fill.style.background=hue||color.blue;
  node('strong',fmt(value,2)+(unit?' '+unit:''),line);
 }
 return p;
}
function gen(parent){
 const f=filters(parent), daily=data.daily;
 selector(f,'Horizon',[['1','24 hours'],['7','7 days'],['30','30 days'],['90','90 days'],['181','Six months']],String(rangeChoice),
   value=>{rangeChoice=Number(value);rerender();});
 const isHour=rangeChoice===1,isSaved=rangeChoice===181;
 if(!isHour&&!isSaved)selector(f,'Model',Object.keys(data.models.generation).map(x=>[x,x]),modelChoice,v=>{modelChoice=v;rerender();});
 const m=isHour?data.summary.generation.hourly:isSaved?data.summary.generation:data.models.generation[modelChoice];
 const p=m.forecast.slice(0,rangeChoice===1?24:rangeChoice);
 const label=isHour?'Seasonal Naive · prior day':isSaved?m.model+' · saved run':modelChoice;
 summary(parent,[['Projected generation',fmt(total(p))+' kWh',label],['Holdout MAE',m.mae==null?'—':fmt(m.mae)+' kWh',isHour?'Hourly baseline projection': '19-day daily holdout'],
 ['Last-day output',fmt(daily.generation_kwh.at(-1))+' kWh','Workbook actual'],['Last-day PR',fmt(daily.pr_pct.at(-1))+'%','Measured POA and 1.25 MWp DC']]);
 const g=grid(parent), dates=targetDates.slice(0,rangeChoice), bounds=m.lower?{low:m.lower.slice(0,rangeChoice),high:m.upper.slice(0,rangeChoice)}:null;
 chart(g,'Future generation · kWh',[trace('Forecast',p)],isHour?localTimes(targetDates[0],24,60):dates,
   isHour?'Next local day. Repeats the last observed 24-hour profile.':isSaved?'Saved nominal 95% model bounds.':'Shading uses a nominal 95% absolute-error band from a separate 19-day calibration block. Coverage can vary by lead.',bounds);
 chart(g,'Generation history · kWh',[trace('Actual',tail(daily.generation_kwh,60)),trace('Workbook expected',tail(daily.expected_kwh,60),1)],tail(daily.date,60));
 chart(g,'Performance ratio · %',[trace('Daily PR',tail(daily.pr_pct,90),2)],tail(daily.date,90));
 chart(g,'Solar resource · kWh/m²',[trace('Daily plane-of-array energy',tail(daily.resource,90),2)],tail(daily.date,90),
  'Historical resource. The SARIMAX benchmark uses known weekdays. Issued future weather is required for a weather-driven projection.');
}
function inverter(parent){
 const f=filters(parent);
 selector(f,'Inverter',Object.keys(data.assets).map(s=>[s,s]),assetChoice,v=>{assetChoice=v;rerender();});
 selector(f,'Expected output',[['xgb','XGBoost'],['rf','Random Forest']],expectedChoice,v=>{expectedChoice=v;rerender();});
 const a=data.assets[assetChoice], d=a.replay[$('date').value], label=expectedChoice==='xgb'?'XGBoost':'Random Forest';
 summary(parent,[['Rated AC',a.rated+' kW','Workbook equipment rating'],['Daylight MAE',fmt(a.comparisonMAE[label])+' kW',label+' · chronological holdout'],
  ['Flagged intervals',fmt(d.anomaly.filter(x=>x!=null&&x>0).length,0),'Isolation Forest · replay day'],
  ['Recorded downtime',fmt(total(d.downtime))+' h','Workbook replay day'],['Fault classifier',a.classifier.state,a.labelDays.join(' / ')+' positive days · train / test']]);
 const g=grid(parent);
 chart(g,'Inverter AC output · kW',[trace('Actual',d.actual),trace(label+' expected',d[expectedChoice],1)],localTimes($('date').value,d.actual.length),'Expected output learned on earlier healthy daylight rows using irradiance and module temperature.');
 chart(g,'Daylight anomaly score',[trace('Isolation Forest score',d.anomaly,1),trace('Flag threshold',d.actual.map(()=>0),2)],localTimes($('date').value,d.actual.length),'Positive scores are unusual relative to healthy training data. Confirm against telemetry and events.');
 const dates=data.daily.date;
 chart(g,'Performance trend · % of expected',[trace('Daily daylight median',a.trend),trace('Huber robust fit',a.fit,1)],dates,'Trend '+fmt(a.slope,4)+' percentage points per day in this sample. This diagnostic alone cannot establish long-term degradation.');
 chart(g,'Daily downtime · h',[trace('Recorded downtime',a.dailyDowntime,1)],dates);
 bars(g,'Peer energy · replay day',Object.entries(data.assets).map(([name,device])=>[name,total(device.replay[$('date').value].actual)/4,name===assetChoice?color.teal:color.blue]),'kWh');

 if(a.classifier.probability)chart(g,'Fault label diagnostic score',[trace('Daily maximum score on holdout',a.classifier.probability,1)],dates,'Same-interval classification using workbook labels. Average precision '+a.classifier.ap+'.');
 else{const note=card(g,'Fault classifier gate');node('p',a.classifier.reason,note);}
 const p=card(parent,'Maintenance and fault history');eventsTable(p,data.events.filter(x=>x.device===assetChoice).slice(-12).reverse());
}
function revenue(parent){
 const d=data.daily,f=filters(parent);
 selector(f,'Tariff scenario',[['-0.1','−10% rates'],['0','Workbook rates'],['0.1','+10% rates']],String(scenario),v=>{scenario=Number(v);rerender();});
 const applied=1+scenario;
 const weekend=data.schedule.schedule||[],cfg=data.config;
 const projectedExportRevenue=total(weekend.map(r=>r.export_kwh*cfg.export_rate))*applied;
 summary(parent,[['Recorded export revenue',money(total(d.actual_revenue)),'198 observed days'],
 ['Avoided import value',money(total(d.savings)),'Self-consumed kWh × interval tariff'],
 ['Import spend',money(total(d.import_cost)),'Meter import × interval tariff'],
 ['Next-day export scenario',weekend.length?money(projectedExportRevenue):'—','MILP export × configured scenario rate']]);
 const h=grid(parent);
 chart(h,'Daily commercial flows · INR',[trace('Recorded export revenue',d.actual_revenue),trace('Avoided import value',d.savings,2),trace('Import cost',d.import_cost,1)],d.date);
 bars(h,'Scenario valuation · next day',[['Export revenue',projectedExportRevenue],['Import energy cost',total(weekend.map(r=>r.import_kwh*cfg.import_rate))*applied,color.amber]],'INR');
 const n=card(parent,'Rate assumptions');node('p','Configured base rate: '+'₹'+fmt(cfg.import_rate,2)+' per kWh import and '+'₹'+fmt(cfg.export_rate,2)+' per kWh export (chart uses exact rate values). The selector reprices the fixed schedule. Demand charges, operating costs and settlement are outside this repricing.',n);
}
function gridManagement(parent){
 const f=filters(parent);
 selector(f,'Daily demand model',Object.keys(data.models.demand).map(x=>[x,x]),demandChoice,v=>{demandChoice=v;rerender();});
 const m=data.models.demand[demandChoice], d=data.daily,s=data.schedule.schedule||[];
 summary(parent,[['Next 7 days demand',fmt(total(m.forecast.slice(0,7)))+' kWh',demandChoice],['Demand holdout MAE',fmt(m.mae)+' kWh','19 daily observations'],
  ['Curtailed energy',fmt(total(d.curtailment_kwh))+' kWh','Historical workbook'],
  ['Next-day dispatch',s.length?s.length+' intervals':'Unavailable','MILP · 15-minute baseline inputs']]);
 const h=grid(parent);
 const nextG=data.models.generation['Seasonal Naive'].forecast.slice(0,30),nextD=m.forecast.slice(0,30), net=nextD.map((v,i)=>v-nextG[i]), labels=targetDates.slice(0,30);
 chart(h,'Demand forecast and solar matching · kWh/day',[trace('Demand forecast · '+demandChoice,nextD),trace('Solar forecast · Seasonal Naive',nextG,2)],labels);
 chart(h,'Net load and energy balance · kWh/day',[trace('Demand minus solar',net),trace('Surplus',net.map(v=>Math.max(0,-v)),2),trace('Deficit',net.map(v=>Math.max(0,v)),1)],labels,'Daily balance shows energy gaps. Within-day meter flows depend on timing and storage.');
 chart(h,'Recorded grid movements · kWh/day',[trace('Import',tail(d.import_kwh,60)),trace('Export',tail(d.export_kwh,60),2),trace('Curtailment',tail(d.curtailment_kwh,60),1)],tail(d.date,60));
 if(s.length){
  const series=(key)=>s.map(d=>d[key]);
  const dispatchTimes=s.map(row=>row.period.slice(0,16).replace('T',' '));
  chart(h,'Next-day import, export and curtailment · kWh / 15 min',[trace('Import',series('import_kwh')),trace('Export',series('export_kwh'),2),trace('Curtailment',series('curtailment_kwh'),1)],dispatchTimes,'Dispatch uses a separate prior-day solar and demand profile, replayed tariffs, configured limits and terminal battery reserve.');
  chart(h,'Recommended battery schedule · kWh / 15 min',[trace('Charge',series('charge_kwh')),trace('Discharge',series('discharge_kwh'),2)],dispatchTimes);
  chart(h,'Battery state of charge · kWh',[trace('Projected state',series('soc_kwh')),trace('Minimum reserve',s.map(()=>data.config.reserve_kwh),1)],dispatchTimes);
 }else{const p=card(h,'Next-day optimization');node('p',data.schedule.error||'No feasible schedule available.',p);}
}
function plant(parent){
 const c=data.config;
 summary(parent,[['DC nameplate',fmt(c.dc_capacity_kwp)+' kWp','Workbook configuration'],['AC nameplate',fmt(c.capacity_kw)+' kW','Workbook configuration'],
 ['Battery capacity',fmt(c.battery_kwh)+' kWh',fmt(c.reserve_kwh)+' kWh minimum reserve'],['Inverters',String(Object.keys(c.inverters).length),'Four device IDs in workbook']]);
 const g=grid(parent);
 bars(g,'Equipment capacity',Object.entries(c.inverters),'kW');
 bars(g,'Grid and battery power limits',[['Import',c.grid_import_kw],['Export',c.grid_export_kw],['Charge',c.charge_kw,color.teal],['Discharge',c.discharge_kw,color.teal]],'kW');
 const geo=card(g,'Site location');
 node('p','Pune, Maharashtra · 18.52° N, 73.86° E · Asia/Kolkata',geo);
 const link=node('a','Open site area in OpenStreetMap',geo);
 link.href='https://www.openstreetmap.org/?mlat=18.52&mlon=73.86#map=12/18.52/73.86';link.target='_blank';link.rel='noopener noreferrer';
 node('p','Site coordinates from the workbook.',geo).className='small';
}
function dataManagement(parent){
 const rows=Object.entries(data.counts);
 summary(parent,[['Telemetry records',fmt(total(rows.map(r=>r[1])),0),'Eight workbook sources'],['Interval','15 minutes','Plant-local replay'],
 ['Coverage',data.daily.date.length+' days',data.daily.date[0]+' to '+data.daily.date.at(-1)]]);
 const g=grid(parent);bars(g,'Records by worksheet',rows.map(([k,v])=>[k,v]));
 const q=card(g,'Normalized source keys');tableOf(q,['Worksheet','Rows','Duplicate keys'],Object.entries(data.quality).map(([k,v])=>[k,fmt(v.rows,0),v.duplicateKeys]));
 const n=card(parent,'Workbook processing');node('p','This offline dashboard uses prepared workbook data. Source mapping and training run offline before the HTML is built.',n);
}
function modelAnalytics(parent){
 const f=filters(parent);
 const mode=selector(f,'Target',[['generation','Generation'],['demand','Demand']],modelAnalytics.kind||'generation',v=>{modelAnalytics.kind=v;rerender();});
 const kind=mode.value,candidates=data.models[kind], names=Object.keys(candidates);
 selector(f,'Holdout trace',names.map(n=>[n,n]),names.includes(modelAnalytics.choice)?modelAnalytics.choice:names[0],v=>{modelAnalytics.choice=v;rerender();});
 const name=names.includes(modelAnalytics.choice)?modelAnalytics.choice:names[0],selected=candidates[name], d=data.daily;
 const g=grid(parent);
 bars(g,'Holdout RMSE',Object.entries(candidates).map(([n,x])=>[n,x.rmse]),'kWh');
 chart(g,'Historical holdout · kWh/day',[trace('Actual',tail(d[kind+'_kwh'],19)),trace(name+' forecast',selected.holdout,1)],tail(d.date,19));
 const t=card(parent,'Chronological scores');
 tableOf(t,['Model','MAE kWh','RMSE kWh','WAPE %','MASE','Band coverage %'],Object.entries(candidates).map(([n,x])=>[n,x.mae,x.rmse,x.wape,x.mase,x.coverage]));
 node('p','19-day evaluation after a separate 19-day calibration block. Holdout scores measure short leads on workbook observations.',t).className='small';
}
function eventsTable(parent,rows){
 if(rows.length)tableOf(parent,['Local time','Device','Fault code','Maintenance note','Downtime h'],rows.map(e=>[e.timestamp,e.device,e.fault_code,e.maintenance_note,e.downtime_hours]));
 else node('p','No fault-labelled intervals for this selection.',parent);
}
function alertsPage(parent){
 const f=filters(parent);
 selector(f,'Device',['All devices',...Object.keys(data.assets)].map(k=>[k,k]),eventDevice,v=>{eventDevice=v;rerender();});
 const events=data.events.filter(x=>eventDevice==='All devices'||x.device===eventDevice);
 const h=grid(parent), codes={};
 events.forEach(e=>codes[e.fault_code]=(codes[e.fault_code]||0)+1);
 bars(h,'Recent labelled intervals by fault code',Object.entries(codes).sort((a,b)=>b[1]-a[1]).slice(0,10));
 const recommended=card(h,'Inspection priorities');
 node('p','Start with repeated fault codes and recorded downtime. Cross-check the selected inverter’s expected output and irradiance before classifying the cause.',recommended);
 const t=card(parent,'Recent fault and maintenance signals');eventsTable(t,events.slice().reverse());
}
function decisionCenter(parent){
 const localDate=$('date').value;
 const d=data.daily, index=d.date.indexOf(localDate);
 const g=data.models.generation[modelChoice], demand=data.models.demand[demandChoice];
 const schedule=data.schedule.schedule||[], date=schedule[0]?.period.slice(0,10);
 const sumSchedule=key=>total(schedule.map(row=>row[key]));
 const observed=d.generation_kwh[index], expected=d.expected_kwh[index];
 const gap=expected-observed;
 const coverage=(numerator,denominator)=>denominator>0?fmt(100*numerator/denominator)+'%':'—';
 const energy=value=>fmt(value)+' kWh';
 const comparisonModel=(model,rmse,baseline)=>model+' RMSE '+energy(rmse)+' · Seasonal Naive '+energy(baseline);
 const assetFlags=Object.entries(data.assets).map(([device,asset])=>{
  const replay=asset.replay[localDate];
  const latest=data.events.filter(e=>e.device===device && e.timestamp.slice(0,10)<=localDate).at(-1);
  return {device,anomalies:replay.anomaly.filter(v=>v!=null&&v>0).length,
   downtime:total(replay.downtime),latest,slope:asset.slope};
 });
 const ranked=assetFlags.slice().sort((a,b)=>(b.downtime-a.downtime)||(b.anomalies-a.anomalies));
 const lead=ranked.find(item=>item.downtime>0||item.anomalies>0);
 const lowest=assetFlags.slice().sort((a,b)=>a.slope-b.slope)[0];
 const cards=grid(parent);
 function answer(question,headline,detail,path,label){
  const p=card(cards,question,'decision-card');
  const strong=node('strong',headline,p);strong.className='decision-value '+valueTone(label+' '+headline);
  node('p',detail,p);
  const link=node('a',label,p);link.href='#'+path;
  return p;
 }
 const generation=answer('How much energy will I generate?',energy(total(g.forecast.slice(0,7)))+' over 7 days',
   'From '+targetDates[0]+' · '+modelChoice+'. The first day is '+energy(g.forecast[0])+' with a nominal 95% prediction interval of '+fmt(g.lower[0])+'–'+energy(g.upper[0])+'.',
   'generation','Inspect generation forecasts');
 chart(generation,'Next seven days · kWh',[trace('Generation forecast',g.forecast.slice(0,7))],targetDates.slice(0,7),'',
  {low:g.lower.slice(0,7),high:g.upper.slice(0,7)});
 answer('Is my plant performing efficiently?',fmt(d.pr_pct[index])+'% performance ratio',
  'On '+localDate+', actual generation was '+energy(observed)+' against '+energy(expected)+' expected ('+coverage(observed,expected)+' of expected).',
  'generation','Compare actual and expected generation');
 const equipment=answer('Which inverter has a problem?',lead?lead.device+' should be checked first':'No device flagged on this replay date',
  'Isolation Forest flags unusual daylight readings. The table includes the last recorded fault through '+localDate+' and downtime on that day.',
  'inverter','Open inverter evidence');
 tableOf(equipment,['Inverter','Anomaly intervals','Downtime h','Last fault'],ranked.map(a=>[a.device,a.anomalies,fmt(a.downtime),a.latest?[a.latest.fault_code,a.latest.timestamp].join(' · '):'—']));
 answer('Is my solar plant losing efficiency?',gap>0?energy(gap)+' below expected on '+localDate:energy(-gap)+' above expected on '+localDate,
  'The lowest fitted device trend is '+lowest.device+' at '+fmt(lowest.slope,4)+' percentage points/day.'+
  ' The observed daily gap includes operating effects. The trend alone cannot quantify long-term plant degradation.',
  'inverter','Inspect device performance trends');
 const exp=sumSchedule('export_kwh'), imp=sumSchedule('import_kwh'), pv=sumSchedule('generation_kwh'), load=sumSchedule('demand_kwh');
 const curtailed=sumSchedule('curtailment_kwh'), used=d.savings[index];
 const factor=1+scenario, buy=data.config.import_rate, sell=data.config.export_rate;
 answer('How much money will I earn?',schedule.length?money(exp*sell*factor)+' projected export income':'Next-day valuation unavailable',
  'On '+localDate+', recorded export income was '+money(d.actual_revenue[index])+' and estimated avoided import value was '+money(used)+
  '. '+(schedule.length?'The '+date+' schedule implies '+money(imp*buy*factor)+' in import energy cost at the selected tariff scenario.':''),
  'revenue','Review tariff assumptions');
 const surplus=total(schedule.map(row=>Math.max(0,row.generation_kwh-row.demand_kwh)));
 answer('Am I wasting generated electricity?',energy(d.curtailment_kwh[index])+' curtailed on '+localDate,
  schedule.length?'The '+date+' schedule projects '+energy(curtailed)+' curtailed, '+energy(surplus)+' of solar surplus before battery dispatch, and '+energy(exp)+' exported.':'A feasible dispatch schedule is unavailable.',
  'grid','Review curtailment and export');
 const nextLoad=demand.forecast[0];
 answer('Will solar generation meet my demand?',coverage(g.forecast[0],nextLoad)+' gross solar-to-demand ratio',
  'On '+targetDates[0]+', daily models forecast '+energy(g.forecast[0])+' solar and '+energy(nextLoad)+' demand. '+
  (schedule.length?'The separate interval dispatch projects '+energy(imp)+' imported, or '+coverage(imp,load)+' of forecast load in volume. Imports can also charge the battery.':''),
  'grid','Inspect demand and grid flows');
 const segments=[];
 schedule.forEach((row,i)=>{
  const mode=row.charge_kwh>1e-5?'Charge':row.discharge_kwh>1e-5?'Discharge':null;
  if(!mode)return;
  const last=segments.at(-1);
  if(last?.mode===mode&&last.end===i){last.end=i+1;last.kwh+=row[mode.toLowerCase()+'_kwh'];}
  else segments.push({mode,start:i,end:i+1,kwh:row[mode.toLowerCase()+'_kwh']});
 });
 const clock=i=>i>=schedule.length?'24:00':schedule[i].period.slice(11,16);
 const battery=answer('When should I charge my battery?',date?(segments[0]?segments[0].mode+' from '+clock(segments[0].start):'Hold battery state on '+date):'No feasible schedule',
  date?'MILP advisory schedule for '+date+' (local time). Minimum reserve '+energy(data.config.reserve_kwh)+'.':'Check capacity, limits and input profiles.',
  'grid','Open battery schedule');
 if(segments.length)tableOf(battery,['Action','Start','End','Energy kWh'],segments.map(s=>[s.mode,clock(s.start),clock(s.end),fmt(s.kwh)]));
 const reliable=answer('How reliable are the predictions?',energy(g.mae)+' generation holdout MAE',
  comparisonModel(modelChoice,g.rmse,data.models.generation['Seasonal Naive'].rmse)+'. '+demandChoice+' demand MAE '+energy(demand.mae)+
  '. Generation band coverage '+fmt(g.coverage)+'% across 19 held-out days. These results use workbook observations.',
  'models','Review backtesting and prediction intervals');
 bars(reliable,'Holdout MAE',[['Generation',g.mae],['Demand',demand.mae,color.teal]],'kWh');
 const actions=answer('What action should I take?',lead?'Review '+lead.device+' first':'Review the generation and demand balance',
  'Priorities combine the selected replay day and the next-day advisory schedule. Confirm site conditions before acting.',
  'alerts','Review alert evidence');
 const queue=node('ol',null,actions);
 if(lead)node('li','Inspect '+lead.device+' telemetry and fault history ('+lead.anomalies+' anomaly intervals, '+fmt(lead.downtime)+' h recorded downtime).',queue);
 if(gap>0)node('li','Check irradiance alignment, grid restrictions, and inverter output for the '+energy(gap)+' historical generation gap.',queue);
 if(schedule.length&&imp>0)node('li','Review the '+energy(imp)+' projected import against the tariff and reserve plan.',queue);
 node('li','Confirm the next shift’s weather and availability before acting on these recommendations.',queue);
}

const routes={decisions:decisionCenter,generation:gen,inverter,revenue,grid:gridManagement,plant,data:dataManagement,models:modelAnalytics,alerts:alertsPage};
function rerender(){
 const title=list.find(x=>x[0]===section)[1];
 $('pageTitle').textContent=section==='operations'?'Plant operations':title;
 const overview=section==='operations';
 $('viewControls').hidden=!overview;
 $('dateField').hidden=!(overview||section==='inverter'||section==='decisions');
 $('operations').hidden=!overview;$('planning').hidden=true;moduleView.hidden=overview;
 for(const [key] of list)navigation.querySelector('[data-tab="'+key+'"]').setAttribute('aria-pressed',key===section);
 if(overview){setView(false);return;}
 moduleView.replaceChildren();routes[section](moduleView);
}
for(const [key,label] of list){
 const button=node('button',label,navigation);button.type='button';button.dataset.tab=key;
 button.onclick=()=>{if(location.hash.slice(1)===key){rerender();return;}location.hash=key;};
}
function readRoute(){
 section=list.some(([key])=>location.hash.slice(1)===key)?location.hash.slice(1):'operations';
 rerender();
}
$('date').onchange=()=>section==='operations'?operations():rerender();
window.addEventListener('hashchange',readRoute);
let resizeTimer;
window.addEventListener('resize',()=>{
 clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>section==='operations'?($('planning').hidden?operations():planning()):rerender(),70);
});
readRoute();

const fullscreen=$('fullscreen'), fullscreenStatus=$('fullscreen-status');
function syncFullscreen(){
 const active=Boolean(document.fullscreenElement);
 fullscreen.textContent=active?'Exit full screen':'Full screen';
 fullscreen.setAttribute('aria-pressed',String(active));
}
document.addEventListener('fullscreenchange',syncFullscreen);
fullscreen.onclick=async()=>{
 fullscreenStatus.textContent='';
 try{
  if(document.fullscreenElement)await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
 }catch{
  fullscreenStatus.textContent='Full screen is unavailable in this viewer.';
 }
};

const themeToggle=$('theme-toggle');
function setTheme(dark){
 document.documentElement.dataset.theme=dark?'dark':'light';
 themeToggle.textContent=dark?'Light theme':'Dark theme';
 themeToggle.setAttribute('aria-pressed',String(dark));
 document.querySelectorAll('canvas').forEach(canvas=>canvas.redrawTheme?.());
}
try{setTheme(localStorage.getItem('solariq-theme')==='dark');}catch{setTheme(false);}
themeToggle.onclick=()=>{
 const dark=document.documentElement.dataset.theme!=='dark';
 setTheme(dark);
 try{localStorage.setItem('solariq-theme',dark?'dark':'light');}catch{}
};
