// Compare only local, matched WebGPU renders. No captures enter the game.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {bandMetrics,edgeMetrics} from './m39-edge-metrics.mjs';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const label=process.argv[2]??'final';
assert.match(label,/^[a-z0-9-]+$/);
assert.notEqual(label,'control');
const bands=process.argv.includes('--bands');
const edges=bands||process.argv.includes('--edges');
const crowns=process.argv.includes('--crowns');
const m40=crowns||process.argv.includes('--m40');
const m39=m40||edges||process.argv.includes('--m39');
const base=crowns?'tmp/m40/finish/views-':m40?'tmp/m40/views-':bands?'tmp/m39/bands/views-':edges?'tmp/m39/edges/views-':m39?'tmp/m39/views-':'tmp/m38/views-';
const title=crowns?'Cloud crowns over Romsdalen':m40?'Cumulus groups over Romsdalen':bands?'Backlit wisps over Romsdalen':edges?'Cloud edges over Romsdalen':m39?'Cloud structure over Romsdalen':'Light over Romsdalen';
// Approximate the first bright, nearly neutral cloud pixels in the
// unobstructed centre of the 2,000 m sky. Use runs to ignore speckles.
// This measures screen-space relief in this pose, not cloud altitude.
function cloudLine(path){
 const {width,height,channels,out}=decodeRgbPng(readFileSync(path+'.png'));
 assert.deepEqual([width,height],[1440,900]);
 const tops=[];
 // M40 moves the crowns. Sample across the valley, omitting the yaw string,
 // and report columns without a bright top separately from height spread.
 for(let x=m40?204:515;x<(m40?1380:975);x++){
  if(m40&&x>=690&&x<750)continue;
  let count=0;
  for(let y=80;y<348;y++){
   const i=channels*(y*width+x);
   count=out[i]>178&&out[i+2]-out[i]<15?count+1:0;
   if(count===4){tops.push(y-3);break;}
  }
 }
 assert.ok(tops.length>=400,'Check cloud-line framing');
 tops.sort((a,b)=>a-b);
 const percentile=p=>tops[Math.floor(p*tops.length)];
 return {columns:tops.length,medianY:percentile(.5),spread:percentile(.9)-percentile(.1)};
}
// Average out temporal noise before looking for small lighting differences
// in the central sunlit crown. Skip the yaw string and the silhouette.
// Count blue pixels separately in the gap over the valley.
function crownMetrics(path){
 const width=1440;
 const luma=new Float32Array(width*248);
 let gap=0;
 for(let i=0;i<8;i++){
  const {channels,out}=decodeRgbPng(readFileSync(path+'-sky-'+i+'.png'));
  for(let y=140;y<248;y++)for(let x=460;x<924;x++){
   const p=y*width+x,k=p*channels;
   if(y>=204&&y<242&&x<642&&out[k+2]-out[k]>=16)gap++;
   luma[p]+=(.2126*out[k]+.7152*out[k+1]+.0722*out[k+2])/8;
  }
 }
 let energy=0,n=0;
 for(let y=156;y<208;y++)for(let x=658;x<916;x++){
  if(x>=688&&x<752)continue;
  const p=y*width+x;
  energy+=(luma[p]-.25*(luma[p-5]+luma[p+5]+luma[p-width*5]+luma[p+width*5]))**2;
  n++;
 }
 return {gapFraction:gap/(8*182*38),interiorRms:Math.sqrt(energy/n)};
}
function measure(view,mode){
 const path=base+view+'/'+mode;
 const data=JSON.parse(readFileSync(path+'.json'));
 if(m39)console.log(view,mode,cloudLine(path));
 if(m40)console.log(view,mode,'Backlit region',bandMetrics(path));
 if(crowns)console.log(view,mode,edgeMetrics(path),crownMetrics(path));
 if(edges){
  if(bands){
   data.bands=bandMetrics(path);
   console.log(view,mode,data.bands);
  }
  data.edge=edgeMetrics(path);
  console.log(view,mode,data.edge);
 }
 const {width,height,channels,out}=decodeRgbPng(readFileSync(path+'-sun.png'));
 assert.deepEqual([width,height],[1440,900]);
 function luma(x,y,w,h){
  const values=[];
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
   const p=(j*width+i)*channels;
   values.push(.2126*out[p]+.7152*out[p+1]+.0722*out[p+2]);
  }
  return values.sort((a,b)=>a-b);
 }
 // In both fixed poses this strip is entirely on the near cliff. Using
 // shaft distance for cloud depth can bring bright blocks over the rock.
 const cliff=luma(20,447,520,80);
 const rim=luma(650,160,220,110);
 return {...data,leaks:cliff.filter(y=>y>204).length,rim90:rim[Math.floor(.9*rim.length)]};
}
for(const mode of ['explorer','flight']){
 const a=measure('control',mode),b=measure(label,mode);
 assert.deepEqual(a.row,b.row);
 assert.equal(a.browser,b.browser);
 for(const view of m39?['day','sunward','near','moving']:['day','sunward']){
  const stats=sample=>view==='day'?sample.stats:sample.stats[view];
  for(const key of ['renderer','profile','quality','resolution','march','scale']){
   assert.equal(stats(a)[key],stats(b)[key],mode+' '+view+' '+key);
  }
  console.log(mode,view,...[a,b].map(s=>[stats(s).median,stats(s).p95].map(t=>t.toFixed(1))));
 }
 for(const sample of [a,b]){
  const {leaks,rim90}=sample;
  console.log(mode,{leaks,rim90});
  assert.equal(leaks,0,'Bright pixels on the shadowed cliff');
 }
 if(bands){
  assert.ok(b.bands.rippleRms<a.bands.rippleRms,mode+' horizontal bands did not decrease');
  assert.ok(b.bands.flickerRms<=a.bands.flickerRms+.1,mode+' backlit temporal noise increased');
  assert.ok(b.edge.widthPx<=a.edge.widthPx+.25,mode+' daytime silhouette softened');
  assert.ok(b.edge.flickerRms<=a.edge.flickerRms+.1,mode+' daytime temporal noise increased');
 }else if(edges){
  assert.ok(b.edge.widthPx<a.edge.widthPx,mode+' cloud transition did not narrow');
  assert.ok(b.edge.flickerRms<a.edge.flickerRms,mode+' temporal noise did not decrease');
 }
 if(!m39)assert.ok(b.rim90>a.rim90,'Backlit cloud highlight did not brighten');
}

let stops=[];
if(crowns&&process.argv.includes('--route')){
 const report=name=>JSON.parse(readFileSync('tmp/m40/finish/flight-'+name+'/graphics.json'));
 const a=report('control'),b=report(label);
 assert.equal(a.distance,b.distance);
 for(const k of ['frames','updates','quality','resolution','profile'])assert.equal(a.stats[k],b.stats[k]);
 stops=[0,450,900,1350,a.stats.frames-1];
}
writeFileSync(base+label+'/compare.html',`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RidgeWings · ${title}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#07141d;color:#f5f8fa;font:15px system-ui;min-height:100svh;display:grid;place-content:center}
main{width:clamp(min(96vw,540px),calc((100svh - 145px)*1.6),min(96vw,1440px))}
header,footer{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap;padding:14px 0}
h1{font-size:19px;margin:0}small{color:#adc6d5}
button,select{background:#122937;border:1px solid #45606f;color:inherit;font:inherit;border-radius:7px;padding:7px 14px;cursor:pointer}
button:hover,select:hover{border-color:#88dfd1}
section{aspect-ratio:1.6;position:relative;--split:50%;overflow:hidden;border-radius:8px}
img{width:100%;height:100%;position:absolute;inset:0}
#old{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
section.zoom img{width:400%;height:auto;left:-150%;top:-5.1111%}
section.zoom #old{clip-path:inset(0 calc((250% - var(--split))/4) 0 0)}
section.rim img{width:400%;height:auto;left:-300%;top:-25%}
section.rim #old{clip-path:inset(0 calc((100% - var(--split))/4) 0 0)}
section:after{content:"";position:absolute;inset:0 auto 0 var(--split);border-left:1px solid white;pointer-events:none}
section input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0}
section:focus-within{outline:2px solid #92eedb}
input{flex:1;accent-color:#8be4d2;cursor:ew-resize;min-width:60px}
</style>
<main><header><div><h1>RidgeWings · ${title}</h1>
<small>Drag across the image to compare the same view and weather.</small></div>
<select aria-label="View">
${bands?`<option value="explorer-rim-0" selected>4× backlit wisps · Explorer</option>
<option value="flight-rim-0">4× backlit wisps · Cockpit</option>`:''}
${edges||crowns?`<option value="explorer-sky-0">4× cloud edge · Explorer</option>
<option value="flight-sky-0">4× cloud edge · Cockpit</option>`:''}
${m39?`<option value="explorer-near">Nearby cumulus · Explorer</option>
<option value="flight-near">Nearby cumulus · Cockpit</option>
<option value="explorer-end">After 151 m · Explorer</option>
<option value="flight-end">After 151 m · Cockpit</option>`:''}
<option value="explorer-sun" ${bands||m40?'':'selected'}>Backlit clouds · Explorer</option>
<option value="flight-sun">Backlit clouds · Cockpit</option>
<option value="explorer" ${m40?'selected':''}>2,000 m · Explorer</option>
<option value="flight">2,000 m · Cockpit</option>
${stops.map((s,i)=>`<option value="route-${s}">Flight · ${i===0?'Bjorli':i===4?'Molde':Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}</option>`).join('')}
</select></header>
<section><img id="new" alt="Updated clouds"><img id="old" alt="Previous clouds">
<input type="range" aria-label="Image split"></section>
<footer><button id="before">${crowns?'Opening M40':'Before'}</button><input type="range" aria-label="Comparison split"><button id="after">${crowns?'Final M40':'After'}</button></footer></main>
<script>
const menu=document.querySelector('select'),sliders=document.querySelectorAll('input');
function split(value){
 document.querySelector('section').style.setProperty('--split',value+'%');
 for(const s of sliders)s.value=value;
}
function load(){
 document.querySelector('section').classList.toggle('rim',menu.value.includes('-rim-'));
 document.querySelector('section').classList.toggle('zoom',menu.value.includes('-sky-'));
 const route=menu.value.startsWith('route-');
 const image=(route?menu.value.slice(6):menu.value)+'.png';
 document.querySelector('#new').src=(route?'../flight-${label}/':'')+image;
 document.querySelector('#old').src=(route?'../flight-control/':'../views-control/')+image;
}
menu.onchange=load;
for(const s of sliders)s.oninput=()=>split(s.value);
document.querySelector('#before').onclick=()=>split(100);
document.querySelector('#after').onclick=()=>split(0);
load();
</script></html>`);
