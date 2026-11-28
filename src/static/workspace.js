/* Local workspace interactions. All text from files and reports is escaped. */
function collectConfig(){const c={date_column:$('date').value,value_column:$('value').value,metric_kind:$('kind').value,frequency:$('frequency').value,aggregation:$('aggregation').value,missing_policy:$('missing').value,dayfirst:$('dayfirst').checked,combine_segments:$('combine').checked,model:$('model').value,horizon:Number($('horizon').value),season:Number($('season').value),confidence:Number($('confidence').value),filters:{},validation_folds:Number($('folds').value),calibrate_intervals:$('calibrate').checked,driver_column:$('driver').value,future_driver:$('future-driver').value.trim()?$('future-driver').value.split(/[\s,;]+/).filter(Boolean).map(Number):[],batch_column:$('batch').value,review_accepted:$('accept-review').checked};for(const el of document.querySelectorAll('[data-filter]'))if(el.value)c.filters[el.dataset.filter]=el.value;return c;}
window.invalidateReview=function(){if(!$('form').hidden){$('accept-review').checked=false;$('accept-review').disabled=true;$('run').disabled=true;$('review-results').innerHTML='';}};
window.afterInspect=function(d){options($('driver'),['',...d.numeric.filter(x=>x!==$('value').value)],'');options($('batch'),['',...Object.keys(d.filters)],'');$('batch').options[0].textContent='Single selected market';$('driver').options[0].textContent='Select a numeric driver';$('clear-filters').disabled=true;invalidateReview(); scheduleSuggestion();};
const oldModelChange=$('model').onchange;$('model').onchange=()=>{oldModelChange();$('driver-controls').hidden=$('model').value!=='SARIMAX';const hints={'ETS':'Additive error and damped trend exponential smoothing.','Seasonal Theta':'Additive seasonal adjustment with Theta forecasts.','STL-ARIMA':'Robust seasonal decomposition followed by ARIMA(1,1,0).','Ensemble':'Equal-weight combination of supported last-value, Holt and Theta forecasts.','SARIMAX':'Seasonal ARIMA with a historical driver and an explicitly supplied future driver path.'};if(hints[$('model').value])$('model-help').textContent=hints[$('model').value];invalidateReview();};
$('form').addEventListener('change',e=>{if(e.target.id!=='accept-review')invalidateReview();});$('accept-review').onchange=()=>{$('run').disabled=!$('accept-review').checked||busy;};
$('batch').onchange=()=>{$('clear-filters').disabled=!$('batch').value;};
$('clear-filters').onclick=()=>{const column=$('batch').value;if(!column)return;for(const el of document.querySelectorAll('[data-filter]'))if(el.dataset.filter===column)el.value='';invalidateReview();};
$('review-button').onclick=async()=>{if(!dataset||busy)return;$('review-button').disabled=true;try{const r=await request('/api/review',{dataset_id:dataset.id,config:collectConfig()});$('review-results').innerHTML=r.issues.map(i=>'<div class="review-item '+esc(i.severity)+'"><strong>'+esc(i.title)+'</strong><span class="badge-mini">'+esc(i.severity)+'</span><p>'+esc(i.detail)+'</p></div>').join('');$('accept-review').disabled=!r.ready;$('accept-review').checked=false;$('run').disabled=true;}catch(e){$('review-results').innerHTML='<div class="error">'+esc(e.message)+'</div>';}finally{$('review-button').disabled=false;}};
window.metricHelp = {
    rmse: 'Root mean squared error in your data units. It gives larger misses more weight. Compare on the same series and test periods. Lower is better.',
    mae: 'Mean absolute error in your data units. An MAE of 5 means forecasts missed by 5 units on average. Compare against the last-value baseline.'
};
function renderBatch(job){const b=job.batch;const url=n=>window.cloudFileURL?window.cloudFileURL(job.id,n):'/files/'+job.id+'/'+encodeURIComponent(n);$('results').innerHTML='<div class="eyebrow">MARKET COMPARISON / '+esc(b.column)+'</div><h2 style="margin-top:10px">'+b.rows.length+' independently forecasted markets</h2><p class="muted">'+esc(b.note)+'</p><div class="scroll"><table><tr><th>Market</th><th>Model</th><th>Latest</th><th>Forecast</th><th>CAGR %</th><th>Final RMSE</th><th>Coverage %</th><th>Report</th></tr>'+b.rows.map(r=>'<tr><td>'+esc(r.group)+'</td><td>'+esc(r.model)+'</td><td>'+fmt(r.latest_observed)+'</td><td>'+fmt(r.forecast_endpoint)+'</td><td>'+fmt(r.forecast_cagr_percent)+'</td><td>'+fmt(r.final_test_rmse)+'</td><td>'+fmt(r.coverage_percent)+'</td><td><button class="secondary small-button" data-member="'+esc(r.job_id)+'">Inspect</button></td></tr>').join('')+'</table></div><div class="downloads"><a class="download" download href="'+url('comparison.zip')+'">All market reports</a><a class="download secondary" download href="'+url('market_comparison.csv')+'">Comparison CSV</a><a class="download secondary" download href="'+url('comparison.html')+'">Comparison report</a></div>'+(b.failures.length?'<div class="notice"><h3>Segments that could not be forecasted</h3>'+b.failures.map(x=>'<p>'+esc(x.group)+': '+esc(x.error)+'</p>').join('')+'</div>':'');for(const el of document.querySelectorAll('[data-member]'))el.onclick=async()=>{const j=await request('/api/jobs/'+el.dataset.member);currentJob=j;render(j);enhanceResult(j);};}
window.enhanceResult = function () {};

const modelFamilies = {
    autoregressive: ['ARIMA', 'SARIMA', 'SARIMAX', 'STL-ARIMA'],
    smoothing: ['Holt-Winters', 'Holt', 'ETS', 'Theta', 'Seasonal Theta'],
    baseline: ['Naive', 'Seasonal naive', 'Drift', 'Ensemble']
};
$('model-family').onchange = () => {
    const models = modelFamilies[$('model-family').value] || [];
    options($('model'), ['', ...models], '');
    $('model').options[0].textContent = models.length ? 'Choose a model' : 'Choose a family first';
    $('model').disabled = !models.length;
    $('model').onchange();
};
let suggestionTimer;
let suggestionVersion = 0;
function scheduleSuggestion() {
    clearTimeout(suggestionTimer);
    const version = ++suggestionVersion;
    if (!dataset) return;
    const name = dataset.filename;
    $('model-suggestion').textContent = name + ' · Checking the selected series…';
    suggestionTimer = setTimeout(async () => {
        try {
            const config = {...collectConfig(), model: '', batch_column: ''};
            const review = await request('/api/review', {dataset_id: dataset.id, config});
            if (version !== suggestionVersion || !dataset) return;
            const reason = review.issues.find(issue => issue.severity === 'block');
            $('model-suggestion').textContent = name + ' · ' + (reason
                ? 'Resolve this before choosing a model: ' + reason.detail
                : review.model_suggestion || 'Start with the last-value baseline and compare its historical errors.');
        } catch (error) {
            if (version === suggestionVersion && dataset) $('model-suggestion').textContent = name + ' · ' + error.message;
        }
    }, 350);
}
$('form').addEventListener('change', event => {
    if (event.target.matches('#date,#value,#frequency,#aggregation,#season,#missing,#dayfirst,#combine,[data-filter]')) scheduleSuggestion();
});
$('clear-filters').addEventListener('click', scheduleSuggestion);
