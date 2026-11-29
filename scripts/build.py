from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
p=root/'src'
s=(p/'dashboard.html').read_text()
s=s.replace('</style>','''
header{position:sticky;top:0;z-index:10;align-items:flex-start;flex-wrap:wrap;background:rgba(255,255,255,.97);padding-block:11px}
header .module-list{flex:1 1 100%;margin:0;gap:5px}
header .module-list button{white-space:normal;text-align:left}
#module{display:grid;gap:12px}.modulegrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.modulechart canvas{height:230px;display:block;width:100%}
.modulefilters{display:flex;flex-wrap:wrap;gap:10px}.table-wrap{max-height:340px;overflow:auto}
.table-wrap table{width:100%;border-collapse:collapse;text-align:left}
.table-wrap th,.table-wrap td{padding:7px;border-bottom:1px solid var(--line)}
.table-wrap th{position:sticky;top:0;background:white}.statbar{display:grid;grid-template-columns:minmax(90px,145px) minmax(30px,1fr) auto;gap:8px;margin-top:10px;align-items:center}
.statbar div{background:#edf2f8;height:9px;border-radius:4px;overflow:hidden}.statbar i{height:100%;display:block}.statbar strong{font-variant-numeric:tabular-nums}
#viewControls{display:contents}
.header-actions{margin-left:auto;display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
.header-actions button{font-weight:700}
:root{--chart-grid:#dae4f0;--chart-band:#234bb424;--heat-low:#ecf1f8;--heat-high:#002fa7;--trace-blue:#234bb4;--trace-amber:#a75222;--trace-teal:#007871;--trace-purple:#8055a2}
:root[data-theme="dark"]{
 color-scheme:dark;--bg:#000000;--navy:#f5f5f5;--text:#ededed;--muted:#b9b9b9;--line:#363636;--blue:#a8c3ff;
 --chart-grid:#363636;--chart-band:#8faeff40;--heat-low:#252525;--heat-high:#96b8ff;
 --trace-blue:#91b5ff;--trace-amber:#ffb47f;--trace-teal:#72d8c7;--trace-purple:#d3b2ff;
}
[data-theme="dark"] header{background:#080808;border-color:var(--line)}
[data-theme="dark"] .mode{background:#262626;color:#ededed}
[data-theme="dark"] .workspace{background:radial-gradient(ellipse at top left,#191919,transparent 65%),#080808;border-color:#303030}
[data-theme="dark"] .card{background:#141414;border-color:#363636;box-shadow:none}
[data-theme="dark"] button,[data-theme="dark"] select{background:#1b1b1b;border-color:#555555}
[data-theme="dark"] button[aria-pressed=true]{background:#adc7ff;color:#122240;border-color:#adc7ff}
[data-theme="dark"] .table-wrap th,[data-theme="dark"] .statbar div{background:#242424}
[data-theme="dark"] .forecast-text{color:#8fe1af}
[data-theme="dark"] .observed-text{color:#ffb07b}

.forecast-text{color:#14643b;font-weight:750}
.observed-text{color:#934016;font-weight:750}

.chart-inspection{font-size:11px;line-height:1.35;color:var(--muted);overflow-wrap:anywhere;padding-top:3px}
.axis-caption{font-weight:650}
.chart-inspection output{display:block;color:var(--navy);min-height:1.35em;font-variant-numeric:tabular-nums}
canvas[tabindex]{cursor:crosshair}

.decision-card{display:flex;flex-direction:column;gap:7px}
.decision-card .decision-value{font-size:21px;line-height:1.2}
.decision-card>a{align-self:start}.decision-card .table-wrap{max-height:175px}
.decision-card .modulechart canvas{height:135px}
.decision-card ol{margin:3px 0;padding-left:21px}.decision-card li{margin-bottom:5px}

@media(max-width:690px){header{position:static}.modulegrid{grid-template-columns:minmax(0,1fr)}.modulechart canvas{height:180px}}
</style>''')
s=s.replace('<span class="mode">','<div class="header-actions"><span class="mode">',1)
s=s.replace('</span></header>','</span><button type="button" id="theme-toggle" aria-pressed="false">Dark theme</button><button type="button" id="fullscreen" aria-pressed="false">Full screen</button><span id="fullscreen-status" role="status"></span><a href="/downloads/final-solar-workbook.xlsx" download>Download workbook</a></div><nav class="module-list" id="modules" aria-label="SolarIQ modules"></nav></header>')
s=s.replace('<h1>Plant operations</h1>','<h1 id="pageTitle">Plant operations</h1>')
s=s.replace('<label>Replay date','<label id="dateField">Replay date').replace('<button id="live"', '<span id="viewControls"><button id="live"').replace('Six-month outlook</button></form>','Six-month outlook</button></span></form>')
start=s.index('<nav class="module-list" id="conceptButtons"')
end=s.index('</main>',start)
s=s[:start]+'<section class="workspace" id="module" aria-label="Module dashboard" hidden></section>'+s[end:]
s=s[:s.index('const report=')] + (p/'modules.js').read_text()+'</script></html>'
s=s.replace('const data=__DATA__, concepts=__CONCEPTS__;','const data=__DATA__;')
s=re.sub(r'\.report(?: [^,{]+)?\{[^}]*\}', '', s)
s=re.sub(r'@media print\{body\.print-report.*?\}\}', '', s)
s=s.replace('__DATA__',(root/'data/module-data.json').read_text().replace('<','\\u003c'))
s=s.replace("const low=fixedBounds?.[0]??Math.min(0,...values), max=fixedBounds?.[1]??Math.max(1,...values);","const finite=values.filter(Number.isFinite);\n const low=fixedBounds?.[0]??Math.min(0,...finite), max=fixedBounds?.[1]??Math.max(1,...finite);")
out=root/'public/index.html'
out.write_text(s)
print(out,out.stat().st_size)
