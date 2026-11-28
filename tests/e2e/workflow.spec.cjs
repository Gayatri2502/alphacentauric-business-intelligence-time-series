const {test,expect}=require('@playwright/test');
const path=require('node:path');

test('Upload, screen models, forecast, and download from the reports page',async({page})=>{
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Time Series Forecasting Algorithms Playground'})).toBeVisible();
 await page.locator('#file').setInputFiles(path.join(__dirname,'../../src/data/kaggle_retail_monthly.csv'));
 await page.locator('#inspect').click();
 await expect(page.locator('#upload-status')).toContainText('kaggle_retail_monthly.csv');
 await page.locator('#filter-settings summary').click();
 await page.locator('[data-filter="region"]').selectOption('West');
 await page.locator('[data-filter="category"]').selectOption('Technology');
 await page.locator('#value').selectOption('sales');
 // Selecting the value rebuilds the available filter controls.
 await page.locator('[data-filter="region"]').selectOption('West');
 await page.locator('[data-filter="category"]').selectOption('Technology');
 await page.locator('#aggregation').selectOption('sum');
 await expect(page.locator('#model-suggestion')).toContainText('It had the lowest mean absolute error',{timeout:45000});
 await page.locator('#model-family').selectOption('autoregressive');
 await expect(page.locator('#model option')).toHaveText(['Choose a model','ARIMA','SARIMA','SARIMAX','STL-ARIMA']);
 await page.locator('#model').selectOption('SARIMA');
 await page.locator('#horizon').fill('6');
 await page.locator('#review-button').click();
 await expect(page.locator('#accept-review')).toBeEnabled();
 await page.locator('#accept-review').check();
 await page.locator('#run').click();
 await expect(page.locator('#run-status')).toContainText('Report ready',{timeout:90000});
 await page.getByText('Future forecast values',{exact:true}).click();
 const rows=page.locator('.interactive-chart').first().locator('tbody tr');
 await expect(rows).toHaveCount(6);
 await expect(rows.first()).not.toContainText('—');
 await page.locator('#nav-library').click();
 await expect(page).toHaveURL(/\/reports$/);
 await expect(page.locator('#file')).toHaveCount(0);
 await expect(page.locator('tbody tr')).toHaveCount(1);
 await page.getByLabel('Report download format').selectOption('report.pdf');
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download',exact:true}).click();
 expect((await download).suggestedFilename()).toBe('report.pdf');
 await page.getByRole('link',{name:'Open forecast report'}).click();
 await expect(page.getByRole('heading',{name:'How this report was generated'})).toBeVisible();
 await expect(page.locator('dl')).toContainText('SARIMA');
 expect(errors).toEqual([]);
});

test('Detect a missing month before offering a fill policy',async({page})=>{
 await page.goto('/');
 const rows=['date,value'];
 for(let month=0;month<30;month++){
    if(month===4)continue;
    rows.push(new Date(Date.UTC(2022,month,1)).toISOString().slice(0,10)+','+(100+month));
 }
 await page.locator('#file').setInputFiles({name:'monthly-gap.csv',mimeType:'text/csv',buffer:Buffer.from(rows.join('\n'))});
 await page.locator('#inspect').click();
 await expect(page.locator('#gap-notice')).toContainText('2022-05-01');
 await expect(page.locator('#missing')).toHaveValue('reject');
 await page.locator('#missing').selectOption('ffill');
 await expect(page.locator('#gap-notice')).toContainText('Carried forward 1');
 await page.locator('#frequency').selectOption('fortnightly');
 await expect(page.locator('#aggregation')).toHaveValue('last');
});
