// Scripted visual inspection. The runway route crosses the former 34 m
// grass switch twice. The water routes use the mapped surface level.
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {preview} from 'vite';
import {chromium} from 'playwright';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {BJORLI_RUNWAY as strip} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {sampleDtm10Grid} from '../src/scenery/bjorli/bjorli-dtm10.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';
import {path} from '../src/scenery/bjorli/m16-spine.js';
import {LESJASKOGSVATNET_WATER} from '../src/scenery/bjorli/bjorli-water-data.js';
import {createWaterBoundaryIndex} from '../src/scenery/water/water-boundary-index.js';
const [outDir,label,route='runway']=process.argv.slice(2);
const timingOnly=process.argv.includes('--timing-only');
const takram=process.argv.includes('--takram');
assert.ok(['alpine','canopy','runway','station','hotel','river','lake'].includes(route));
assert.ok(outDir&&label&&/^[\w-]+$/.test(label));
const dir='tmp/bjorli10/'+label;
await mkdir(dir,{recursive:true});
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
const errors=[],report={outDir,route,errors,seconds:20,timingOnly,takram};
const flat={elevationMsl:()=>583,frame:{toSceneY:h=>h-583}};
const a=strip.headingDeg*Math.PI/180;
// Keep the camera clear of the highest nearby roofs, with a smooth
// lateral look into the forecourt. Filter the local DTM to avoid bobbing.
async function terrainPass(){
 const {out,width,height,channels}=decodeRgbPng(await readFile('public/terrain/bjorli-dtm10.png'));
 const data=new Uint8Array(width*height*4);
 for(let i=0;i<width*height;i++){
  data[4*i]=out[channels*i];data[4*i+1]=out[channels*i+1];
 }
 const hotel=route==='hotel';
 const [cx,cz,yaw]=hotel?[-1554,-1873,151]:[-2301,-2594,134];
 const rad=yaw*Math.PI/180;
 const canopy=route==='canopy';
 const at=route==='alpine'?d=>[-955+d,4900-.4*d]:canopy?d=>[-1150+d,164-.34*d]:d=>[cx+d*Math.sin(rad),cz-d*Math.cos(rad)];
 const altitude=d=>{
  let sum=0;
  for(let j=-40;j<=40;j+=5)sum+=sampleDtm10Grid(data,width,height,...at(d+j));
  return sum/17;
 };
 return Array.from({length:601},(_,i)=>{
  const t=i/600,d=canopy?580*t-316:470*t-305,[x,z]=at(d);
  const near=Math.exp(-((d+30)**2)/18000);
  if(route==='alpine') return reviewPose({x,z,agl:18+8*Math.cos(2*Math.PI*t),heading:66+15*Math.sin(Math.PI*t),pitch:-28-4*Math.cos(2*Math.PI*t)},
   {frame:flat.frame,elevationMsl:()=>altitude(d)});
  if(canopy)return reviewPose({x,z,agl:40+10*Math.cos(2*Math.PI*t),
   heading:70+12*Math.cos(2*Math.PI*(t-.12)),pitch:-19-5*near},
   {frame:flat.frame,elevationMsl:()=>altitude(d)});
  return reviewPose({x,z,agl:38-15*near,heading:yaw-15-80*Math.exp(-((d-16)**2)/10700),pitch:-18-8*near},
   {frame:flat.frame,elevationMsl:()=>altitude(d)});
 });
}
// This reach is monotone in x. Smooth the survey vertices over a short
// interval and aim ahead through the bends, upstream towards the runway.
function riverPass(){
 const reach=path.filter(([x])=>x>=-500&&x<=220).reverse();
 function south(x){
  const i=reach.findIndex(([east])=>east>=x);
  const [a,b]=reach[i-1],[c,d]=reach[i];
  return b+(d-b)*(x-a)/(c-a);
 }
 function centre(x){
  let sum=0;
  for(let i=-20;i<=20;i+=2)sum+=south(x+i);
  return sum/21;
 }
 return Array.from({length:601},(_,i)=>{
  const t=i/600,x=-322+404*t,z=centre(x);
  const channel=channelAt(x,z);
  assert.ok(channel?.bank>0);
  const rise=(2*t-1)**2;
  const heading=90+Math.atan2(centre(x+42)-z,42)*180/Math.PI;
  return reviewPose({x,z,agl:5+26*rise,heading,pitch:-10-16*rise},
   {frame:flat.frame,elevationMsl:()=>channel.level});
 });
}
// Skim the northern cove eastbound, looking over the left wing.
function lakePass(){
 const wet=createWaterBoundaryIndex(LESJASKOGSVATNET_WATER);
 return Array.from({length:601},(_,i)=>{
  const t=i/600,x=6620+360*t,z=791+15*Math.cos(t*Math.PI);
  assert.ok(wet(x,z));
  const rise=(2*t-1)**2;
  return reviewPose({x,z,agl:6+15*rise,heading:58-32*Math.sin(t*Math.PI),pitch:-9-8*rise},
   {frame:flat.frame,elevationMsl:()=>611});
 });
}
const poses=route==='river'?riverPass():route==='lake'?lakePass():route!=='runway'?await terrainPass():Array.from({length:601},(_,i)=>{
 const t=i/600,z=-366+660*t,x=11+6*Math.sin(2*Math.PI*t);
 const high=Math.max(0,(Math.abs(2*t-1)-.31)/.69);
 const agl=5+36*high*high*(3-2*high);
 return reviewPose({x:strip.centerX+z*Math.sin(a)-x*Math.cos(a),
  z:strip.centerZ-z*Math.cos(a)-x*Math.sin(a),
  agl,heading:strip.headingDeg+10*Math.sin(Math.PI*2*t),pitch:-14-.36*agl},flat);
});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='error'||/GPUValidationError|invalid shader module|device lost|Using procedural (station|bjorliheimen)|Yard coverage unavailable/i.test(m.text()))errors.push(m.text().slice(0,300));
 });
 const preset=route==='runway'?'verge':route==='lake'?'shore':route;
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview='+preset+'&wind=12&foundation=1'+(takram?'&cloudMode=takram':''));
 const panel=page.locator('#scenery-review');
 await panel.waitFor({state:'attached',timeout:120000});
 if(await panel.isVisible())await page.keyboard.press('h');
 if(takram)await page.evaluate(()=>{
  for(const [id,value] of [['cloud-quality','cinematic'],['cloud-cover',38]]){
   const el=document.getElementById(id);
   el.value=value;
   for(const key of ['input','change'])el.dispatchEvent(new Event(key,{bubbles:true}));
  }
 });
 await page.evaluate(row=>document.querySelector('#game').flightViewTrack.load([row]),poses[0]);
 await page.waitForFunction(()=>{
  const g=document.querySelector('#game'),a=g.readTerrainActivity(),v=JSON.parse(g.dataset.vegetationStats||'null');
  return v&&!v.pending&&g.dataset.terrainLods&&!a.active&&!a.pending&&!a.loadingRings&&!a.blends;
 },null,{timeout:120000});
 await page.waitForTimeout(5000);
 const result=await page.evaluate(async ({poses,timingOnly})=>{
  const canvas=document.querySelector('#game'),frames=[],chunks=[];
  // No canvas capture or encoder in a pacing run.
  let stream,recorder,done;
  if(!timingOnly){
   stream=canvas.captureStream(30);
   recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:14000000});
   recorder.ondataavailable=e=>chunks.push(e.data);
   done=new Promise(resolve=>recorder.onstop=resolve);
  }
  const tick=()=>new Promise(requestAnimationFrame);
  const start=await tick();
  recorder?.start();
  const gaps=[];
  let t=0,last=start;
  while(t<1){
   const now=await tick();
   gaps.push(now-last);last=now;
   t=Math.min(1,(now-start)/20000);
   const k=600*t,i=Math.min(599,Math.floor(k));
   const row=poses[i].map((v,j)=>v+(poses[i+1][j]-v)*(k-i));
   for(const j of [3,10]){
    const norm=Math.hypot(...row.slice(j,j+4));
    for(let n=j;n<j+4;n++)row[n]/=norm;
   }
   canvas.flightViewTrack.load([row]);
   if(t*20>=frames.length)frames.push([t,...row.slice(7,10),canvas.dataset.meResolution]);
  }
  if(timingOnly){
   const sorted=gaps.slice().sort((a,b)=>a-b);
   return {renderer:canvas.dataset.renderer,frames,ktx:canvas.dataset.ktx2Maps,format:canvas.dataset.ktx2Format,
    fps:1000*gaps.length/(last-start),p99:sorted[Math.ceil(.99*gaps.length)-1],max:sorted.at(-1),
    over25:gaps.filter(v=>v>25).length,gaps};
  }
  recorder.stop();await done;stream.getTracks().forEach(t=>t.stop());
  window.passBuffer=new Uint8Array(await new Blob(chunks).arrayBuffer());
  return {bytes:window.passBuffer.length,renderer:canvas.dataset.renderer,frames};
 },{poses,timingOnly});
 Object.assign(report,result);
 assert.equal(report.renderer,'webgpu');
 if(timingOnly)console.log(route,result.fps,result.p99,result.max);
 else{
  const video=Buffer.alloc(result.bytes);
  for(let k=0;k<video.length;k+=524288){
   const b64=await page.evaluate(k=>{
    let str='';
    for(let j=k;j<k+524288;j+=16384)str+=String.fromCharCode(...window.passBuffer.subarray(j,j+16384));
    return btoa(str);
   },k);
   Buffer.from(b64,'base64').copy(video,k);
  }
  await writeFile(dir+'/pass.webm',video);
 }
 if(!timingOnly && route==='alpine'){
  for(const i of [0,195,300,450,585]){
   await page.evaluate(row=>document.querySelector('#game').flightViewTrack.load([row]),poses[i]);
   await page.waitForTimeout(900);
   await page.screenshot({path:dir+'/'+i+'.png'});
  }
 }
 assert.deepEqual(errors,[]);
}finally{
 await writeFile(dir+'/lowpass.json',JSON.stringify(report,null,2));
 await browser?.close();
 await server.close();
}
