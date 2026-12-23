// Keep full-resolution local references immutable. Check spatial colour and
// fine detail independently so a blurred scene cannot pass on colour alone.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const manifest='benchmarks/m27-visual.json',label=process.argv[2]??'candidate';
assert.match(label,/^[a-z0-9-]+$/);
const names=['airfield','fjord','village','inland','sjoa','cockpit'];
function signatureFromReference(name){
 return createHash('sha256').update(readFileSync('tmp/m27/visual/reference/'+name+'.png')).digest('hex');
}
function signature(name){
 const path='tmp/m27/visual/'+label+'/'+name;
 const {view,renderer,browser,lods,stream,alpine,grid}=JSON.parse(readFileSync(path+'.json'));
 assert.equal(renderer,'webgpu');
 assert.equal(stream.failed+alpine.failed+grid.fallbackJobs,0);
 const png=readFileSync(path+'.png');
 const {width,height,channels,out}=decodeRgbPng(png);
 assert.equal(width,1280);assert.equal(height,800);
 const cells=new Float64Array(16*10*3);
 let contrast=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const k=(y*width+x)*channels,cell=(Math.floor(y/80)*16+Math.floor(x/80))*3;
  for(let c=0;c<3;c++){
   const v=out[k+c];
   cells[cell+c]+=v;
   if(x)contrast+=Math.abs(v-out[k+c-channels]);
   if(y)contrast+=Math.abs(v-out[k+c-width*channels]);
  }
 }
 return {view,renderer,browser,lods,sha256:createHash('sha256').update(png).digest('hex'),
  detail:contrast/(6*width*height),rgb:Buffer.from(cells.map(n=>Math.round(n/6400))).toString('base64')};
}
const current=Object.fromEntries(names.map(name=>[name,signature(name)]));
if(label==='reference'){
 writeFileSync(manifest,JSON.stringify(current,null,2)+'\n',{flag:'wx'});
}else{
 const baseline=JSON.parse(readFileSync(manifest));
 for(const name of names){
  const a=baseline[name],b=current[name];
  if(existsSync('tmp/m27/visual/reference/'+name+'.png')){
   assert.equal(signatureFromReference(name),a.sha256,'Reference changed for '+name);
  }
  assert.deepEqual(b.view,a.view);
  assert.equal(b.lods,a.lods);
  const ref=Buffer.from(a.rgb,'base64'),now=Buffer.from(b.rgb,'base64');
  const changes=Array.from(now,(value,i)=>Math.abs(value-ref[i])).sort((x,y)=>x-y);
  const mean=changes.reduce((s,v)=>s+v,0)/changes.length,p95=changes[Math.floor(changes.length*.95)];
  const detail=b.detail/a.detail;
  console.log(name,{mean,p95,detail});
  if(mean>5||p95>15||detail<.88||detail>1.12)process.exitCode=1;
 }
}

// The image pairs stay in local ignored storage along with this viewer.
if(label!=='reference'&&names.every(name=>existsSync('tmp/m27/visual/reference/'+name+'.png'))){
 writeFileSync('tmp/m27/visual/'+label+'/compare.html',`<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Flightline · M27 scenery comparison</title>
<style>
body{margin:2rem auto;background:#101f29;color:#eef7fa;max-width:1280px;font:16px system-ui;padding:0 1rem}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}
h1{font-size:1.3rem}select{font:inherit;color:inherit;background:#203945;border:1px solid #65818e;border-radius:7px;padding:.5rem}
section{position:relative;margin:1em 0;--split:50%}
img{width:100%;display:block}#left{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--split)) 0 0)}
section:after{content:"";position:absolute;inset:0 auto 0 var(--split);width:2px;background:#8ff5df}
input{flex:1;accent-color:#8ff5df}
</style>
<header><h1>Flightline · M27 scenery comparison</h1>
<select aria-label="Viewpoint"><option value="sjoa">Sjoa · 605 m</option><option value="inland">Sjoa · 196 m</option>
<option value="fjord">Vinjefjorden</option><option value="airfield">Bjorli</option>
<option value="village">Lesja</option><option value="cockpit">AS 33 Me cockpit</option></select></header>
<section><img id="right" alt="Optimized"><img id="left" alt="Frozen baseline"></section>
<footer>Baseline<input type="range" min="0" max="100" value="50" aria-label="Comparison split">Optimized</footer>
<script>
const menu=document.querySelector('select'),slider=document.querySelector('input');
function view(){
 document.querySelector('#left').src='../reference/'+menu.value+'.png';
 document.querySelector('#right').src=menu.value+'.png';
}
slider.oninput=()=>document.querySelector('section').style.setProperty('--split',slider.value+'%');
menu.onchange=view;
view();
</script></html>`);
}
