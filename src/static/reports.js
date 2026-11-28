const content = document.getElementById('content');
const status = document.getElementById('status');
const formats = {
    'report.pdf': 'PDF report', 'report.html': 'HTML report', 'forecast.csv': 'Forecast CSV',
    'backtest.csv': 'Backtest CSV', 'history.csv': 'Historical series CSV',
    'findings.json': 'Findings JSON', 'report.zip': 'Evidence bundle ZIP',
    'report.Rmd': 'R Markdown', 'verification.R': 'R verification script',
    'market_comparison.csv': 'Comparison CSV', 'comparison.html': 'Comparison HTML',
    'comparison.zip': 'Comparison ZIP', 'batch.json': 'Comparison JSON'
};
const date = value => value ? new Date(value).toLocaleString() : '—';

function element(tag, value, parent) {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    if (parent) parent.appendChild(node);
    return node;
}
async function read(path) {
    const response = await fetch(path);
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Unable to load reports.');
    return data;
}
function downloadPicker(parent, id, files) {
    const select = element('select', null, parent);
    select.setAttribute('aria-label', 'Report download format');
    const placeholder = element('option', 'Choose format', select);
    placeholder.value = '';
    for (const file of files.filter(file => Object.hasOwn(formats, file))) {
        element('option', formats[file], select).value = file;
    }
    const button = element('button', 'Download', parent);
    button.disabled = true;
    select.onchange = () => { button.disabled = !select.value; };
    button.onclick = async () => {
        const filename = select.value;
        button.disabled = true;
        try {
            if (window.cloudFileURL) await read('/api/jobs/' + id);
            const link = element('a', null, document.body);
            link.download = filename;
            link.href = window.cloudFileURL?.(id, filename) || '/files/' + id + '/' + encodeURIComponent(filename);
            link.click();
            link.remove();
            status.textContent = '';
        } catch (error) {
            status.textContent = error.message;
        } finally {
            button.disabled = !select.value;
        }
    };
}
async function showList() {
    const reports = await read('/api/library');
    if (!reports.length) {
        status.textContent = 'No reports yet. Run a forecast to create a report here.';
        return;
    }
    const wrapper = element('div', null, content);
    wrapper.className = 'scroll';
    const table = element('table', null, wrapper);
    const header = element('tr', null, element('thead', null, table));
    for (const label of ['Generated', 'Dataset', 'Algorithm', 'Report', 'Download']) {
        element('th', label, header).scope = 'col';
    }
    const tbody = element('tbody', null, table);
    for (const report of reports) {
        const row = element('tr', null, tbody);
        for (const value of [date(report.created_at), report.filename, report.model]) element('td', value, row);
        const batch = report.model === 'Batch comparison';
        element('a', batch ? 'Open comparison' : 'Open forecast report', element('td', null, row)).href =
            '/reports?id=' + encodeURIComponent(report.id);
        const files = report.files || (batch
            ? ['market_comparison.csv', 'comparison.html', 'comparison.zip', 'batch.json']
            : ['report.pdf', 'report.html', 'forecast.csv', 'findings.json', 'report.zip', 'report.Rmd', 'verification.R']);
        downloadPicker(element('td', null, row), report.id, files);
    }
}
async function showReport(id) {
    if (!/^[a-f0-9]{32}$/.test(id)) throw Error('Invalid report link.');
    const job = await read('/api/jobs/' + id);
    const report = job.report;
    const batch = job.batch;
    if (!report && !batch) throw Error('This report is unavailable.');
    document.getElementById('heading').textContent = batch ? 'Market comparison report' : 'Forecast report';
    const facts = element('dl', null, content);
    for (const [label, value] of [
        ['Generated', date(report?.created_at || batch?.created_at)],
        ['Dataset', report?.source.filename || batch?.filename],
        ['Algorithm', report?.model || 'Separate forecasts by ' + batch.column],
        ['Forecast', report?.answer || batch?.note]
    ]) {
        element('dt', label, facts);
        element('dd', value, facts);
    }
    downloadPicker(content, id, job.files || []);
    if (report) {
        element('h2', 'How this report was generated', content);
        for (const item of report.explanation || []) {
            element('h3', item.title, content);
            element('p', item.detail, content);
        }
        element('h3', 'How accuracy was calculated', content);
        element('p', 'MAE averages the absolute differences between actual and predicted values. RMSE squares those differences, averages them, and takes the square root. Coverage is the share of actual values within the displayed bounds.', content);
        const detail = element('details', null, content);
        element('summary', 'Calculation settings and model parameters', detail);
        const {unit, source_reference, ...settings} = report.configuration || {};
        element('pre', JSON.stringify({settings, model: report.model_parameters,
            interval: report.interval_method, validation: report.validation, finalTest: report.final_test}, null, 2), detail);
    } else {
        element('h2', 'Group results', content);
        element('pre', JSON.stringify({groups: batch.rows, failures: batch.failures}, null, 2), content);
    }
}
const id = new URLSearchParams(location.search).get('id');
(id ? showReport(id) : showList()).catch(error => { status.textContent = error.message; });
