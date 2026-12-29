import test from 'node:test';
import assert from 'node:assert/strict';
import {group,mesh,box,image,FlightMaterial} from './fixtures/as33.js';
import {FlightStream} from '../src/aircraft/flight-geometry.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
function paneShader(){
 return {
  vertexShader:'#include <begin_vertex>',
  fragmentShader:'#include <transmission_pars_fragment>\nvoid main() {\n#include <normal_fragment_maps>\n#include <transmission_fragment>\n#include <opaque_fragment>\n}',
  uniforms:{transmission:{},thickness:{},attenuationColor:{value:new Color3()},attenuationDistance:{}}
 };
}
import {Vector3,Vector4,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera,InspectionFrame} from '../src/rendering/babylon/inspection.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {createMeRetina,printMipBias} from '../aircraft/as33-me/master-retina.js';
import {createSunGlare} from './fixtures/sun-glare.js';
import {cockpitTemporal} from '../aircraft/as33-me/master-temporal.js';
import {createMeBatches} from './fixtures/master-batches.js';
import {makeMasterCanopy} from '../aircraft/as33-me/master-glass.js';
import {useMeComposite} from '../aircraft/as33-me/master-composite.js';
import {bindForegroundAuthoredTransmission} from '../src/aircraft/powered/authored-transmission.js';

test('Me batches retain exact vertex data and both shadow flags, then restore picking meshes',()=>{
 const root=group(),mat=new FlightMaterial();
 const parts=[.07,.08,.09].map(r=>{
  const geo=box(r,.2,.3);
  geo.setAttribute('meDaylight',new FlightStream(new Uint16Array(geo.attributes.position.count*2).fill(23456),2,true));
  const obj=mesh(geo,mat);
  obj.receiveShadow=obj.castShadow=true;
  obj.layers.mask=2;
  obj.position.set(.15,.31,-1.2);
  root.attach(obj);
  return obj;
 });
 Quaternion.RotationYawPitchRollToRef(0,0,.32,root.quaternion);root.updateMatrixWorld(true);
 const batches=createMeBatches(root);
 const active=()=>root.children.filter(o=>o.visible);
 let proxy;
 batches.draw(()=>{
  assert.equal(active().length,1);
  [proxy]=active();
  assert(proxy.node.getWorldMatrix().equals(parts[0].node.getWorldMatrix()));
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
 Quaternion.RotationYawPitchRollToRef(0,.13,0,parts[1].quaternion);
 batches.draw(()=>assert.deepEqual(active(),parts));
 parts[1].quaternion.set(0,0,0,1);parts[2].visible=false;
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
 proxy.node.onDisposeObservable.add(()=>released=true);
 batches.dispose();assert(released);
});

test('only the Me flight glass skips the automatic capture and retains the authored optical path',()=>{
 const other=new FlightMaterial({surface:'coated',transmission:1});
 assert.equal(useMeComposite(other),null);
 const material=makeMasterCanopy(new FlightMaterial(),image());
 const object={material,userData:{as33Glass:true}};
 const color=image(),depth=image(),size=new Vector2(1536,960);
 const unbind=bindForegroundAuthoredTransmission(object,color,size,depth);
 const original=material.onBeforeCompile,key=material.customProgramCacheKey();
 const restore=useMeComposite(material);
 assert.equal(material.transmission,0);
 assert.equal(material.defines.USE_TRANSMISSION,'');
 const shader=paneShader();
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.transmission.value,1);
 assert.equal(shader.uniforms.thickness.value,.003);
 assert.equal(shader.uniforms.authoredTransmissionMap.value,color);
 assert.equal(shader.uniforms.authoredOpaqueDepth.value,depth);
 assert.equal(shader.uniforms.authoredTransmissionSize.value,size);
 assert.match(shader.fragmentShader,/authoredOpaqueDepth/);
 assert.match(shader.fragmentShader,/vec3 pos = -vViewPosition;/);
 assert.match(shader.fragmentShader,/authoredTransmissionMap/);
 restore();
 assert.equal(material.onBeforeCompile,original);
 assert.equal(material.transmission,1);
 assert.equal(material.customProgramCacheKey(),key);
 assert.equal(material.defines.USE_TRANSMISSION,undefined);
 unbind();
});

test('Me PCF draw shares opaque depth across paints and leaves animated and custom casters independent',()=>{
 const scene=group(),root=group(),camera=new InspectionCamera();
 scene.attach(root);
 const parts=Array.from({length:5},(_,i)=>{
  const part=mesh(box(1+i,2,3),new FlightMaterial({color:i}));
  part.castShadow=true;part.layers.mask=2;root.attach(part);return part;
 });
 parts[2].customDepthMaterial=new FlightMaterial();
 parts[3].material.alphaTest=.5;
 parts[4].material.shadowSide=2;
 scene.updateMatrixWorld();camera.layers.mask=2;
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
   assert.ok(proxy.node.getWorldMatrix().equals(parts[0].node.getWorldMatrix()));
   assert.equal(proxy.layers.mask,2);
   if(seen===1)proxy.node.onDisposeObservable.add(()=>disposeCount++);
  }
  if(fail)throw Error('aborted shadow');
 }
 const renderer={shadowMap:{enabled:true,autoUpdate:true,type:'pcf',render:depth},
  render(world,view){
   assert.notEqual(world,scene);
   assert.equal(root.parent,scene);
   if(prior)assert.equal(world,prior);
   prior=world;
   assert.equal(world.children.at(-1),root);
   this.shadowMap.render([group('Direction')],world,view);
   assert.deepEqual(root.children,parts);
   assert(parts.every(p=>p.castShadow));
  }};
 const run=()=>batches.render(renderer,scene,camera);
 run();assert.equal(seen,1);
 expected=5;Quaternion.RotationYawPitchRollToRef(0,.2,0,parts[1].quaternion);scene.updateMatrixWorld();run();
 parts[1].quaternion.set(0,0,0,1);scene.updateMatrixWorld();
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
 const world=group(),root=group(),background=mesh(),camera=new InspectionCamera();
 world.attach(root);world.fog={near:1,far:10};world.environment=image();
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

test('Me history cancels sample jitter without masking real head movement or zoom',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});t.after(()=>engine.dispose());
 const history=cockpitTemporal(),root=new InspectionFrame(),camera=new InspectionCamera(48,1.6,.035,80000);
 const point=new Vector3(.08,.01,-.68),shift=new Vector4();
 let prior=null;
 function frame(width,lean,fov){
  root.updateMatrixWorld();
  Vector3.TransformCoordinatesToRef(new Vector3(lean,.08,.05),root.world,camera.position);
  camera.quaternion.copyFrom(root.quaternion);
  camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  const eye=Vector3.TransformCoordinates(point,root.world.multiply(camera.view));
  const centre=Vector3.TransformCoordinates(eye,camera.projection);
  const toPrevious=history.advance(camera,root,width,width/1.6,shift);
  assert.equal(history.valid,!!prior);
  if(prior){
   const sample=Vector3.TransformCoordinates(eye,history.projection);
   const previous=Vector3.TransformCoordinates(sample,toPrevious);
   for(const axis of ['x','y']){
    const displacement=(previous[axis]-sample[axis])*.5+(axis==='x'?shift.z:shift.w);
    const expected=(prior[axis]-centre[axis])*.5;
    assert.ok(Math.abs(displacement-expected)*width<1e-5);
   }
  }
  history.valid=true;prior=centre;
 }
 for(let i=0;i<6;i++){
  root.position.set(i*240,1000-i*2,-i*120);
  Quaternion.RotationYawPitchRollToRef(0,0,i*.2,root.quaternion);
  frame(1536,0,48);
 }
 frame(1536,.021,48);
 frame(1536,.021,36);
 prior=null;frame(2304,.021,36);
 frame(2304,.021,36);
 history.reset();prior=null;frame(2304,.021,36);
 frame(2304,0,48);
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
 const material=makeMasterCanopy(new FlightMaterial(),image());
 const object={material,userData:{as33Glass:true}};
 const source=new Vector2(2560,1600),viewport=new Vector2(1920,1200);
 const unbind=bindForegroundAuthoredTransmission(object,image(),source,image(),viewport);
 const restore=useMeComposite(material);
 const shader=paneShader();
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.authoredTransmissionSize.value,source);
 assert.equal(shader.uniforms.authoredViewport.value,viewport);
 assert.match(shader.fragmentShader,/gl_FragCoord.xy\/authoredViewport/);
 assert.match(shader.fragmentShader,/gl_FragColor.a=1\.;/);
 restore();unbind();
});

test('sun visibility and presentation share pane coverage, and release it on return to a single layer',()=>{
 const glare=createSunGlare(),camera=new InspectionCamera(60,1.6,.1,100);
 const renderer={getRenderTarget:()=>null,setRenderTarget(){},render(scene){
  const probe=scene.children[0].material.uniforms;
  assert.equal(probe.tGlass,glare.outputUniforms.tGlass);
  assert.equal(probe.splitGlass,glare.outputUniforms.splitGlass);
 }};
 const scene=image(),glass=image(),direction=new Vector3(0,.2,-1);
 glare.update(renderer,scene,camera,direction,glass);
 assert.equal(glare.outputUniforms.tGlass.value,glass);
 assert.equal(glare.outputUniforms.splitGlass.value,true);
 glare.update(renderer,scene,camera,direction);
 assert.equal(glare.outputUniforms.tGlass.value,null);
 assert.equal(glare.outputUniforms.splitGlass.value,false);
 glare.dispose();
});

test('Me WebGPU print sampling restores normal density at 2× and clamps mip bias',()=>{
 assert.equal(printMipBias(1.5,2),Math.log2(.75));
 assert.equal(printMipBias(1,2),-.5);
 assert.equal(printMipBias(1.5,1.5),0);
 assert.equal(printMipBias(2,2),0);
 assert.equal(printMipBias(2,3),0);
});

test('Me foreground omits scenery and preserves nested lighting, live layers and mirror transforms',()=>{
 const world=group(),aircraft=group(),model=group(),terrain=group();
 const rig=group(),light=group('Direction'),camera=new InspectionCamera();
 aircraft.attach(model);rig.attach(light);light.layers.mask=2;
 terrain.attach(mesh());world.attach(terrain);world.attach(aircraft);world.attach(rig);
 aircraft.position.x=15;
 const batches=createMeBatches(model,aircraft);
 let roots;
 const renderer={shadowMap:{enabled:false},render(scene){
  roots=scene.children.slice();
  if(scene.matrixWorldAutoUpdate)scene.updateMatrixWorld();
 }};
 camera.layers.mask=2;
 batches.render(renderer,world,camera,{mirror:true});
 assert.deepEqual(roots,[aircraft,rig]);
 assert.equal(model.matrixWorld.elements[12],15);
 const extra=group('Point');extra.layers.mask=4;world.attach(extra);
 camera.layers.mask=4;
 batches.render(renderer,world,camera,{glass:true});
 assert.deepEqual(roots,[aircraft,rig,extra]);
 camera.layers.mask|=1;
 batches.render(renderer,world,camera);
 assert.deepEqual(roots,world.children);
 assert.equal(light.parent,rig);
 assert.equal(aircraft.parent,world);
 batches.dispose();
});

test('A cockpit reflection batch cannot pick up exterior parts sharing the finish',()=>{
 const root=group(),mat=new FlightMaterial();
 const shell=mesh(box(),mat);
 const rail=mesh(shell.geometry,mat),panel=mesh(shell.geometry,mat);
 rail.userData.name='Canopy surround / trim';
 panel.userData.as33MeReflectionSurface=true;
 root.attach(shell);root.attach(rail);root.attach(panel);
 const batches=createMeBatches(root);
 batches.draw(()=>{
  const visible=root.children.filter(part=>part.visible);
  assert.equal(visible.length,2);
  assert.ok(visible.includes(shell));
  assert.equal(visible.find(part=>part.batchSource)?.batchSource,rail);
 });
 batches.dispose();
});
