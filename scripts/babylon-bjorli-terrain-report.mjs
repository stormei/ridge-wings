// node scripts/babylon-bjorli-terrain-report.mjs
// Run after both terrain passes of scripts/babylon-bjorli-compare.mjs.
import {readFileSync, writeFileSync, accessSync, existsSync} from 'node:fs';

const refinement=process.argv.includes('--refinement');
const base=refinement?'terrain-refinement':'terrain-comparison';
const reference=refinement?'reference':'before';
const here = path => new URL('../tmp/'+base+'/'+path, import.meta.url);
const seconds = ms => (ms / 1000).toFixed(2) + ' s';
const integer = value => value.toLocaleString('en-US');
const images = [
  ['departure', 'Departure', refinement?
    'Look below the right wing at the trees around the clearing, then check the roads on the left. Select Settled to see the same view after all seven layers arrived.':
    'The first chase view was captured shortly after Free Flight became available. Select Settled to compare the same view once all seven imagery layers had loaded.'],
  ['exterior', 'Settled', 'The chase camera after the full landscape loaded. Compare the slopes behind the glider and the valley floor below.'],
  ['valley', 'Valley', 'Compare the forest boundaries, roads and mountain slopes through the canopy.'],
  ['cockpit', 'Cockpit', 'Check the ridgeline above the panel and the side valleys through the canopy.'],
  ['panel', 'Instruments', 'A closer view of the instrument panel with the terrain visible above it.'],
  ['overview', 'Airfield', 'Look at the runway edges, the nearby fields and the forest beyond the hangars.'],
  ['on-the-apron', 'Apron', 'Compare the pavement and grass near the parked gliders.'],
  ['approach', 'Approach', 'Follow the runway into the valley and compare ground detail at increasing distances.'],
];

const runs = [reference,'after'].map(folder => {
  const read = name => JSON.parse(readFileSync(here(folder + '/' + name + '.json'),'utf8'));
  for (const [file] of images) accessSync(here(folder + '/' + file + '.png'));
  const loading = Object.fromEntries(['cold','warm','inspection','field'].map(key => {
    const item = read(key);
    if (![item.ready, item.full].every(Number.isFinite)) throw Error('Incomplete '+folder+'/'+key+'.json');
    return [key,item];
  }));
  const {summary, gaps} = read('flight');
  const duration = gaps.reduce((a,b) => a+b,0);
  const peaks = Array(Math.round(duration/1000)).fill(0);
  let elapsed = 0;
  for (const gap of gaps) {
    const i = Math.min(peaks.length-1,Math.floor(elapsed/1000));
    peaks[i] = Math.max(peaks[i],gap);
    elapsed += gap;
  }
  const metrics = {...summary, mean:duration/gaps.length, over25:gaps.filter(x=>x>25).length,
    over50:gaps.filter(x=>x>50).length, over100:gaps.filter(x=>x>100).length};
  let end=0;
  const late=gaps.filter(gap=>(end+=gap)>=(peaks.length-25)*1000);
  metrics.turnRate=1000*late.length/late.reduce((a,b)=>a+b,0);
  metrics.turnSlow=late.filter(gap=>gap>25).length;
  const final=refinement?read('end'):{};
  return {loading,metrics,peaks,folder,ground:Number(final.bjorliGroundRefreshes),
    cover:JSON.parse(final.terrainCover||'{}'),budget:JSON.parse(final.frameBudget||'{}')};
});
const [before,after] = runs;
const duration = before.peaks.length;
if (!duration || after.peaks.length !== duration) throw Error('Check the flight lengths before comparing them.');
const top = Math.ceil(Math.max(...before.peaks,...after.peaks)/50)*50;
const rows = [
  ['Average FPS','fps',2],['1% low FPS','low1',2],
  ['Mean frame time','mean',2,' ms'],['95th percentile','p95',1,' ms'],
  ['99th percentile','p99',1,' ms'],['Longest frame','longest',1,' ms'],
  ['Last 25 s · FPS','turnRate',2],['Last 25 s · over 25 ms','turnSlow'],
  ['Frames over 25 ms','over25'],['Frames over 50 ms','over50'],['Frames over 100 ms','over100'],
];
const cards = [
  ['Cold start to ready', r=>seconds(r.loading.cold.ready)],
  ['Reload to ready', r=>seconds(r.loading.warm.ready)],
  ['Average frame rate',r=>r.metrics.fps.toFixed(2)+' FPS'],
];
const details = [
  ['cold','Cold start'],['warm','Reload'],['inspection','Chase and cockpit'],['field','Airfield views'],
];
const zooms = value => value ? value.replace(/[^z0-9,]/g,'').split(',').join(', ') : 'unknown';
function replaySection(){
  const names=['turn-profile','turn-original'];
  if(!refinement||names.some(name=>!existsSync(here('after/'+name+'.json'))))return '';
  const reverse=['turn-original-repeat','turn-profile-repeat'];
  if(reverse.every(name=>existsSync(here('after/'+name+'.json'))))names.push(...reverse);
  const trials=names.map(name=>JSON.parse(readFileSync(here('after/'+name+'.json'),'utf8')));
  if(trials.some(t=>t.summary.poses!==trials[0].summary.poses))return '';
  const labels=trials.map((t,i)=>(i+1)+' · '+(t.budget.enabled?'On':'Off'));
  const slow=trials[0].stalls.reduce((a,b)=>!a||b.gap>a.gap?b:a,null);
  const checks=['bank-incoming','bank-settled','final-incoming','final-settled'];
  const shots=checks.map((key,i)=>existsSync(here('after/'+key+'.png'))?
    '<a rel="noopener" target="_blank" href="after/'+key+'.png">'+['Bank · incoming','Bank · settled','Approach · incoming','Approach · settled'][i]+' ↗</a>':'').join('');
  return `<h2>Replaying the same turn</h2>
<p class="note">These separate tests use only the revised build. The renderer replayed the same ${integer(trials[0].summary.poses)} camera and aircraft poses with CPU profiling enabled and the flight model paused. Scenery arrival and reflection timing can differ.</p>
<table class="loads"><thead><tr><th>Run · Scheduler</th><th>FPS</th><th>1% low</th><th>Over 50 ms</th><th>Peak</th></tr></thead><tbody>
${trials.map(({summary:s},i)=>'<tr><th scope="row">'+labels[i]+'</th><td>'+s.fps.toFixed(2)+'</td><td>'+s.low1.toFixed(2)+'</td><td>'+s.stalls+'</td><td>'+s.peak.toFixed(1)+' ms</td></tr>').join('')}</tbody></table>
${slow?'<p class="note">In run 1 the longest interval between renderer starts included '+slow.cpu.toFixed(1)+' ms of CPU work. The aircraft and instrument colour pass took '+(slow.targets['Me opaque and instrument colour']??0).toFixed(1)+' ms and terrain uploads took '+(slow.stages.terrainUpload??0).toFixed(1)+' ms. These CPU timings include browser waits and cannot determine GPU execution time.</p>':''}
<details><summary>Replay profiles and additional camera checks</summary><div class="actions">${names.map((n,i)=>'<a rel="noopener" target="_blank" href="after/'+n+'.json">Run '+labels[i]+' ↗</a>').join('')}${shots}</div></details>`;
}
function loadRow(key, title) {
  const [a,b] = runs.map(run => run.loading[key]);
  return '<tr><th scope="row">'+title+'</th>'+['ready','full'].map(k=>
    '<td class="base">'+seconds(a[k])+'</td><td class="new">'+seconds(b[k])+'</td>').join('')+'</tr>';
}
const peakPaths = runs.map(({peaks},index)=>{
  const path = peaks.map((ms,i)=>'M'+(4*i+1+2*index)+' '+top+'v-'+ms.toFixed(2)).join('');
  return '<path stroke="'+(index?'#8fe4d8':'#ffb475')+'" stroke-width="1.7" d="'+path+'"/>';
}).join('');
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${refinement?"Terrain refinements":"Terrain streaming"} at Bjorli · RidgeWings</title>
<style>
*{box-sizing:border-box}
:root{color-scheme:dark;--muted:#b7cad5;--line:#2e414d;--panel:#13242f;--base:#ffb475;--new:#8fe4d8}
body{margin:0;background:#0c151d;color:#f2f5f6;font:15px/1.5 system-ui,sans-serif;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
main{width:min(1180px,94%);margin:auto;padding:32px 0 54px}
h1,h2,p{margin:0}
h1{font-size:clamp(26px,4vw,42px);letter-spacing:-.045em;line-height:1.25}
h2{font-size:23px;letter-spacing:-.025em;margin:36px 0 12px}
small{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:650;color:var(--new)}
header,.desc,.axis,.legend,.actions,nav,.stats{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
header,.desc,.axis{justify-content:space-between}
header{padding-bottom:16px;border-bottom:1px solid var(--line)}
p,.desc,.axis,.legend,.note,#readout,summary{color:var(--muted)}
.desc,.axis,.legend,.note,#readout,summary{font-size:13px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);margin:18px 0 20px}
.stats article{padding:14px 18px}
.stats span{display:block;color:var(--muted);font-size:13px}
.stats strong{font-size:clamp(17px,2vw,23px);font-weight:600;line-height:1.55;letter-spacing:-.035em}
.stats i{font-style:normal;color:#7c98a9;padding:0 8px}
.legend{gap:16px}
nav,.actions{gap:7px}
nav{margin:10px 0 12px}
button,a{border-radius:6px;cursor:pointer;color:#c9d9df;background:#182731;padding:7px 13px;font:inherit;font-size:13px;font-weight:550;border:1px solid #32444f;text-decoration:none}
button:hover,a:hover{border-color:var(--new)}
:focus-visible{outline:2px solid white;outline-offset:3px}
button[aria-pressed=true]{background:var(--new);color:#0a262b;border-color:var(--new)}
figure{margin:0;position:relative;overflow:hidden;border-radius:9px;background:#1b2b36;aspect-ratio:1100/680;touch-action:pan-y;cursor:ew-resize;user-select:none;--cut:50%}
figure img{width:100%;position:absolute;inset:0;pointer-events:none}
#old{clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
figure:after{content:'';position:absolute;left:var(--cut);top:0;height:100%;border-left:2px solid #fff;filter:drop-shadow(0 0 3px #000)}
figure i{position:absolute;left:var(--cut);top:50%;transform:translate(-50%,-50%);background:white;color:#121c27;font:700 18px/38px system-ui;text-align:center;border-radius:50%;width:38px;box-shadow:0 2px 14px #0004;z-index:1}
figure b{position:absolute;top:14px;background:#0c151de6;padding:6px 11px;border-radius:4px;font-size:12px;font-weight:600;letter-spacing:.03em}
#l{left:14px}#r{right:14px}
#slider{width:100%;accent-color:var(--new);margin:14px 0 4px;cursor:ew-resize}
#caption{flex:1 1 60%}
.grid{display:grid;grid-template-columns:1fr 1.35fr;gap:28px;align-items:start}
table{border-collapse:collapse;width:100%}
td,th{text-align:right;padding:8px 6px;border-bottom:1px solid #273843;font-size:14px}
th:first-child{text-align:left}
th{font-weight:500;color:#bfd2de}
tbody th{color:#e8eff3;font-weight:400}
.base{color:var(--base)}.new{color:var(--new)}
.loads thead tr:first-child th:not(:first-child){text-align:center;background:var(--panel)}
.loads th:nth-child(2),.loads th:nth-child(4),.loads td:nth-child(2),.loads td:nth-child(4),.loads thead tr:first-child th:last-child{border-left:1px solid var(--line)}
article{background:var(--panel);border-radius:10px;padding:20px}
svg{display:block;width:100%;height:155px;background:linear-gradient(#314753 1px,transparent 1px);background-size:100% 25%;border-bottom:1px solid #577584;cursor:crosshair;touch-action:pan-y}
#readout{min-height:36px;padding-top:5px}
.note{margin-top:12px;max-width:98ch}
strong{color:#e7eff5}
.axis{margin:5px 0}
a,.actions button{padding:5px 9px}
details{margin-top:18px}summary{cursor:pointer}details[open] .actions{margin-top:10px}
footer{border-top:1px solid var(--line);margin-top:30px;padding-top:4px}
@media(max-width:820px){.grid{grid-template-columns:1fr;gap:18px}article{padding:15px}header{gap:5px}main{padding-top:18px}button{padding:7px 9px}figure b{top:8px}.stats article{padding:10px}.stats i{padding:0 3px}.stats{gap:5px}.stats strong{font-size:15px}.stats span{font-size:12px}}
@media(max-width:620px){.stats{grid-template-columns:1fr;margin:12px 0}.stats article{display:flex;align-items:center;justify-content:space-between;padding:7px 10px}.loads th,.loads td{font-size:12px;padding:7px 3px}.loads tbody td{white-space:nowrap}.loads tbody th{width:23%}.legend{gap:8px}header p{font-size:13px}#caption{flex-basis:100%}h2{font-size:21px}#l{left:8px}#r{right:8px}}
@media(max-width:365px){.stats strong{font-size:13px}.loads th,.loads td{font-size:11px}.stats span{font-size:11px}}
</style>
</head><body><main>
<header><div><small>RidgeWings &nbsp; / &nbsp; ${refinement?'Terrain refinement':'Terrain streaming'}</small><h1>AS 33 Me at Bjorli</h1></div>
<div><p>Chrome WebGPU &nbsp;·&nbsp; 1100 × 680 &nbsp;·&nbsp; 2× pixel density</p>
<a id="launch" hidden target="_blank" rel="noopener" href="/?location=bjorli&amp;aircraft=as33me&amp;preview=cockpit">Fly the AS 33 Me ↗</a></div></header>
<div class="stats">${cards.map(([title, fn])=>'<article><span>'+title+'</span><div><strong class="base">'+fn(before)+'</strong><i>→</i><strong class="new">'+fn(after)+'</strong></div></article>').join('')}</div>
<div class="desc"><div class="legend"><span class="base">● Before</span><span class="new">● After</span></div>
<span>Drag the divider or use the slider below.</span></div>
<nav id="views" aria-label="Camera"></nav>
<figure id="frame"><img id="current" alt="After"><img id="old" alt="Before"><i aria-hidden="true">↔</i><b id="l" class="base">Before</b><b id="r" class="new">After</b></figure>
<input id="slider" type="range" min="0" max="100" value="50" aria-label="Proportion of original screenshot">
<div class="desc"><p id="caption" aria-live="polite"></p><div class="actions"><a id="prev" target="_blank" rel="noopener">Before PNG ↗</a><a id="next" target="_blank" rel="noopener">After PNG ↗</a></div></div>
${refinement?'<p class="note">Both versions use terrain streaming. The revised flight prioritizes the wider valley at altitude. Use Departure and Settled to compare the first view with the fully loaded terrain. The in-game profiler was off for both timed flights.</p>':''}
<h2>Time from navigation</h2>
<table class="loads" aria-label="Loading times">
<thead><tr><th scope="col">Session</th><th colspan="2" scope="colgroup">Flight ready</th><th colspan="2" scope="colgroup">All 7 layers</th></tr>
<tr><th></th><th class="base">Before</th><th class="new">After</th><th class="base">Before</th><th class="new">After</th></tr></thead>
<tbody>${details.map(args=>loadRow(...args)).join('')}</tbody></table>
<p class="note"><strong>Flight ready</strong> measures when Free Flight became available. <strong>All 7 layers</strong> measures when the simulator first reported all seven photographic terrain layers. These milestones can occur in either order. They share a starting point, so the two times do not add together.</p>
<p class="note">At cold start the original build reported <span class="base">${zooms(before.loading.cold.readyLayers)}</span> at flight readiness. The updated build reported <span class="new">${zooms(after.loading.cold.readyLayers)}</span>. Higher zoom numbers indicate finer imagery.</p>
<p class="note">Cold start used a fresh browser context. Reload reused the same context after the flight. The camera and airfield inspections ran in separate fresh contexts with their own setup steps. Network response and cached data can vary.</p>
<h2>${duration} seconds of free flight</h2>
<section class="grid">
<table aria-label="Flight performance"><thead><tr><th>Frame timing</th><th class="base">Before</th><th class="new">After</th></tr></thead><tbody>
${rows.map(([title,key,digits=0,unit=''])=>'<tr><th scope="row">'+title+'</th>'+runs.map(({metrics},i)=>'<td class="'+(i?'new':'base')+'">'+(digits?metrics[key].toFixed(digits):integer(metrics[key]))+unit+'</td>').join('')+'</tr>').join('')}
</tbody></table>
<article><div class="desc"><strong>Slowest frame in each second</strong><div class="legend"><span class="base">● Before</span><span class="new">● After</span></div></div>
<div class="axis"><span>${top} ms</span><span>Lower is better</span></div>
<svg id="chart" viewBox="0 0 ${duration*4} ${top}" preserveAspectRatio="none" tabindex="0" role="slider" aria-label="Slowest frame by second" aria-valuemin="0" aria-valuemax="${duration-1}" aria-valuenow="0">
${peakPaths}<line id="cursor" y2="${top}" x1="2" x2="2" stroke="#fff" stroke-dasharray="4 3" opacity=".85"/></svg>
<div class="axis">${[0,.2,.4,.6,.8,1].map(x=>'<span>'+Math.round(x*duration)+' s</span>').join('')}</div>
<div id="readout"></div>
<div class="actions"><button id="basePeak">Before peak</button><button id="newPeak">After peak</button></div>
<p class="note">Point at the chart or focus it and use the arrow keys to inspect one second. Bars show the longest animation frame interval that began in that second.</p>
</article></section>
${refinement?`<h2>Work during loading and flight</h2>
<p class="note">The airfield logged <strong class="base">${before.ground}</strong> ground refreshes before and <strong class="new">${after.ground}</strong> after. The revised counter records updates that changed the grounded objects or surface. It excludes checks that found unchanged heights.</p>
<p class="note">The updated build prepared <strong>${after.cover.partialJobs}</strong> partial images, reused a canvas <strong>${after.cover.canvasesReused}</strong> times and skipped feathering <strong>${integer(after.cover.featherPixelsSkipped)}</strong> full-resolution pixels. It deferred interior reflections for ${after.budget.deferredCabin} frames and outdoor reflections for ${after.budget.deferredOutdoor} frames in total. These counts measure work, and cannot be converted directly to FPS.</p>`:''}
${replaySection()}
<footer>
<p class="note"><strong>Method.</strong> One unpiloted flight per production build. Timing started after the initial cockpit switch and six seconds of warm-up. Frame intervals include work throughout the browser, including scenery that continued streaming after warm-up. The 1% low converts the average duration of the slowest 1% of frames into FPS.</p>
<p class="note"><strong>Visual comparison.</strong> Each pair uses the same camera settings. The images were captured separately from the timed flights. The departure view shows the startup state. All other views were captured after the seven imagery layers loaded. Clouds, traffic and the flight path can vary.</p>
${refinement?'<p class="note">The revised flight also recorded aircraft and camera poses for the last 25 seconds. Its separate replay uses CPU profiling. The graph above shows the original moving flights.</p>':''}
<details><summary>Open raw measurements</summary>
${runs.map(({folder},i)=>'<div class="actions"><strong class="'+(i?'new':'base')+'">'+(i?'After':'Before')+'</strong>'+[...details,['flight','Frame intervals']].map(([key,title])=>'<a rel="noopener" target="_blank" href="'+folder+'/'+key+'.json">'+title+' ↗</a>').join('')+'</div>').join('')}
</details></footer>
</main><script>
const byId = id => document.getElementById(id);
if(location.protocol!=='file:'){
  byId('launch').hidden=false;
  byId('launch').style.cssText='display:inline-block;margin-top:8px';
}
const views = ${JSON.stringify(images)};
const peaks = ${JSON.stringify(runs.map(r=>r.peaks.map(v=>+v.toFixed(2))))};
function select(index) {
  const [file,label,note] = views[index];
  byId('current').src = byId('next').href = 'after/'+file+'.png';
  byId('old').src = byId('prev').href = '${reference}/'+file+'.png';
  byId('current').alt = label+' after terrain changes';
  byId('old').alt = label+' before terrain changes';
  byId('caption').textContent = note;
  Array.from(byId('views').children).forEach((b,i)=>b.setAttribute('aria-pressed',index===i));
}
views.forEach((v,i)=>{
  const b=document.createElement('button');
  b.textContent=v[1];
  b.onclick=()=>select(i);
  byId('views').append(b);
});
select(0);
const frame=byId('frame'), slider=byId('slider');
function move(v) {
  slider.value=v;
  frame.style.setProperty('--cut',slider.value+'%');
  byId('l').hidden=slider.value<12;
  byId('r').hidden=slider.value>88;
}
function drag(e) {
  const rect=frame.getBoundingClientRect();
  move((e.clientX-rect.left)/rect.width*100);
}
frame.onpointerdown=e=>{frame.setPointerCapture(e.pointerId);drag(e)};
frame.onpointermove=e=>{if(frame.hasPointerCapture(e.pointerId))drag(e)};
slider.oninput=()=>move(slider.value);
const chart=byId('chart'), count=peaks[0].length;
let selected=0;
function inspect(t) {
  const i=selected=Math.max(0,Math.min(count-1,t));
  const text=i+'–'+(i+1)+' s   ·   Before '+peaks[0][i].toFixed(1)+' ms   ·   After '+peaks[1][i].toFixed(1)+' ms';
  byId('readout').textContent=text;
  chart.setAttribute('aria-valuenow',i);
  chart.setAttribute('aria-valuetext',text);
  for(const x of ['x1','x2'])byId('cursor').setAttribute(x,4*i+2);
}
chart.onpointerdown=chart.onpointermove=e=>{
  const rect=chart.getBoundingClientRect();
  inspect(Math.floor((e.clientX-rect.left)*count/rect.width));
};
chart.onkeydown=e=>{
  const dest={ArrowLeft:selected-1,ArrowRight:selected+1,Home:0,End:count-1}[e.key];
  if(Number.isFinite(dest)){e.preventDefault();inspect(dest)}
};
const peak=index=>inspect(peaks[index].indexOf(Math.max(...peaks[index])));
byId('basePeak').onclick=()=>peak(0);
byId('newPeak').onclick=()=>peak(1);
peak(0);
</script></body></html>`;
writeFileSync(here('comparison.html'),html);
console.table(runs.map(({folder,loading,metrics})=>({folder,cold:seconds(loading.cold.ready),coldFull:seconds(loading.cold.full),warm:seconds(loading.warm.ready),warmFull:seconds(loading.warm.full),...metrics})));
