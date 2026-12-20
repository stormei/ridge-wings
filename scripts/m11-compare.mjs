// Build a local, offline wipe comparison from paired m11-views captures.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {presets} from '../src/ui/scenery-review/presets.js';

const folder=process.argv[2];
assert.ok(folder,'Pass the paired capture directory');
const m16=process.argv.includes('--m16');
const m15=m16||process.argv.includes('--m15');
const m14=m15||process.argv.includes('--m14');
const m13=m14||process.argv.includes('--m13');
const m12=m13||process.argv.includes('--m12');
const reference=m16?'M15':m15?'M14':m14?'M13':m13?'M12':m12?'M11':'Before';
const version=m16?'M16':m15?'M15':m14?'M14':m13?'M13':m12?'M12':'M11';
const keys=m16?['river','current','chute','rapids']:m15?['mirror','shore','river','bend','basin','tarn','upland']:m14?['tarn','basin','river','upland']:m12?[...Object.keys(presets).filter(k=>!['eikesdal','chute','current','rapids','mirror','tarn','basin','upland'].includes(k)&&(m13||!['farm','bend','pass'].includes(k))),'cockpit']:['valley','runway','forest','canopy','ridge','alpine','cockpit'];
function inspect(mode,key){
 const file=join(folder,mode+'-'+key);
 const d=JSON.parse(readFileSync(file+'.json','utf8'));
 assert.equal(d.key,key);
 assert.equal(d.mode,mode);
 assert.equal(d.renderer,'webgpu');
 assert.deepEqual(d.errors,[]);
 assert.equal(d.vegetation.pending,false);
 assert.equal(d.vegetation.forestRealism,m12||mode==='after');
 assert.equal(d.lods,'z18,z17,z16,z15,z14,z13,z12');
 assert.equal(d.station,key==='cockpit'?'cockpit':'landscape');
 for(const k of ['active','pending','failed','fallbackTiles','loadingRings','blends','heightRequests','heightUpdates']){
  assert.equal(d.terrain[k],0,file+' '+k);
 }
 const url=new URL(d.url);
 assert.equal(url.searchParams.get('sceneryreview'),key==='cockpit'?'valley':key);
 if(m12){
  assert.equal(d.vegetation.understory,(m13||mode==='after')&&!url.searchParams.has('atmosphere'));
  assert.ok(+d.buildings>0&&+d.roads>0);
 }
 const pose=presets[key==='cockpit'?'valley':key];
 for(const name of ['heading','pitch','agl'])assert.equal(Number(url.searchParams.get(name)),pose[name]);
 if(m13){
  assert.equal(url.searchParams.get('scenery12'),'1');
  assert.equal(d.vegetation.detailedFlora,m14||mode==='after');
  if(mode==='after')assert.ok(d.ridge?.far>0&&d.ridge.local>0);
 }
 if(m14&&mode==='after'){
  assert.ok(d.hydro.resident>=9&&d.hydro.lakes>0&&d.elevation.nhm>0);
  assert.equal(d.hydro.failed,0);
  assert.equal(d.hydro.waiting,0);
 }
 if(m15){
  assert.equal(url.searchParams.get('scenery14'),'1');
  if(mode==='after'){
   assert.ok(d.hydro.shoreUpdates>0);
   assert.equal(d.hydro.shoreFailures,0);
   if(['mirror','shore'].includes(key))assert.ok(d.mirror?.passes>0&&d.mirror.terrain>0);
  }
 }
 if(m16){
  assert.equal(url.searchParams.get('scenery15'),'1');
  if(mode==='after')assert.ok(d.mirror?.river&&d.mirror.terrain>0);
 }
 for(const flag of m16?['scenery16']:m15?['scenery15']:m14?['scenery14']:m13?['scenery13']:m12?['scenery12']:['terrainRealism','forestRealism']){
  assert.equal(url.searchParams.get(flag)??'1',mode==='before'?'0':'1');
  url.searchParams.delete(flag);
 }
 url.searchParams.sort();
 const image=decodeRgbPng(readFileSync(file+'.png'));
 assert.equal(image.width,d.viewport.width);
 assert.equal(image.height,d.viewport.height);
 return [d.viewport,d.cpu,d.memory,d.browser,d.settings,url.href];
}
for(const key of keys)assert.deepEqual(inspect('before',key),inspect('after',key),key);
const description=Object.fromEntries(keys.map(key=>{
 const p=presets[key==='cockpit'?'valley':key];
 return [key,p.agl+' m AGL · '+String(p.heading).padStart(3,'0')+'° · Pitch '+p.pitch+'°'];
}));
const html=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bjorli · ${version} comparison</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#11191e;color:#f6f5eb;font:15px system-ui}
main{width:min(96vw,1440px,calc(160vh - 220px));min-width:min(96vw,640px);margin:18px auto}
header,nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
header{justify-content:space-between;margin-bottom:14px}
strong{font-size:21px}small{letter-spacing:.16em;color:#98cfc1}
button{border:none;border-radius:5px;background:#26333b;color:inherit;padding:9px 13px;text-transform:capitalize;cursor:pointer}
button[aria-pressed=true]{background:#b7ebce;color:#152420}
figure{margin:12px 0;position:relative;aspect-ratio:8/5;overflow:hidden;border-radius:7px;--split:50%}
img,input{position:absolute;inset:0;width:100%;height:100%;margin:0}
#left{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
figure:after{content:'';position:absolute;left:var(--split);height:100%;width:2px;background:white;pointer-events:none}
b{position:absolute;top:10px;background:#101a20cc;border-radius:4px;padding:5px 10px;font-size:12px}
input{opacity:0;cursor:ew-resize}figure:focus-within{outline:2px solid #b7ebce}
footer{color:#aebdc6;font-size:13px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
output{margin-right:auto;font-variant-numeric:tabular-nums}
nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr))}
nav button{padding:7px 4px}
figure:before{content:'◀   ▶';display:grid;place-items:center;position:absolute;top:50%;left:var(--split);z-index:2;transform:translate(-50%,-50%);background:#11191eab;border:1.5px solid white;border-radius:50%;height:40px;width:40px;font-size:10px;pointer-events:none}
@media(min-width:780px){main{width:min(96vw,1440px,calc(160vh - 316px))}nav{grid-template-columns:repeat(8,1fr)}}
</style>
<main><header><strong>Bjorli &nbsp; / &nbsp; Norwegian terrain</strong><small>ENLB &nbsp; · &nbsp; ${version}</small></header>
<nav>${keys.map(k=>'<button>'+k+'</button>').join('')}</nav>
<figure><img id="right" alt="${version}"><img id="left" alt="Reference">
<b style="left:10px">${reference}</b><b style="right:10px">${version}</b>
<input type="range" aria-label="Before and after divider"></figure>
<footer><output aria-live="polite"></output><button value="100">${reference}</button><button value="50">Compare</button><button value="0">${version}</button></footer></main>
<script>
const descriptions=${JSON.stringify(description)};
const buttons=document.querySelectorAll('nav button'),slider=document.querySelector('input');
for(const button of buttons)button.onclick=()=>{
 for(const other of buttons)other.setAttribute('aria-pressed',other===button);
 document.querySelector('output').textContent=descriptions[button.textContent];
 document.querySelector('#left').src='before-'+button.textContent+'.png';
 document.querySelector('#right').src='after-'+button.textContent+'.png';
};
slider.oninput=()=>{
 document.querySelector('figure').style.setProperty('--split',slider.value+'%');
 const labels=document.querySelectorAll('figure b');
 labels[0].hidden=slider.value<10;
 labels[1].hidden=slider.value>90;
 for(const b of document.querySelectorAll('footer button'))b.setAttribute('aria-pressed',b.value===slider.value);
};
for(const b of document.querySelectorAll('footer button'))b.onclick=()=>{slider.value=b.value;slider.oninput();};
slider.oninput();
buttons[${m14?0:keys.indexOf(m12?'village':'canopy')}].click();
</script></html>`;
writeFileSync(join(folder,'index.html'),html,{flag:'wx'});
console.log(keys.length,'matched pairs in',folder);
