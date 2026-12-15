import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';

// Run the unmodified reference and candidate Vite servers on different ports.
// Inspection mode freezes the FDM and accepts precise camera angles in degrees.
const dir='tmp/parity',size={width:1056,height:660};
const tag=process.argv[2]??'gpu';
const reference=tag==='gl';
const port=Number(process.argv[3]??(reference?4186:4185));
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:size,deviceScaleFactor:1});
await mkdir(dir,{recursive:true});
const file=(name,version=tag)=>dir+'/'+version+'-'+name+'.png';
// Scenery loading can take tens of seconds. During inspection both games
// still advance wind before launch. Supply matching timestamps to their
// Vite game loops, leaving browser timers, asset loading and other RAF users
// alone. Advance two seconds per camera and resolve a full Bayer cycle.
const timed=!process.argv.includes('--live');
// A normal screenshot can fall on any of the four cockpit offsets.
// Hold the last rendered frame while Chrome reads it, then step by one
// render at a time without advancing weather or the flight clock.
const cycle=timed&&process.argv.includes('--cycle');
if(timed)await page.addInitScript(cycle=>{
 const raf=window.requestAnimationFrame.bind(window);
 let tick=0,target=0,settle=0;
 window.advanceView=()=>{target+=120;settle=16;};
 window.stepPhase=()=>{settle=1;};
 window.viewReady=()=>tick===target&&settle===0;
 window.requestAnimationFrame=fn=>fn.name!=='animate'?raf(fn):raf(()=>{
  if(cycle&&target>0&&window.viewReady()){
   window.requestAnimationFrame(fn);
   return;
  }
  if(tick<target)tick++;
  else if(settle>0)settle--;
  fn(tick*1000/60);
 });
},cycle);
const errors=[];
page.on('pageerror',e=>{if(errors.length<5)errors.push(e.message);});
page.on('console',m=>{
 const message=m.text();
 if(errors.length<5&&(/WebGPU uncaptured error|SHADER ERROR/.test(message)||
    (m.type()==='error'&&!/Failed to load resource|BJS .*?(Attributes|Uniforms|Defines|Vertex code|Fragment code):/.test(message)))){
  errors.push(message.slice(0,600));
 }
});
async function capture(name){
 if(timed){
  await page.evaluate(()=>window.advanceView());
  await page.waitForFunction(()=>window.viewReady());
 }else await page.waitForTimeout(1800);
 if(cycle){
  for(let i=0;i<4;i++){
   if(i){
    await page.evaluate(()=>window.stepPhase());
    await page.waitForFunction(()=>window.viewReady());
   }
   await page.screenshot({path:file(name,tag+i)});
  }
  // Let the game process the station switch before the next view.
  if(name==='exterior')await page.evaluate(()=>window.advanceView());
 }else await page.screenshot({path:file(name)});
 console.log(name,await page.evaluate(()=>{
  const d=document.querySelector('#game').dataset;
  return [d.renderScale,d.cloudQuality,d.cockpitView,JSON.parse(d.as33Me||'{}').station,d.cloudHistory,d.cloudResolution,JSON.parse(d.vegetationStats||'{}').lod];
 }));
}
try{
 await page.goto('http://127.0.0.1:'+port+'/?location=bjorli&aircraft=as33me&cockpitinspect=1&reflectioncompare=1',{waitUntil:'domcontentloaded'});
 await page.locator('#start-free').click({timeout:120000});
 await page.waitForFunction(()=>document.querySelector('#game').dataset.as33Me);
 await page.locator('#lift-guide-setting').selectOption('off',{force:true});
 // Adaptive density is intentionally frame-rate dependent. Hold the
 // same stand density on both GPUs, including during shader warm-up.
 if(timed){
  await page.locator('#trees-setting').selectOption('high',{force:true});
  await page.waitForFunction(()=>Number(document.querySelector('#game').dataset.vegetationTreeTriangles)>0);
 }
 await page.locator('#cloud-quality').selectOption('cinematic',{force:true});
 await capture('exterior');
 if(await page.evaluate(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).station!=='cockpit'))await page.keyboard.press('c');
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).station==='cockpit');
 for(const [name,yaw,pitch,fov] of [['cockpit',0,-10,78],['panel',0,-20,36],['sky',0,22,78],['sill',-53,-32,58]]){
  await page.evaluate(v=>postMessage({type:'discus-reflection-camera',...v},location.origin),{yaw,pitch,fov});
  await capture(name);
 }
 if(errors.length)throw Error(errors.join('\n'));
}catch(e){
 console.error(errors,await page.locator('body').innerText().then(t=>t.slice(0,280)));
 await page.screenshot({path:file('error')});
 throw e;
}finally{await browser.close();}
