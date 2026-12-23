import assert from 'node:assert/strict';
import test from 'node:test';
import {createCloudWeatherKey} from '../src/rendering/babylon/sky.js';
import {createCoastMaskReader} from '../src/scenery/water/coast-mask-reader.js';

const initial={base:1500,depth:1450,cover:.42,midCover:.15,highCover:.2,highBase:6500,
 realism:.86,comparison:'soaring',visible:true,regional:true};

test('small solar and local forecast steps keep history across rounded boundaries',()=>{
 const key=createCloudWeatherKey(),sun={x:0,y:.1,z:Math.sqrt(.99)};
 const value=key(initial,sun);
 for(let i=1;i<100;i++){
  // The renderer reuses the sun vector. Store independent numeric samples.
  sun.x=i*.001;
  sun.z=Math.sqrt(.99-sun.x**2);
  assert.equal(key({...initial,base:1500+i*10,depth:1450-i*5,cover:.42+i*.003},sun),value);
 }
 sun.x+=.08;
 assert.notEqual(key(initial,sun),value);
});

test('cuts, clear skies and changed cloud modes invalidate history once',()=>{
 for(const change of [{cover:.6},{midCover:.5},{highCover:0},{base:3000},{depth:50},
  {highBase:5000},{comparison:'conditions'},{realism:.5},{regional:false},{visible:false},{}]){
  const key=createCloudWeatherKey(),sun={x:0,y:0,z:1},before=key(initial,sun);
  if(!Object.keys(change).length)sun.x=.1;
  const after=key({...initial,...change},sun);
  assert.notEqual(before,after);
  assert.equal(key({...initial,...change},sun),after);
 }
});

test('mask delivery is paced, ordered by completion and cancelled on teardown',async t=>{
 const frames=new Map(),requests=[];
 let worker,terminated=false,tick=0;
 class Decoder{
  constructor(){worker=this;}
  postMessage(job){requests.push(job);}
  terminate(){terminated=true;}
 }
 const mocks={Worker:Decoder,OffscreenCanvas:class{},createImageBitmap(){},
  requestAnimationFrame:fn=>{frames.set(++tick,fn);return tick;},
  cancelAnimationFrame:id=>frames.delete(id)};
 for(const [key,value] of Object.entries(mocks)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
 }
 const reader=createCoastMaskReader(()=>assert.fail('unexpected fallback'));
 const jobs=['a','b','c'].map(url=>reader.read(url));
 for(const index of [1,0])worker.onmessage({data:{id:requests[index].id,red:new Uint8Array([index])}});
 assert.equal(frames.size,1);
 const advance=frames.get(1);
 frames.delete(1);advance();
 assert.equal((await jobs[1]).red[0],1);
 assert.equal(frames.size,1);
 reader.dispose();
 assert.equal(await jobs[0],null);
 assert.equal(await jobs[2],null);
 assert.equal(await reader.read('d'),null);
 assert.equal(frames.size,0);
 assert.ok(terminated);
});
