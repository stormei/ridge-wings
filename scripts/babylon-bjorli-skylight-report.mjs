// node scripts/babylon-bjorli-skylight-report.mjs
// Generate a local, self-contained timeline and link to the original captures.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';

const file=name=>new URL('../tmp/skylight-comparison/'+name,import.meta.url);
const builds=['before','after'];
const repeats=['replay','replay-repeat'];
const labels=['Before','After'];
const number=x=>x.toLocaleString('en-US');
const fps=x=>x.toFixed(2);
const ms=x=>x.toFixed(1)+' ms';
const seconds=x=>(x/1000).toFixed(2)+' s';
const sum=values=>values.reduce((a,b)=>a+b,0);
const views=[
 ['cockpit','Cockpit','Check the light on the instrument hood, panel edges and side rails.'],
 ['panel','Instruments','Check the dial rims, needles, stick and switches at close range.'],
 ['turn-1','Turn 1','Compare the same recorded camera and glider pose early in the turn.'],
 ['turn-2','Turn 2','Check the panel and canopy frame at the second recorded pose.'],
 ['valley','Side view','Compare the canopy rail and the light on the side of the cockpit.'],
 ['bank-incoming','Bank · loading','The camera has just moved to a 50° bank. Terrain can still be loading.'],
 ['bank-settled','Bank · settled','Compare the cockpit shading after the scenery has had time to settle.'],
 ['final-settled','Approach','Check the runway and forest against the front edge of the cockpit.'],
 ['exterior','Exterior','Check the wings and valley from the chase camera.']
].filter(([name])=>{
 const present=builds.every(dir=>existsSync(file(dir+'/'+name+'.png')));
 assert(present||name.startsWith('turn-'),'Missing comparison pair for '+name);
 return present;
});

function readBuild(dir){
 const read=name=>JSON.parse(readFileSync(file(dir+'/'+name+'.json'),'utf8'));
 const {gaps,summary}=read('flight');
 const cold=read('cold'),warm=read('warm');
 assert([cold.ready,cold.full,warm.ready,warm.full].every(Number.isFinite),'Incomplete loading times in '+dir);
 assert(gaps.length>0&&gaps.every(x=>Number.isFinite(x)&&x>0),'Invalid frame intervals in '+dir);
 const trials=repeats.map(name=>{
  const {sky,summary:s}=read(name);
  assert(sky?.length&&sky.every(([time,cpu,count])=>Number.isFinite(time)&&Number.isFinite(cpu)&&cpu>=0&&
    Number.isInteger(count)&&count>=0),'Missing skylight samples in '+dir+'/'+name);
  const times=sky.map(row=>row[1]);
  return {sky,summary:s,mean:sum(times)/times.length,peak:Math.max(...times),
   over:times.filter(t=>t>1000/60).length,pipelines:sum(sky.map(row=>row[2]))};
 });
 const duration=Math.round(sum(gaps)/1000);
 let end=0;
 const late=gaps.filter(gap=>(end+=gap)>=(duration-25)*1000);
 return {cold,warm,summary,trials,duration,lateRate:1000*late.length/sum(late),latePeak:Math.max(...late),
  peak:Math.max(...trials.map(t=>t.peak)),pipelines:sum(trials.map(t=>t.pipelines)),
  over50:gaps.filter(t=>t>50).length,over100:gaps.filter(t=>t>100).length};
}
const versions=builds.map(readBuild);
const duration=versions[0].duration;
const frames=versions[0].trials[0].sky.length;
assert(versions[1].duration===duration,'Free flight durations differ');
assert(versions.every(v=>v.trials.every(t=>t.sky.length===frames&&t.summary.poses===frames)),
 'Replay samples must correspond to the same ordered set of poses');

function pairRow(title,read,format=number,runs=versions){
 return '<tr><th scope="row">'+title+'</th>'+runs.map((data,i)=>
  '<td class="'+builds[i%2]+'">'+format(read(data))+'</td>').join('')+'</tr>';
}
function card(title,read,format=number){
 return '<div><span>'+title+'</span><strong class="before">'+format(read(versions[0]))+
  '</strong><i>→</i><strong class="after">'+format(read(versions[1]))+'</strong></div>';
}
const pair='<th scope="col" class="before">Before</th><th scope="col" class="after">After</th>';
const replayRuns=repeats.flatMap((_,i)=>versions.map(v=>v.trials[i]));
const traces=repeats.map((_,i)=>versions.map(v=>v.trials[i].sky));
const links=[['cold','Cold start'],['warm','Reload'],['flight','Free flight'],['replay','Replay 1'],['replay-repeat','Replay 2']];

function depthComparison(){
 const datasets=builds.map(dir=>{
  const name=['replay-repeat-depth','maps-depth'].find(stem=>{
   const url=file(dir+'/'+stem+'.json');
   return existsSync(url)&&JSON.parse(readFileSync(url)).some(row=>row.light==='sun');
  });
  assert(name,'Missing paired aircraft shadow maps in '+dir);
  const path=dir+'/'+name+'.json';
  return {path,maps:JSON.parse(readFileSync(file(path)))};
 });
 const [a,b]=datasets.map(v=>v.maps);
 assert.equal(a.length,b.length);
 const rows=['sky','sun'].map((light,i)=>{
  const maps=a.filter(m=>m.light===light);
  assert.equal(maps.length,6);
  const pairs=maps.map(m=>{
   const n=b.find(row=>row.index===m.index&&row.light===light);
   assert(n&&[m,n].every(r=>r.width===2048&&r.height===2048&&r.covered>0&&r.hash?.length===64));
   return [m,n];
  });
  const counts=builds.map((_,j)=>sum(pairs.map(p=>p[j].draws))/pairs.length);
  const matched=pairs.filter(([m,n])=>m.hash===n.hash).length;
  return '<tr><th scope="row">'+['Cockpit skylight','Aircraft sun'][i]+'</th><td>'+matched+' of '+pairs.length+
   '</td>'+counts.map((n,j)=>'<td class="'+builds[j]+'">'+n.toFixed(1)+'</td>').join('')+'</tr>';
 });
 return '<section><h2>Shadow detail</h2><p>Both lights now share a shader for bending wings and airbrakes. The skylight also skips parts outside its shadow volume. The table compares every depth value in each 2048 × 2048 map at six poses. Caster counts show the average number of parts submitted at those poses.</p>'+
  '<table aria-label="Shadow map comparison"><thead><tr><th>Light</th><th>Identical maps</th><th class="before">Casters before</th><th class="after">Casters after</th></tr></thead><tbody>'+
  rows.join('')+'</tbody></table><p class="note">Matching SHA-256 hashes cover the shadow maps only. Scenery, reflections and temporal filtering can still vary in the colour images.</p>'+
  '<div class="controls">'+datasets.map(({path},i)=>'<a href="'+path+'" target="_blank" rel="noopener">'+labels[i]+' hashes ↗</a>').join('')+'</div></section>';
}

function interactive(views,traces){
 const byId=id=>document.getElementById(id);
 const div=byId('frame'),slider=byId('slider');
 const buttons=Array.from(byId('views').children);
 function choose(i){
  const [file,title,note]=views[i];
  for(const dir of ['before','after']){
   const img=byId(dir+'Img');
   img.src=byId(dir+'Link').href=dir+'/'+file+'.png';
   img.alt=title+' '+dir+' the skylight changes';
  }
  buttons.forEach((button,j)=>button.setAttribute('aria-pressed',i===j));
  byId('caption').textContent=note;
 }
 buttons.forEach((button,i)=>button.onclick=()=>choose(i));
 choose(0);
 function move(value){
  slider.value=value;
  div.style.setProperty('--cut',slider.value+'%');
  byId('left').hidden=slider.value<15;
  byId('right').hidden=slider.value>85;
  slider.setAttribute('aria-valuetext',slider.value+'% before, '+(100-slider.value)+'% after');
 }
 function fraction(e,element){
  const box=element.getBoundingClientRect();
  return Math.max(0,Math.min(1,(e.clientX-box.left)/box.width));
 }
 div.onpointerdown=e=>{div.setPointerCapture(e.pointerId);move(fraction(e,div)*100);};
 div.onpointermove=e=>{if(div.hasPointerCapture(e.pointerId))move(fraction(e,div)*100);};
 slider.oninput=()=>move(slider.value);
 move(50);
 byId('fly').hidden=location.protocol==='file:';

 const chart=byId('chart'),last=traces[0][0].length-1;
 const peakMs=Math.max(...traces.flat(1).map(rows=>Math.max(...rows.map(r=>r[1]))));
 const ceiling=Math.max(1,Math.ceil(peakMs/(peakMs>10?5:1))*(peakMs>10?5:1));
 let trial=0,selected=0;
 const peak=index=>traces[trial][index].reduce((best,row,i,all)=>row[1]>all[best][1]?i:best,0);
 function inspect(index){
  selected=Math.min(last,Math.max(0,index));
  byId('cursor').style.left=100*selected/last+'%';
  byId('pose').textContent='Pose '+(selected+1).toLocaleString('en-US');
  for(const [j,trace] of traces[trial].entries()){
   const [at,cpu,count]=trace[selected];
   byId('read'+j).textContent=(at/1000).toFixed(3)+' s  ·  '+cpu.toFixed(2)+' ms  ·  '+count+' new pipeline'+(count===1?'':'s');
  }
  chart.setAttribute('aria-valuenow',selected+1);
  chart.setAttribute('aria-valuetext',byId('pose').textContent+', Before '+byId('read0').textContent+
   ', After '+byId('read1').textContent);
 }
 function plot(run){
  trial=run;
  byId('ceiling').textContent=ceiling+' ms';
  for(const [j,trace] of traces[trial].entries()){
   byId('run'+j).setAttribute('aria-pressed',j===trial);
   // Every point uses the same pose and CPU scales in both builds and both trials.
   const svg=byId('trace'+j);
   svg.setAttribute('viewBox','0 0 '+last+' '+ceiling);
   svg.children[0].setAttribute('d',trace.map(([,cpu],i)=>(i?'L':'M')+i+' '+(ceiling-cpu)).join(''));
   svg.children[1].setAttribute('d',trace.map(([,,count],i)=>count?'M'+i+' 0v'+ceiling*.09:'').join(''));
  }
  byId('next').disabled=!traces[trial].some(rows=>rows.some(row=>row[2]));
  inspect(selected);
 }
 chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);inspect(Math.round(last*fraction(e,chart)));};
 chart.onpointermove=e=>inspect(Math.round(last*fraction(e,chart)));
 chart.onkeydown=e=>{
  const to={ArrowRight:selected+1,ArrowLeft:selected-1,ArrowUp:selected+1,ArrowDown:selected-1,
   PageUp:selected+50,PageDown:selected-50,Home:0,End:last}[e.key];
  if(Number.isFinite(to)){e.preventDefault();inspect(to);}
 };
 byId('next').onclick=()=>{
  for(let d=1;d<=last+1;d++){
   const index=(selected+d)%(last+1);
   if(traces[trial].some(trace=>trace[index][2]))return inspect(index);
  }
 };
 for(const i of [0,1]){
  byId('run'+i).onclick=()=>plot(i);
  byId('peak'+i).onclick=()=>inspect(peak(i));
 }
 plot(0);
 inspect(peak(0));
}

const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cockpit skylight · AS 33 Me at Bjorli · RidgeWings</title>
<style>
*{box-sizing:border-box}
:root{color-scheme:dark;--line:#2e4352;--muted:#b4c6d0;--panel:#13242f;--before:#ffb475;--after:#8fe4d8}
body{margin:0;background:#0c151d;color:#f2f5f6;font:15px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
main{width:min(1140px,94%);margin:auto;padding:26px 0 48px}
h1,h2,p,figure{margin:0}
h1{font-size:clamp(27px,3.5vw,41px);letter-spacing:-.045em}
h2{font-size:22px;letter-spacing:-.03em;margin-bottom:8px}
small{font-size:11px;letter-spacing:.15em;text-transform:uppercase;font-weight:650;color:var(--after)}
a,button,summary,input{cursor:pointer}
a,button{font:inherit;font-size:13px;font-weight:550;color:#dce6ed;text-decoration:none;border:1px solid var(--line);border-radius:7px;background:#182a37;padding:7px 11px}
a:hover,button:hover:not(:disabled){border-color:var(--after)}
button:disabled{opacity:.6;cursor:default}
button[aria-pressed=true],#fly{background:var(--after);color:#0c262b;border-color:var(--after)}
#fly{padding:9px 14px}
:focus-visible{outline:2px solid white;outline-offset:3px}
.before{color:var(--before)}.after{color:var(--after)}
p,summary{font-size:13px;color:var(--muted)}
.row,header,nav,.controls{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.row,header{justify-content:space-between}
header{padding-bottom:16px;border-bottom:1px solid var(--line)}
.stats,.cols{display:grid;gap:12px}
.stats{grid-template-columns:repeat(4,1fr);margin:17px 0}
.stats>div,article{background:var(--panel);border-radius:10px;padding:14px 16px}
.stats span{display:block;color:var(--muted);font-size:13px}
.stats strong{font-size:clamp(17px,1.8vw,22px);letter-spacing:-.03em;font-weight:630}
.stats i{margin:0 7px;font-style:normal;color:#85a0b0}
.legend{display:flex;gap:16px;align-items:center;font-weight:600;font-size:13px}
nav{margin:9px 0 12px}
figure{position:relative;overflow:hidden;aspect-ratio:1100/680;user-select:none;touch-action:pan-y;cursor:ew-resize;--cut:50%;border-radius:10px;background:var(--panel)}
figure img{position:absolute;inset:0;width:100%;pointer-events:none}
#beforeImg{clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
figure:after,figure i,#cursor{position:absolute;left:var(--cut);pointer-events:none}
figure:after,#cursor{content:'';inset-block:0;width:2px;background:#fff;box-shadow:0 0 6px #0008}
figure i{top:50%;transform:translate(-50%,-50%);border-radius:50%;background:#fff;color:#142635;z-index:1;text-align:center;font:700 18px/36px system-ui;width:36px}
figure b{position:absolute;top:12px;border-radius:5px;background:#0a1621ec;padding:5px 10px;font-size:12px}
#left{left:12px}#right{right:12px}
#slider{width:100%;margin:13px 0 7px;accent-color:var(--after)}
#caption{flex:1 1 60%}
section,footer{margin-top:28px;padding-top:20px;border-top:1px solid var(--line)}
article{margin-top:14px}
#chart{position:relative;touch-action:pan-y;cursor:crosshair;background:#0e1b25}
svg{display:block;height:100px;width:100%;background:linear-gradient(#304552 1px,transparent 1px);background-size:100% 50%}
path{stroke:currentColor;fill:none;stroke-width:1.4;vector-effect:non-scaling-stroke}
path+path{stroke-width:3}
#cursor{width:1px}
#readouts{display:grid;grid-template-columns:auto 1fr 1fr;gap:14px;margin-bottom:10px;font-size:13px}
#readouts strong{font-weight:600}
.axis{font-size:12px;color:var(--muted);margin:5px 0}
#chartLabel{max-width:90ch;margin-top:6px}
table{border-collapse:collapse;width:100%;font-size:14px}
td,th{text-align:right;padding:8px 5px;border-bottom:1px solid var(--line)}
th:first-child{text-align:left}
th{font-weight:500}
tbody th{font-weight:400}
#replays{margin-top:14px}
#replays thead tr:first-child th:not(:first-child){text-align:center;background:var(--panel)}
#replays tr>*:nth-child(even),#replays [colspan]{border-left:1px solid var(--line)}
.cols{grid-template-columns:1fr 1fr;gap:28px}
.cols>*{min-width:0}
.note{margin-top:10px;max-width:100ch}
details{margin-top:15px}
details .controls{margin-top:10px}
details strong{width:60px}
@media(max-width:960px){
 .stats{grid-template-columns:repeat(2,1fr);gap:8px}
 .stats>div{padding:10px 12px}
 #readouts{grid-template-columns:1fr;gap:3px}
}
@media(max-width:740px){
 .cols{grid-template-columns:1fr;gap:14px}
 a,button{padding:6px 8px;font-size:12px}
 #caption{flex-basis:100%}
 article{padding:12px}
 figure b{font-size:11px;padding:3px 6px;top:6px}
 #left{left:6px}#right{right:6px}
 #replays{font-size:12px}
 #replays th,#replays td{padding:7px 3px}
 #replays tbody td{white-space:nowrap}
}
@media(max-width:500px){
 main{padding-top:15px}
 header h1{font-size:25px}
 .stats strong{font-size:14px}
 .stats i{margin:0 4px}
 .stats span{font-size:12px}
 .stats>div{padding:8px}
 #replays{font-size:11px}
 #replays tbody th{width:23%}
 #readouts{font-size:12px}
 .controls{gap:5px}
}
@media(max-width:374px){
 .stats{grid-template-columns:1fr}
 .stats>div{display:flex;align-items:center}
 .stats span{margin-right:auto}
 #replays{font-size:10px}
}
</style></head><body><main>
<header><div><small>RidgeWings &nbsp; / &nbsp; Cockpit skylight</small><h1>AS 33 Me at Bjorli</h1></div>
<div class="controls"><a href="#turn">Inspect replay ↓</a><a id="fly" hidden target="_blank" rel="noopener" href="/?location=bjorli&amp;aircraft=as33me&amp;preview=cockpit">Fly the AS 33 Me ↗</a></div></header>
<div class="stats">
${card('Cold start to Free Flight',v=>v.cold.ready,seconds)}
${card('Free flight · Average FPS',v=>v.summary.fps,fps)}
${card('Skylight peak · Both replays',v=>v.peak,ms)}
${card('New skylight pipelines · Both replays',v=>v.pipelines)}
</div>
<div class="row"><div class="legend"><span class="before">● Before</span><span class="after">● After</span></div><p>Drag the divider or use the slider below.</p></div>
<nav aria-label="Camera view" id="views">${views.map(([,title])=>'<button>'+title+'</button>').join('')}</nav>
<figure id="frame"><img id="afterImg" alt="After"><img id="beforeImg" alt="Before"><i aria-hidden="true">↔</i><b class="before" id="left">Before</b><b class="after" id="right">After</b></figure>
<input id="slider" type="range" min="0" max="100" value="50" aria-label="Before image coverage">
<div class="row"><p id="caption" aria-live="polite"></p><div class="controls"><a id="beforeLink" target="_blank" rel="noopener">Before PNG ↗</a><a id="afterLink" target="_blank" rel="noopener">After PNG ↗</a></div></div>
${depthComparison()}
<section id="turn">
<div class="row"><h2>Skylight CPU time during the turn</h2>
<div class="controls"><button id="run0">Replay 1</button><button id="run1">Replay 2</button></div></div>
<p>Each replay follows the same ${number(frames)} recorded poses from 25 seconds of flight. The upper trace shows the original pass. The lower trace shows the revised pass. Both use the same scale.</p>
<article>
<div id="readouts"><strong id="pose"></strong><div class="before">Before &nbsp; <span id="read0"></span></div><div class="after">After &nbsp; <span id="read1"></span></div></div>
<div class="row axis"><span id="ceiling"></span><span>Each trace starts at 0 ms</span></div>
<div id="chart" tabindex="0" role="slider" aria-label="Replay pose" aria-valuemin="1" aria-valuemax="${frames}" aria-describedby="chartLabel">
${builds.map((dir,i)=>'<svg id="trace'+i+'" class="'+dir+'" preserveAspectRatio="none" aria-hidden="true"><path/><path/></svg>').join('')}
<div id="cursor"></div></div>
<div class="row axis">${[0,.25,.5,.75,1].map(x=>'<span>'+number(1+Math.round(x*(frames-1)))+'</span>').join('')}</div>
<div class="controls"><button id="peak0">Before peak</button><button id="peak1">After peak</button><button id="next">Next pipeline</button></div>
<p id="chartLabel">Point at a pose or use the arrow keys. Page Up and Page Down move 50 poses. A tick above a trace marks a synchronous pipeline creation. Each replay has its own elapsed time.</p>
</article>
<table id="replays" aria-label="Matched turn comparisons">
<thead><tr><th scope="col">Metric</th><th colspan="2" scope="colgroup">Replay 1</th><th colspan="2" scope="colgroup">Replay 2</th></tr><tr><th></th>${pair}${pair}</tr></thead><tbody>
${pairRow('Skylight CPU per frame',t=>t.mean,x=>x.toFixed(2)+' ms',replayRuns)}
${pairRow('Peak skylight CPU',t=>t.peak,ms,replayRuns)}
${pairRow('Skylight over 16.67 ms',t=>t.over,number,replayRuns)}
${pairRow('New skylight pipelines',t=>t.pipelines,number,replayRuns)}
${pairRow('Average FPS',t=>t.summary.fps,fps,replayRuns)}
${pairRow('1% low FPS',t=>t.summary.low1,fps,replayRuns)}
${pairRow('Longest frame',t=>t.summary.peak,ms,replayRuns)}
</tbody></table>
<p class="note">Skylight timings measure CPU time inside the shadow pass, including browser waits. Pipeline counts include synchronous creations within that pass. The flight model was paused and profiling enabled. Frame intervals include the rest of the scene and browser. Weather and loading can vary.</p>
</section>
<section class="cols">
<div><h2>Loading time</h2><table aria-label="Loading time"><thead><tr><th>From navigation</th>${pair}</tr></thead><tbody>
${pairRow('Cold · Free Flight',v=>v.cold.ready,seconds)}
${pairRow('Cold · All 7 layers',v=>v.cold.full,seconds)}
${pairRow('Reload · Free Flight',v=>v.warm.ready,seconds)}
${pairRow('Reload · All 7 layers',v=>v.warm.full,seconds)}
</tbody></table>
<p class="note">Cold starts used a fresh browser context. Reloads reused the context after the flight. Both milestones count from navigation. Free Flight marks when the flight controls were available. The second milestone tracks all seven terrain layers.</p></div>
<div><h2>${duration} seconds of free flight</h2><table aria-label="Free flight performance"><thead><tr><th>Metric</th>${pair}</tr></thead><tbody>
${pairRow('Average FPS',v=>v.summary.fps,fps)}
${pairRow('1% low FPS',v=>v.summary.low1,fps)}
${pairRow('95th percentile',v=>v.summary.p95,ms)}
${pairRow('99th percentile',v=>v.summary.p99,ms)}
${pairRow('Frames over 50 ms',v=>v.over50)}
${pairRow('Frames over 100 ms',v=>v.over100)}
${pairRow('Longest frame',v=>v.summary.longest,ms)}
${pairRow('Final 25 s · FPS',v=>v.lateRate,fps)}
${pairRow('Final 25 s · Longest frame',v=>v.latePeak,ms)}
${pairRow('New synchronous pipelines',v=>v.summary.sync)}
</tbody></table></div></section>
<footer>
<p>Chrome WebGPU · 1100 × 680 CSS pixels · 2× pixel density</p>
<p class="note">One live flight per build, timed after the cockpit switch and six seconds of warm-up. The 1% low converts the mean duration of the slowest 1% of frames to FPS. Paths and network responses can differ. Screenshots were taken separately with the same camera settings.</p>
<details><summary>Raw measurements</summary>
${builds.map((dir,i)=>'<div class="controls"><strong class="'+dir+'">'+labels[i]+'</strong>'+links.map(([file,title])=>'<a href="'+dir+'/'+file+'.json" target="_blank" rel="noopener">'+title+' ↗</a>').join('')+'</div>').join('')}
</details></footer></main>
<script>(${interactive})(${JSON.stringify(views)},${JSON.stringify(traces)})</script></body></html>`;
writeFileSync(file('comparison.html'),html);
console.table(versions.map((v,i)=>({build:labels[i],cold:seconds(v.cold.ready),reload:seconds(v.warm.ready),
 fps:fps(v.summary.fps),low1:fps(v.summary.low1),peakSky:ms(v.peak),newSkyPipelines:v.pipelines})));
