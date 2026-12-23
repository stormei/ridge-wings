// Read matched survey views only. These patches use displayed sRGB values.
// The reference colours from sky-colour.js come from a different camera.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const label=process.argv[2]??'candidate';
assert.match(label,/^[a-z0-9-]+$/);
assert.notEqual(label,'control');
const linear=byte=>byte<=10?byte/3294.6:((byte/255+.055)/1.055)**2.4;
const anchors={upper:[104,150,202],lower:[134,175,218]};
const distance=(rgb,anchor)=>Math.hypot(...rgb.map((v,i)=>v-anchor[i]));
function measure(view,mode){
 const base='tmp/m37/'+view+'/'+mode;
 const {row,stats,browser}=JSON.parse(readFileSync(base+'.json'));
 const {width,height,channels,out}=decodeRgbPng(readFileSync(base+'.png'));
 assert.deepEqual([width,height],[1440,900]);
 function patch(x,y,w,h){
  const rgb=[0,0,0];
  let Y=0;
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
   const index=channels*(j*width+i);
   for(let k=0;k<3;k++)rgb[k]+=out[index+k];
   Y+=.2126*linear(out[index])+.7152*linear(out[index+1])+.0722*linear(out[index+2]);
  }
  return {rgb:rgb.map(v=>Math.round(v/(w*h))),Y:Y/(w*h)};
 }
 // Clear sky left of the yaw string, then two faces of the near ridge.
 const upper=patch(480,8,160,28),lower=patch(480,115,160,28);
 const result={upper:upper.rgb,lower:lower.rgb};
 if(mode==='explorer'){
  const rock=patch(462,483,58,24),shade=patch(166,485,45,40);
  Object.assign(result,{rock:rock.rgb,shade:shade.rgb,ratio:rock.Y/shade.Y});
 }
 return {row,stats,browser,result};
}
for(const mode of ['explorer','flight']){
 const a=measure('control',mode),b=measure(label,mode);
 assert.deepEqual(a.row,b.row);
 assert.equal(a.browser,b.browser);
 for(const key of ['renderer','profile','resolution'])assert.equal(a.stats[key],b.stats[key]);
 console.log(mode,a.browser,a.stats.profile,a.stats.resolution);
 for(const v of [a,b])console.log(v.result,'median / p95',v.stats.median.toFixed(1),v.stats.p95.toFixed(1));
 // Track the direction of the change, without claiming an exact colour match.
 for(const [key,anchor] of Object.entries(anchors)){
  const before=distance(a.result[key],anchor),after=distance(b.result[key],anchor);
  console.log(key,'RGB distance to guide',before.toFixed(1),'to',after.toFixed(1));
  assert.ok(after<before,mode+' '+key+' sky moved away from the photo guide');
 }
 if(mode==='explorer')assert.ok(b.result.ratio>a.result.ratio,'Expected more separation between lit and shaded rock');
}

// Keep the comparison beside the local captures. No imagery enters the game.
writeFileSync('tmp/m37/'+label+'/compare.html',`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RidgeWings · Romsdalen daylight</title>
<style>
body{margin:2vh auto;padding:0 2vw;max-width:min(1440px,128vh);font:16px system-ui;background:#101c25;color:#edf5fa}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}
h1{font-size:1.15rem;font-weight:550}select{background:#223543;border:1px solid #6a8597;border-radius:6px;color:inherit;padding:.45em;font:inherit}
figure{position:relative;margin:1em 0;--split:50%;overflow:hidden}img{width:100%;display:block}
#old{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--split)) 0 0)}
figure::after{content:"";position:absolute;top:0;bottom:0;left:var(--split);width:1px;background:#96f4da}
input{flex:1;accent-color:#96f4da;cursor:ew-resize}
</style>
<header><h1>Romsdalen · 2,000 m MSL · 331°</h1><select aria-label="View">
<option value="explorer">Terrain Explorer</option><option value="flight">AS 33 Me cockpit</option></select></header>
<figure><img id="new" alt="M37 daylight"><img id="old" alt="M36 daylight"></figure>
<footer>M36<input type="range" aria-label="Comparison split" min="0" max="100" value="50">M37</footer>
<script>
const view=document.querySelector('select'),slider=document.querySelector('input');
function load(){
 document.querySelector('#old').src='../control/'+view.value+'.png';
 document.querySelector('#new').src=view.value+'.png';
}
view.onchange=load;
slider.oninput=()=>document.querySelector('figure').style.setProperty('--split',slider.value+'%');
load();
</script></html>`);
