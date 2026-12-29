import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera,FlightWorld} from '../../rendering/babylon/flight-world.js';
import {createFlightRenderer} from '../../rendering/babylon/renderer.js';
import {createWater} from '../../rendering/babylon/water.js';
import {normalizeWaterTuning} from './WaterTuning.ts';

const width=512, height=288;
const button=document.querySelector<HTMLButtonElement>('#run')!;
const result=document.querySelector<HTMLPreElement>('#result')!;

function changedPixels(a:Uint8Array,b:Uint8Array){
 let changed=0;
 for(let i=0;i<a.length;i+=4){
  if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])changed++;
 }
 return changed;
}

async function createDiagnostic(){
 const canvas=document.querySelector('canvas')!;
 const renderer=await createFlightRenderer({canvas,antialias:false});
 renderer.setSize(width,height,false);
 renderer.scene.fogDensity=.00002;
 renderer.scene.fogColor.set(.57,.74,.85);
 const root=new FlightWorld(0x193540,.00002);
 const camera=new PilotCamera(42,width/height,.1,4000);
 camera.position.set(0,18,40);
 camera.lookAt(0,0,0);
 const sun=new Vector3(.16,.48,-1).normalize();
 const water=createWater(root,renderer,{elevationM:0,waterSizeM:[1000,1000]});
 const weather={windFrom:230,windKts:22};
 function draw(time:number,waveSpeed:number){
  const tuning=normalizeWaterTuning({waveSpeed,coarse:1.7});
  water.update(camera.position,time,weather,sun,1,tuning);
  renderer.render(root,camera);
 }
 async function sample(time:number,speed:number){
  draw(time,speed);
  // Request the copy before the browser presents and releases this frame.
  const raw=await renderer.engine.readPixels(0,0,width,height);
  if(raw.byteLength!==width*height*4)throw new Error('Incomplete WebGPU colour readback');
  return new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength);
 }
 async function run(){
  // Synchronize the camera and wait for asynchronous WebGPU pipelines.
  draw(0,0);
  let timeout:number|undefined;
  try{
   await Promise.race([renderer.scene.whenReadyAsync(),new Promise<never>((_,reject)=>{
    timeout=window.setTimeout(()=>reject(new Error('The water pipeline did not become ready')),15000);
   })]);
  }finally{window.clearTimeout(timeout);}
  const start=await sample(0,0);
  const paused=await sample(3,0);
  const moving=await sample(3,1);
  const drift=changedPixels(start,paused);
  const motion=changedPixels(paused,moving);
  if(drift)throw new Error('Paused water changed in '+drift+' pixels');
  if(motion<width*height*.05)throw new Error('The animated surface did not change enough pixels');
  return {status:'PASS',engine:'Babylon.js WebGPU',pixels:width*height,pausedChanges:drift,animatedChanges:motion};
 }
 return {run,dispose(){water.dispose();renderer.dispose();}};
}

let diagnostic:Awaited<ReturnType<typeof createDiagnostic>>|undefined;
button.onclick=async()=>{
 button.disabled=true;
 result.textContent='Rendering test frames…';
 try{
  diagnostic??=await createDiagnostic();
  result.textContent=JSON.stringify(await diagnostic.run(),null,2);
 }catch(error){result.textContent='FAIL · '+String(error);}
 finally{button.disabled=false;}
};
window.addEventListener('pagehide',()=>{diagnostic?.dispose();diagnostic=undefined;});
