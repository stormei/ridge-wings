// Isolated Chromium integration check. Run the actual Babylon target twice
// against one stationary level, with a frame boundary between the strips.
import assert from 'node:assert/strict';
import {build} from 'vite';
import {chromium} from 'playwright';
const entry='probe-check.js';
const source=`
import {WebGPUEngine} from '@babylonjs/core/Engines/webgpuEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {createMeEnvironment} from './src/rendering/babylon/as33-pmrem.js';
window.check=async()=>{
 const engine=new WebGPUEngine(document.querySelector('canvas'));
 try{
  await engine.initAsync();
  const scene=new Scene(engine);
  scene.activeCamera=new FreeCamera('probe camera',new Vector3(0,0,-5),scene);
  const w=1536,h=1024,pixels=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const j=(y*w+x)*4;
   pixels[j]=x>>3;pixels[j+1]=y>>2;pixels[j+2]=(x^y)&255;pixels[j+3]=255;
  }
  const texture=new RawTexture(pixels,w,h,Constants.TEXTUREFORMAT_RGBA,scene,false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  async function evaluate(split){
   const env=createMeEnvironment(scene,null,split),target=env.targets[1],plane=target.renderList[0];
   try{
    plane.material.setTexture('sourceLevel',texture);
    await plane.material.forceCompilationAsync(plane);
    const done=[];
    for(let i=0;i<(split?2:1);i++){
     engine.beginFrame();
     env.split?.begin();
     scene.incrementRenderId();
     target.render();
     engine.endFrame();
     if(split)done.push(env.split.finish());
    }
    const data=await target.readPixels(0,0,null,true,true);
    return {data:new Uint16Array(data.buffer,data.byteOffset,data.byteLength/2),done};
   }finally{env.dispose();}
  }
  const a=await evaluate(false),b=await evaluate(true);
  const result={words:a.data.length,trialWords:b.data.length,done:b.done,different:0,uniqueRed:0};
  const distinct=new Set();
  for(let i=0;i<a.data.length;i++){
   if(a.data[i]!==b.data[i])result.different++;
   if(i%4===0)distinct.add(a.data[i]);
  }
  result.uniqueRed=distinct.size;
  return result;
 }finally{engine.dispose();}
};`;
const bundle=await build({configFile:false,logLevel:'error',publicDir:false,
 plugins:[{name:'probe-test',enforce:'pre',resolveId(id){if(id===entry||id===process.cwd()+'/'+entry)return process.cwd()+'/'+entry;},
  load(id){if(id===process.cwd()+'/'+entry)return source;}}],
 build:{write:false,lib:{entry,formats:['iife'],name:'ProbeTest'}}});
const script=[bundle].flatMap(x=>x).flatMap(x=>x.output).find(o=>o.isEntry).code;
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'||/GPUValidationError|invalid shader module/i.test(m.text()))errors.push(m.text());});
 await page.route('http://127.0.0.1/**',route=>route.fulfill({contentType:'text/html',body:'<canvas width="384" height="256"></canvas>'}));
 await page.goto('http://127.0.0.1/probe');
 await page.addScriptTag({content:script});
 const result=await page.evaluate(()=>window.check());
 console.log(result);
 assert.deepEqual(errors,[]);
 assert.deepEqual(result.done,[false,true]);
 assert.equal(result.words,384*256*4);
 assert.equal(result.trialWords,result.words);
 assert.ok(result.uniqueRed>32);
 assert.equal(result.different,0);
}finally{await browser.close();}
