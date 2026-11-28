/* Local workspace interactions. All text from files and reports is escaped. */
function collectConfig(){const c={date_column:$('date').value,value_column:$('value').value,frequency:$('frequency').value,aggregation:$('aggregation').value,missing_policy:$('missing').value,dayfirst:$('dayfirst').checked,model:$('model').value,horizon:Number($('horizon').value),season:Number($('season').value),confidence:95,filters:{},validation_folds:Number($('folds').value),calibrate_intervals:false,driver_column:$('driver').value,future_driver:$('future-driver').value.trim()?$('future-driver').value.split(/[\s,;]+/).filter(Boolean).map(Number):[],review_accepted:$('accept-review').checked};for(const el of document.querySelectorAll('[data-filter]'))if(el.value)c.filters[el.dataset.filter]=el.value;return c;}
window.invalidateReview=function(){if(!$('form').hidden){$('accept-review').checked=false;$('accept-review').disabled=true;$('run').disabled=true;$('review-results').innerHTML='';}};
window.afterInspect=function(d){options($('driver'),['',...d.numeric.filter(x=>x!==$('value').value)],'');$('driver').options[0].textContent='Select a numeric driver';$('missing').value='reject';$('gap-settings').hidden=true;invalidateReview(); scheduleSuggestion();};
const oldModelChange=$('model').onchange;$('model').onchange=()=>{oldModelChange();$('driver-controls').hidden=$('model').value!=='SARIMAX';const hints={'ETS':'Additive error and damped trend exponential smoothing.','Seasonal Theta':'Additive seasonal adjustment with Theta forecasts.','STL-ARIMA':'Robust seasonal decomposition followed by ARIMA(1,1,0).','Ensemble':'Equal-weight combination of supported last-value, Holt and Theta forecasts.','SARIMAX':'Seasonal ARIMA with a historical driver and an explicitly supplied future driver path.'};if(hints[$('model').value])$('model-help').textContent=hints[$('model').value];invalidateReview();};
$('form').addEventListener('change',e=>{if(e.target.id!=='accept-review')invalidateReview();});$('accept-review').onchange=()=>{$('run').disabled=!$('accept-review').checked||busy;};
$('review-button').onclick=async()=>{if(!dataset||busy)return;$('review-button').disabled=true;try{const r=await request('/api/review',{dataset_id:dataset.id,config:collectConfig()});showGaps(r);$('review-results').innerHTML=r.issues.map(i=>'<div class="review-item '+esc(i.severity)+'"><strong>'+esc(i.title)+'</strong><span class="badge-mini">'+esc(i.severity)+'</span><p>'+esc(i.detail)+'</p></div>').join('');$('accept-review').disabled=!r.ready;$('accept-review').checked=false;$('run').disabled=true;}catch(e){$('review-results').innerHTML='<div class="error">'+esc(e.message)+'</div>';}finally{$('review-button').disabled=false;}};
window.metricHelp = {
    rmse: 'Root mean squared error in your data units. It gives larger misses more weight. Compare on the same series and test periods. Lower is better.',
    mae: 'Mean absolute error in your data units. An MAE of 5 means forecasts missed by 5 units on average. Compare against the last-value baseline.'
};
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
            const config = {...collectConfig(), model: ''};
            const review = await request('/api/review', {dataset_id: dataset.id, config});
            if (version !== suggestionVersion || !dataset) return;
            showGaps(review);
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
    if (event.target.matches('#date,#value,#frequency,#aggregation,#season,#missing,#dayfirst,[data-filter]')) scheduleSuggestion();
});

function showGaps(review) {
    const issue = review.issues.find(item => item.title === 'Missing periods');
    if (!issue && $('missing').value === 'ffill' && !review.ready) return;
    $('gap-settings').hidden = !issue;
    $('gap-notice').textContent = issue?.detail || '';
    if (!issue) $('missing').value = 'reject';
}
$('form').addEventListener('change', event => {
    if (event.target.matches('#date,#value,#frequency,#aggregation,#dayfirst,[data-filter]')) {
        $('missing').value = 'reject';
        $('gap-settings').hidden = true;
    }
});
