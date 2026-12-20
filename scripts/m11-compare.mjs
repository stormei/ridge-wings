// Build a local, offline wipe comparison from paired m11-views captures.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {presets} from '../src/ui/scenery-review/presets.js';

const folder=process.argv[2];
assert.ok(folder,'Pass the paired capture directory');
const keys=[...Object.keys(presets),'cockpit'];
function inspect(mode,key){
 const file=join(folder,mode+'-'+key);
 const d=JSON.parse(readFileSync(file+'.json','utf8'));
 assert.equal(d.key,key);
 assert.equal(d.mode,mode);
 assert.equal(d.renderer,'webgpu');
 assert.deepEqual(d.errors,[]);
 assert.equal(d.vegetation.pending,false);
 assert.equal(d.vegetation.forestRealism,mode==='after');
 assert.equal(d.lods,'z18,z17,z16,z15,z14,z13,z12');
 assert.equal(d.station,key==='cockpit'?'cockpit':'landscape');
 for(const k of ['active','pending','failed','fallbackTiles','loadingRings','blends','heightRequests','heightUpdates']){
  assert.equal(d.terrain[k],0,file+' '+k);
 }
 const url=new URL(d.url);
 assert.equal(url.searchParams.get('sceneryreview'),key==='cockpit'?'valley':key);
 for(const flag of ['terrainRealism','forestRealism']){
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
const html=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bjorli · M11 comparison</title>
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
footer{color:#aebdc6;font-size:13px}
</style>
<main><header><strong>Bjorli &nbsp; / &nbsp; Norwegian terrain</strong><small>ENLB &nbsp; · &nbsp; M11</small></header>
<nav>${keys.map(k=>'<button>'+k+'</button>').join('')}</nav>
<figure><img id="right" alt="M11"><img id="left" alt="Reference">
<b style="left:10px">Before</b><b style="right:10px">M11</b>
<input type="range" aria-label="Before and after divider"></figure>
<footer>Drag across the image or use the arrow keys to compare. &nbsp; · &nbsp; Matched WebGPU views, both scenery treatments switched together.</footer></main>
<script>
const buttons=document.querySelectorAll('button'),slider=document.querySelector('input');
for(const button of buttons)button.onclick=()=>{
 for(const other of buttons)other.setAttribute('aria-pressed',other===button);
 document.querySelector('#left').src='before-'+button.textContent+'.png';
 document.querySelector('#right').src='after-'+button.textContent+'.png';
};
slider.oninput=()=>document.querySelector('figure').style.setProperty('--split',slider.value+'%');
buttons[${keys.indexOf('canopy')}].click();
</script></html>`;
writeFileSync(join(folder,'index.html'),html,{flag:'wx'});
console.log(keys.length,'matched pairs in',folder);
