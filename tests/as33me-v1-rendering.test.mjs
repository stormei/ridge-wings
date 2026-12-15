import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createMeRetina} from '../aircraft/as33-me/master-retina.js';
import {createSunGlare} from '../src/rendering/clouds/sun-glare.js';
import {cockpitTemporal} from '../aircraft/as33-me/master-temporal.js';
import {createMeBatches} from '../aircraft/as33-me/master-batches.js';
import {makeMasterCanopy} from '../aircraft/as33-me/master-glass.js';
import {useMeComposite} from '../aircraft/as33-me/master-composite.js';
import {bindForegroundAuthoredTransmission} from '../src/aircraft/powered/authored-transmission.js';

test('Me batches retain exact vertex data and both shadow flags, then restore picking meshes',()=>{
 const root=new T.Group(),mat=new T.MeshStandardMaterial();
 const parts=[.07,.08,.09].map(r=>{
  const geo=new T.BoxGeometry(r,.2,.3);
  geo.setAttribute('meDaylight',new T.Uint16BufferAttribute(new Uint16Array(geo.attributes.position.count*2).fill(23456),2,true));
  const obj=new T.Mesh(geo,mat);
  obj.receiveShadow=obj.castShadow=true;
  obj.layers.set(1);
  obj.position.set(.15,.31,-1.2);
  root.add(obj);
  return obj;
 });
 root.rotation.z=.32;root.updateMatrixWorld(true);
 const batches=createMeBatches(root);
 const active=()=>root.children.filter(o=>o.visible);
 let proxy;
 batches.draw(()=>{
  assert.equal(active().length,1);
  [proxy]=active();
  assert(proxy.matrixWorld.equals(parts[0].matrixWorld));
  assert.equal(proxy.layers.mask,2);
  assert(proxy.castShadow&&proxy.receiveShadow);
  assert.equal(proxy.material,mat);
  assert.equal(proxy.geometry.index.count,parts.reduce((s,o)=>s+o.geometry.index.count,0));
  assert(proxy.geometry.attributes.meDaylight.normalized);
  for(const k of ['position','normal','uv','meDaylight']){
   assert.deepEqual(Array.from(proxy.geometry.attributes[k].array),parts.flatMap(o=>Array.from(o.geometry.attributes[k].array)));
  }
 });
 assert.deepEqual(active(),parts);assert.equal(proxy.parent,null);
 parts[1].rotation.x=.13;
 batches.draw(()=>assert.deepEqual(active(),parts));
 parts[1].rotation.x=0;parts[2].visible=false;
 batches.draw(()=>assert.deepEqual(active(),parts.slice(0,2)));
 assert(!parts[2].visible);parts[2].visible=true;
 parts[0].castShadow=false;
 batches.draw(()=>assert.deepEqual(active(),parts));
 parts[0].castShadow=true;
 assert.throws(()=>batches.draw(()=>{throw new Error('interrupted');}),/interrupted/);
 assert.deepEqual(root.children,parts);assert.deepEqual(active(),parts);
 parts[1].geometry.attributes.position.needsUpdate=true;
 batches.draw(()=>assert.deepEqual(active(),parts));
 let released=false;
 proxy.geometry.addEventListener('dispose',()=>released=true);
 batches.dispose();assert(released);
});

test('only the Me flight glass skips the automatic capture and retains the authored optical path',()=>{
 const other=new T.MeshPhysicalMaterial({transmission:1});
 assert.equal(useMeComposite(other),null);
 const material=makeMasterCanopy(new T.MeshStandardMaterial(),new T.Texture());
 const object={material,userData:{as33Glass:true}};
 const color=new T.Texture(),depth=new T.DepthTexture(),size=new T.Vector2(1536,960);
 const unbind=bindForegroundAuthoredTransmission(object,color,size,depth);
 const original=material.onBeforeCompile,key=material.customProgramCacheKey();
 const restore=useMeComposite(material);
 assert.equal(material.transmission,0);
 assert.equal(material.defines.USE_TRANSMISSION,'');
 const shader={...T.ShaderLib.physical,uniforms:T.UniformsUtils.clone(T.ShaderLib.physical.uniforms)};
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.transmission.value,1);
 assert.equal(shader.uniforms.thickness.value,.003);
 assert.equal(shader.uniforms.authoredTransmissionMap.value,color);
 assert.equal(shader.uniforms.authoredOpaqueDepth.value,depth);
 assert.equal(shader.uniforms.authoredTransmissionSize.value,size);
 assert.match(shader.fragmentShader,/authoredOpaqueDepth/);
 assert.match(shader.fragmentShader,/getIBLVolumeRefraction/);
 restore();
 assert.equal(material.onBeforeCompile,original);
 assert.equal(material.transmission,1);
 assert.equal(material.customProgramCacheKey(),key);
 assert.equal(material.defines.USE_TRANSMISSION,undefined);
 unbind();
});

test('Me PCF draw shares opaque depth across paints and leaves animated and custom casters independent',()=>{
 const scene=new T.Scene(),root=new T.Group(),camera=new T.PerspectiveCamera();
 scene.add(root);
 const parts=Array.from({length:5},(_,i)=>{
  const part=new T.Mesh(new T.BoxGeometry(1+i,2,3),new T.MeshStandardMaterial({color:i}));
  part.castShadow=true;part.layers.set(1);root.add(part);return part;
 });
 parts[2].customDepthMaterial=new T.MeshDepthMaterial();
 parts[3].material.alphaTest=.5;
 parts[4].material.shadowSide=T.DoubleSide;
 scene.updateMatrixWorld();camera.layers.set(1);
 const batches=createMeBatches(root);
 let expected=4,seen=0,disposeCount=0,fail=false,prior;
 function depth(lights,world,eye){
  assert.equal(eye,camera);assert.equal(world,prior);
  const casters=root.children.filter(p=>p.visible&&p.castShadow);
  assert.equal(casters.length,expected);seen++;
  if(expected===4){
   assert.deepEqual(casters.slice(0,3),parts.slice(2));
   const proxy=casters.at(-1);
   assert.equal(proxy.geometry.index.count,72);
   assert.deepEqual(Object.keys(proxy.geometry.attributes),['position']);
   assert.ok(proxy.matrixWorld.equals(parts[0].matrixWorld));
   assert.equal(proxy.layers.mask,2);
   if(seen===1)proxy.geometry.addEventListener('dispose',()=>disposeCount++);
  }
  if(fail)throw Error('aborted shadow');
 }
 const renderer={shadowMap:{enabled:true,autoUpdate:true,type:T.PCFShadowMap,render:depth},
  render(world,view){
   assert.notEqual(world,scene);
   assert.equal(root.parent,scene);
   if(prior)assert.equal(world,prior);
   prior=world;
   assert.equal(world.children.at(-1),root);
   this.shadowMap.render([new T.DirectionalLight()],world,view);
   assert.deepEqual(root.children,parts);
   assert(parts.every(p=>p.castShadow));
  }};
 const run=()=>batches.render(renderer,scene,camera);
 run();assert.equal(seen,1);
 expected=5;parts[1].rotation.x=.2;scene.updateMatrixWorld();run();
 parts[1].rotation.x=0;scene.updateMatrixWorld();
 parts[1].material.alphaTest=.2;run();parts[1].material.alphaTest=0;
 expected=4;fail=true;assert.throws(run,/aborted shadow/);fail=false;
 assert.equal(renderer.shadowMap.render,depth);
 assert.deepEqual(root.children,parts);
 assert(parts.every(p=>p.castShadow));
 assert.equal(prior.children.length,0);
 expected=5;parts[0].geometry.attributes.position.needsUpdate=true;run();
 batches.dispose();assert.equal(disposeCount,1);
});

test('Me mirror, acrylic and main draw share the cabin light layout without reparenting',()=>{
 const world=new T.Scene(),root=new T.Group(),background=new T.Mesh(),camera=new T.PerspectiveCamera();
 world.add(root);world.fog=new T.Fog(0xffffff,1,10);world.environment=new T.Texture();
 const batches=createMeBatches(root),states=[];
 const renderer={shadowMap:{enabled:false},render(scene){
  states.push([scene,scene.matrixWorldAutoUpdate,scene.children.slice()]);
  assert.equal(scene.environment,world.environment);assert.equal(scene.fog,world.fog);
  assert.equal(root.parent,world);
 }};
 batches.render(renderer,world,camera,{mirror:true});
 batches.render(renderer,world,camera,{background});
 batches.render(renderer,world,camera,{glass:true});
 assert(states.every(s=>s[0]===states[0][0]&&s[0]!==world));
 assert.deepEqual(states.map(s=>s[1]),[true,false,false]);
 assert.deepEqual(states.map(s=>s[2]),[[root],[background,root],[root]]);
 assert.deepEqual(world.children,[root]);assert.deepEqual(states[0][0].children,[]);
 batches.dispose();
});

test('Me history cancels sample jitter without masking real head movement or zoom',()=>{
 const history=cockpitTemporal(),root=new T.Group(),camera=new T.PerspectiveCamera(48,1.6,.035,80000);
 const point=new T.Vector3(.08,.01,-.68),quad={material:null};
 let prior=null;
 // Look up a point across the whole four-sample cycle. The aircraft banks
 // and translates while the pilot holds a fixed view, then leans and zooms.
 function frame(width,lean,fov){
  root.updateMatrixWorld(true);
  camera.position.set(lean,.08,.05).applyMatrix4(root.matrixWorld);
  camera.quaternion.copy(root.quaternion);
  camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  const world=point.clone().applyMatrix4(root.matrixWorld);
  const centre=world.clone().project(camera);
  let sample;
  history.opaque(camera,root,width,width/1.6,()=>{sample=world.clone().project(camera);});
  const renderer={setRenderTarget(){},render(){
   const {valid,toPrevious,historyShift}=quad.material.uniforms;
   assert.equal(valid.value,!!prior);
   if(!prior)return;
   const previous=sample.clone().applyMatrix4(toPrevious.value);
   for(const axis of ['x','y']){
    const displacement=(previous[axis]-sample[axis])*.5+historyShift.value[axis];
    const expected=(prior[axis]-centre[axis])*.5;
    assert.ok(Math.abs(displacement-expected)*width<1e-5);
   }
  }};
  history.resolve(renderer,quad,null,null,{},{});
  prior=centre;
 }
 for(let i=0;i<6;i++){
  root.position.set(i*240,1000-i*2,-i*120);
  root.rotation.z=i*.2;
  frame(1536,0,48);
 }
 frame(1536,.021,48);
 frame(1536,.021,36);
 prior=null;frame(2304,.021,36);
 frame(2304,.021,36);
 history.reset();prior=null;frame(2304,.021,36);
 frame(2304,0,48);
 history.dispose();
});

test('Me Retina spends sustained headroom only, hands back native pixels before scenery, and avoids oscillation',()=>{
 const retina=createMeRetina('auto');
 for(let i=0;i<3;i++)retina.sample(60,i*1000,false);
 assert.equal(retina.enabled,false);
 for(const [t,fps] of [[3,60],[4,58],[5,60],[6,59]])retina.sample(fps,t*1000,true);
 assert.equal(retina.enabled,false);
 retina.sample(60,7000,true);
 assert.equal(retina.enabled,true);
 assert.equal(retina.sample(58,8000,true),false);
 assert.equal(retina.sample(57.9,9000,true),true);
 assert.equal(retina.enabled,false);
 assert.equal(retina.sample(52,10000,true),true);
 assert.equal(retina.sample(50,11000,true),false);
 for(let i=12;i<54;i++)retina.sample(60,i*1000,true);
 assert.equal(retina.enabled,false);
 for(let i=54;i<57;i++)retina.sample(60,i*1000,true);
 assert.equal(retina.enabled,true);
 retina.reset();
 assert.equal(retina.enabled,false);
 const disabled=createMeRetina('0');
 for(let i=0;i<4;i++)disabled.sample(60,i*1000,true);
 assert.equal(disabled.enabled,false);
});

test('Me panel changes drawing density only on transitions, respects limits and restores chase scale',()=>{
 const retina=createMeRetina('1'),resizes=[];
 const canvas={dataset:{},width:1920,height:1200};
 let scale=1.5;
 const renderer={domElement:canvas,capabilities:{maxTextureSize:8192},xr:{isPresenting:false},
  getRenderTarget:()=>null,getSize:v=>v.set(1280,800),getPixelRatio:()=>scale,
  setDrawingBufferSize(w,h,r){
   scale=r;canvas.width=w*r;canvas.height=h*r;resizes.push(r);
  }};
 assert.equal(retina.sample(42,1000,true),false);
 assert.equal(retina.prepare(renderer,1.5,true,3),true);
 assert.equal(canvas.width,2560);
 assert.equal(retina.prepare(renderer,1.5,true,2),true);
 assert.equal(retina.prepare(renderer,1.5,false,2),false);
 assert.equal(canvas.width,1920);
 assert.equal(retina.prepare(renderer,1.5,true,1),false);
 renderer.capabilities.maxTextureSize=2048;
 assert.equal(retina.prepare(renderer,1.5,true,2),false);
 renderer.capabilities.maxTextureSize=8192;
 renderer.xr.isPresenting=true;
 assert.equal(retina.prepare(renderer,1.5,true,2),false);
 renderer.xr.isPresenting=false;
 renderer.getRenderTarget=()=>({});
 assert.equal(retina.prepare(renderer,1.5,true,2),false);
 assert.deepEqual(resizes,[2,1.5]);
});

test('Me mixed-resolution acrylic uses pane coordinates for depth and keeps native refraction',()=>{
 const material=makeMasterCanopy(new T.MeshStandardMaterial(),new T.Texture());
 const object={material,userData:{as33Glass:true}};
 const source=new T.Vector2(2560,1600),viewport=new T.Vector2(1920,1200);
 const unbind=bindForegroundAuthoredTransmission(object,new T.Texture(),source,new T.DepthTexture(),viewport);
 const restore=useMeComposite(material);
 const shader={...T.ShaderLib.physical,uniforms:T.UniformsUtils.clone(T.ShaderLib.physical.uniforms)};
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.authoredTransmissionSize.value,source);
 assert.equal(shader.uniforms.authoredViewport.value,viewport);
 assert.match(shader.fragmentShader,/gl_FragCoord.xy\/authoredViewport/);
 assert.match(shader.fragmentShader,/gl_FragColor.a=1\.;/);
 restore();unbind();
});

test('sun visibility and presentation share pane coverage, and release it on return to a single layer',()=>{
 const glare=createSunGlare(),camera=new T.PerspectiveCamera(60,1.6,.1,100);
 const renderer={getRenderTarget:()=>null,setRenderTarget(){},render(scene){
  const probe=scene.children[0].material.uniforms;
  assert.equal(probe.tGlass,glare.outputUniforms.tGlass);
  assert.equal(probe.splitGlass,glare.outputUniforms.splitGlass);
 }};
 const scene=new T.Texture(),glass=new T.Texture(),direction=new T.Vector3(0,.2,-1);
 glare.update(renderer,scene,camera,direction,glass);
 assert.equal(glare.outputUniforms.tGlass.value,glass);
 assert.equal(glare.outputUniforms.splitGlass.value,true);
 glare.update(renderer,scene,camera,direction);
 assert.equal(glare.outputUniforms.tGlass.value,null);
 assert.equal(glare.outputUniforms.splitGlass.value,false);
 glare.dispose();
});

test('Me reduced-density print reuses the map lookup and restores normal sampling at 2× and in chase',()=>{
 const retina=createMeRetina('auto');
 const root=new T.Group(),material=new T.MeshBasicMaterial({map:new T.Texture()});
 material.name='R2 | Print lx9070 • live';
 const carbon=material.clone();carbon.name='R2 | Panel carbon | clear resin';
 const original=carbon.onBeforeCompile;
 root.add(new T.Mesh(undefined,material),new T.Mesh(undefined,material),new T.Mesh(undefined,carbon));
 retina.bindPrint(root);
 assert.equal(carbon.onBeforeCompile,original);
 const shader={fragmentShader:T.ShaderLib.basic.fragmentShader,uniforms:{}};
 material.onBeforeCompile(shader);
 assert.equal(shader.fragmentShader.split('texture2D( map, vMapUv, uMePrintBias )').length,2);
 const bias=shader.uniforms.uMePrintBias;
 const renderer={domElement:{dataset:{},width:1920,height:1200},capabilities:{maxTextureSize:8192},
  xr:{isPresenting:false},getRenderTarget:()=>null,getSize:v=>v.set(1280,800),
  getPixelRatio:()=>1.5,setDrawingBufferSize(){}};
 retina.prepare(renderer,1.5,true,2);
 assert.equal(bias.value,Math.log2(.75));
 retina.prepare(renderer,1,true,2);
 assert.equal(bias.value,-.5);
 retina.prepare(renderer,1.5,false,2);
 assert.equal(bias.value,0);
 for(let i=0;i<3;i++)retina.sample(60,i*1000,true);
 retina.prepare(renderer,1.5,true,2);
 assert.equal(bias.value,0);
});

test('Me foreground omits scenery and preserves nested lighting, live layers and mirror transforms',()=>{
 const world=new T.Scene(),aircraft=new T.Group(),model=new T.Group(),terrain=new T.Group();
 const rig=new T.Group(),light=new T.DirectionalLight(),camera=new T.PerspectiveCamera();
 aircraft.add(model);rig.add(light);light.layers.set(1);
 terrain.add(new T.Mesh());world.add(terrain,aircraft,rig);
 aircraft.position.x=15;
 const batches=createMeBatches(model,aircraft);
 let roots;
 const renderer={shadowMap:{enabled:false},render(scene){
  roots=scene.children.slice();
  if(scene.matrixWorldAutoUpdate)scene.updateMatrixWorld();
 }};
 camera.layers.set(1);
 batches.render(renderer,world,camera,{mirror:true});
 assert.deepEqual(roots,[aircraft,rig]);
 assert.equal(model.matrixWorld.elements[12],15);
 const extra=new T.PointLight();extra.layers.set(2);world.add(extra);
 camera.layers.set(2);
 batches.render(renderer,world,camera,{glass:true});
 assert.deepEqual(roots,[aircraft,rig,extra]);
 camera.layers.enable(0);
 batches.render(renderer,world,camera);
 assert.deepEqual(roots,world.children);
 assert.equal(light.parent,rig);
 assert.equal(aircraft.parent,world);
 batches.dispose();
});

test('A cockpit reflection batch cannot pick up exterior parts sharing the finish',()=>{
 const root=new T.Group(),mat=new T.MeshStandardMaterial();
 const shell=new T.Mesh(new T.BoxGeometry(),mat);
 const rail=shell.clone(),panel=shell.clone();
 rail.userData.name='Canopy surround / trim';
 panel.userData.as33MeReflectionSurface=true;
 root.add(shell,rail,panel);
 const batches=createMeBatches(root);
 batches.draw(()=>{
  const visible=root.children.filter(part=>part.visible);
  assert.equal(visible.length,2);
  assert.ok(visible.includes(shell));
  assert.equal(visible.find(part=>part.batchSource)?.batchSource,rail);
 });
 batches.dispose();
});
