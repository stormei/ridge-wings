// Inspect consecutive WebGPU draws in the game. Browser screenshots are
// intentionally outside the timing benchmark. Keep weather and sun fixed.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const profile=process.argv.includes('--takram')?'takram':process.argv.includes('--m61')?'convection':process.argv.includes('--soaring')?'soaring':'plumes';
// A full cloud can cover the entire --near strip. Also measure the
// lower boundary from the same site without relaxing the edge threshold.
const baseEdge=process.argv.includes('--base-edge');
const near=baseEdge||process.argv.includes('--near');
const projections=process.argv.includes('--projections');
const viewport={width:1440,height:900},clip={x:80,y:150,width:1280,height:390};
const cx=viewport.width/2-clip.x-.5,cy=viewport.height/2-clip.y-.5;
const focal=viewport.height/2/Math.tan(29*Math.PI/180); // Chase vertical FOV 58°
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/cloud-motion-');
console.log(dir);
const edits=[
 ['environment.render(wallDt);',`if(!window.freezeDraw){
   environment.render(wallDt);
   if(window.captureNext){window.freezeDraw=true;window.captureNext=false;}
 }`],
 ['if(cockpitView)viewTrack?.apply','viewTrack?.apply'],
 ['const viewTrack=isMe','window.chase=()=>setAircraftView("chase");window.testCloudView=setAircraftView;const viewTrack=isMe'],
 ['flightCloudTime+=wallDt;','flightCloudTime=31;'],
 ['if(exploring&&ready&&regionalTerrain)explorerAir','if(ready&&regionalTerrain)explorerAir']
];
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',hmr:false,watch:null},
 plugins:[{name:'cloud-motion',transform(source,id){
  if(!id.endsWith('/src/app/game.js'))return;
  for(const [from,to] of edits){
   assert.ok(source.includes(from),from);
   source=source.replace(from,to);
  }
  return source;
 }}]});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Error compiling/i.test(m.text()))errors.push(m.text().slice(0,300));});
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&cloudMode='+profile);
 await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length>=4,null,{timeout:150000});
 const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
 // The plume close-up points into clear sky in Vanilla. Aim toward the
 // visible bank for its close test. Wide views keep identical poses.
 const heading=near?(profile==='takram'?130:217):225,pitch=baseEdge?14:near?29:9,rad=Math.PI/180;
 const site=near?{x:-6768,z:101,agl:1325}:{x:-5604.71,z:-4074.31,agl:1200};
 const pose=reviewPose({...site,heading,pitch,view:'cockpit'},{frame,elevationMsl:()=>583});
 const q=Quaternion.FromArray(pose,10);
 Vector3.FromArray(pose,7).add(new Vector3(0,-18,-24).applyRotationQuaternionInPlace(q)).toArray(pose);
 Quaternion.RotationYawPitchRoll(Math.PI-heading*rad-.46,0,.33).toArray(pose,3);
 await page.evaluate(({pose,profile})=>{
  window.chase();
  const track=document.querySelector('#game').flightViewTrack,load=track.load;
  window.pinCloudView=row=>{track.load=()=>load([row]);track.load();};
  for(const [id,value] of Object.entries({'condition-date':'2026-06-21','time-of-day':14,'cloud-cover':48,'cloud-base':1550,'cloud-depth':2150,'high-cloud-cover':0})){
   const el=document.getElementById(id);el.value=String(value);el.dispatchEvent(new Event('input'));
  }
  if(document.querySelector('#cloud-comparison').value!==profile)throw Error('Wrong cloud profile');
  window.pinCloudView(pose);
 },{pose,profile});
 await page.waitForTimeout(7000);
 if(profile==='takram')assert.equal(await page.getAttribute('#game','data-cloud-profile'),'vanilla');
 await page.waitForFunction(()=>document.querySelector('#game').dataset.cloudPhase==='3');
 if(projections){
  // Lock the sight line while switching actual flight cameras. Keep
  // sensor changes separate from the constant-FOV edge measurement.
  const transitions=await page.evaluate(async pose=>{
   const rows=[],d=document.querySelector('#game').dataset;
   for(const view of ['cockpit','chase','cockpit','chase']){
    window.testCloudView(view);
    window.pinCloudView(pose);
    window.freezeDraw=false;window.captureNext=true;
    while(!window.freezeDraw)await new Promise(requestAnimationFrame);
    rows.push({view,fov:d.cockpitFov,history:d.cloudHistory,phase:d.cloudPhase,resolution:d.cloudResolution});
   }
   return rows;
  },pose);
  console.log(transitions);
  writeFileSync(dir+'/projections.json',JSON.stringify(transitions));
  assert.ok(transitions.every(row=>row.history==='reproject'),'overlapping views lost history');
 }
 const turn=[],translation=[],samples=[];
 const reversals={count:0,squares:0,aboveTwo:0};
 let previous,prior;
 for(let i=0;i<=48;i++){
  const a=pose.slice(),k=Math.min(i,32);
  const orientation=Quaternion.RotationYawPitchRoll(-(heading+.25*k)*rad,(pitch+.035*k)*rad,.002*k);
  orientation.toArray(a,10);
  a[7]+=i-k;a[9]+=i-k;
  await page.evaluate(a=>{window.pinCloudView(a);window.freezeDraw=false;window.captureNext=true;},a);
  await page.waitForFunction(()=>window.freezeDraw);
  const phase=await page.evaluate(()=>{
   const d=document.querySelector('#game').dataset;
   if(d.renderer!=='webgpu'||d.cloudHistory!=='reproject'||d.cockpitFov!=='chase')throw Error(JSON.stringify([d.renderer,d.cloudHistory,d.cockpitFov]));
   return Number(d.cloudPhase);
  });
  if(i)assert.equal(phase,(samples.at(-1).phase+1)%16);
  samples.push({phase,pose:a});
  const image=decodeRgbPng(await page.screenshot({path:dir+'/'+i+'.png',clip}));
  if(previous)measure(previous.image,image,previous.orientation.conjugate().multiply(orientation),i<=32?turn:translation);
  // Frame 32 is the final turn pose. Only use triplets with fixed
  // orientation and a constant translation step on both sides.
  if(i>=34)measureReversals(prior,previous.image,image,reversals);
  prior=previous?.image;
  previous={image,orientation};
 }
 assert.deepEqual(errors,[]);
 const result={profile,near,heading,pitch,browser:browser.version(),turn:stats(turn),translation:stats(translation),
  reversals:{count:reversals.count,rms:Math.sqrt(reversals.squares/reversals.count),aboveTwo:reversals.aboveTwo}};
 console.log(result);
 writeFileSync(dir+'/motion.json',JSON.stringify({...result,samples}));
}finally{await browser?.close();await server.close();}

// A steadily moving edge can change brightness rapidly without flickering.
// Measure how far the middle frame lies outside both neighbours across
// the entire crop interior. Real fine features can also produce reversals.
function measureReversals(first,middle,last,stats){
 const green=(f,x,y)=>f.out[(y*f.width+x)*f.channels+1];
 for(let y=15;y<375;y+=2)for(let x=70;x<1230;x+=2){
  const a=green(first,x,y),b=green(middle,x,y),c=green(last,x,y);
  const spike=Math.max(0,b-Math.max(a,c),Math.min(a,c)-b);
  stats.count++;
  stats.squares+=spike*spike;
  if(spike>2)stats.aboveTwo++;
 }
}

// Map each current ray back onto the previous sensor. Translation includes
// real parallax, so compare identical paths only. Never infer zero shimmer.
function measure(last,frame,rotation,edges){
 const ray=new Vector3();
 const green=(a,x,y)=>a.out[(y*a.width+x)*a.channels+1];
 for(let y=15;y<375;y+=2)for(let x=70;x<1230;x+=2){
  const gradient=Math.hypot(green(frame,x+2,y)-green(frame,x-2,y),green(frame,x,y+2)-green(frame,x,y-2));
  if(gradient<=8)continue;
  ray.set(x-cx,cy-y,-focal).applyRotationQuaternionInPlace(rotation);
  const u=cx-focal*ray.x/ray.z,v=cy+focal*ray.y/ray.z;
  const a=Math.floor(u),b=Math.floor(v),t=u-a,h=v-b;
  const row=j=>green(last,a,j)*(1-t)+green(last,a+1,j)*t;
  edges.push({gradient,error:Math.abs(green(frame,x,y)-(row(b)*(1-h)+row(b+1)*h))});
 }
}
function stats(edges){
 assert.ok(edges.length>10000,'Insufficient visible edges');
 const mean=fn=>edges.reduce((sum,e)=>sum+fn(e),0)/edges.length;
 edges.sort((a,b)=>a.error-b.error);
 return {count:edges.length,rms:Math.sqrt(mean(e=>e.error**2)),p95:edges[Math.floor(.95*edges.length)].error,gradient:mean(e=>e.gradient)};
}
