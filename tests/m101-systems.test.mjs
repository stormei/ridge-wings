import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3 as V} from '@babylonjs/core/Maths/math.vector.js';
import {AnimationMixer,LoopOnce,Quaternion,Vector3,Group} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {bindPoseTracks} from '../aircraft/as33/pose-tracks.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createMeSubmission} from '../src/rendering/babylon/me-submission.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {InstrumentScreen,liveDisplay} from '../aircraft/as33/display-surface.js';
import {AS33Mechanisms} from '../aircraft/as33/mechanisms.js';
import {controlPose} from '../aircraft/as33/control-pose.js';

for(const name of ['as33/AS33-18m','as33-me/AS33-Me-electric','as33-me/AS33-Me-electric-v1']){
 test(name+' independently posed tracks agree with the reference throughout travel',async t=>{
  const bytes=await readFile(new URL('../aircraft/'+name+'.glb',import.meta.url));
  const source=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  const targets=new Set();
  for(const {samplers,channels} of source.animations){
   for(const s of samplers)assert.equal(s.interpolation??'LINEAR','LINEAR');
   for(const {target} of channels){
    const key=[target.node,target.path].join('/');
    assert.ok(!targets.has(key),key);targets.add(key);
   }
  }
  const loader=new GLTFLoader().register(parser=>({
   name:'compare_mechanisms',
   beforeRoot(){parser.json.materials=parser.json.materials.map(({name})=>({name}));}
  }));
  const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const reference=scene.clone(true),mixer=new AnimationMixer(reference);
  const actions=animations.map(clip=>{
   const action=mixer.clipAction(clip);
   action.setLoop(LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
   return action;
  });
  const native=bindPoseTracks(scene,animations);
  const sampled=animations.flatMap(clip=>clip.tracks.map(({name})=>{
   const [node,field]=name.split('.');
   const a=scene.getObjectByName(node)[field],b=reference.getObjectByName(node)[field];
   return {a,b,name};
  }));
  let max=0,comparisons=0;
  for(const f of [0,.00001,.2,.5,.9201,.7,1,.37,0,1,.51]){
   for(const action of actions){
    const clip=action.getClip();
    action.time=f*clip.duration;
    native.fraction(clip.name,f);
   }
   mixer.update(0);native.update();
   for(const {a,b,name} of sampled){
    const x=a.toArray?.()??a,y=b.toArray?.()??b;
    for(let i=0;i<x.length;i++){
     const diff=Math.abs(x[i]-y[i]);
     assert.ok(diff<=2e-6,name+' '+diff);
     max=Math.max(max,diff);comparisons++;
    }
   }
  }
  t.diagnostic(JSON.stringify({tracks:sampled.length,comparisons,max}));
  native.dispose();mixer.stopAllAction();mixer.uncacheRoot(reference);
  assert.equal(native.actions.size,0);
  if(name==='as33/AS33-18m'){
   const rig=new AS33Mechanisms(scene,animations);
   for(const turns of [.999,1,1.001,5.5,-.25]){
    rig.pose({roll:0,pitch:0,yaw:0,flapIndex:4,gearUp:0,brake:0,groundDistance:turns*2*Math.PI*.174});
    const wheel=rig.actions.get('MainWheelSpin');
    assert.ok(Math.abs(wheel.time/wheel.clip.duration-(turns-Math.floor(turns)))<1e-12);
   }
   rig.poseTracks.dispose();
  }
 });
}

test('AS 33 switch travel preserves the fitted centre under rotated parents',()=>{
 const part=new Group();
 part.position.set(.1,-.15,.2);part.rotation.set(.2,-.03,.8);
 const position=part.position.clone(),rest=part.quaternion.clone();
 const centre=new Vector3(.02,.03,-.019),axis=new Vector3(0,-.157,1).normalize(),along=new Vector3(0,1,.157);
 const convert=p=>new V(p.x,p.y,p.z),pose=controlPose(part,convert(centre));
 for(const [angle,travel] of [[.42,.023],[-.61,.01],[0,0]]){
  pose(convert(axis),angle,convert(along),travel);
  const q=new Quaternion().setFromAxisAngle(axis,angle);
  const delta=centre.clone().applyQuaternion(q).negate().add(centre).addScaledVector(along,travel);
  const expected=position.clone().add(delta.applyQuaternion(rest));
  assert.ok(expected.distanceTo(part.position)<1e-12);
  assert.ok(Math.abs(rest.clone().multiply(q).dot(part.quaternion)-1)<1e-12);
 }
});

test('optimized Me submission preserves LCD orientation, crop and one upload per change',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),library=createMaterialLibrary(scene);
 const draws=createMeSubmission(scene,library,null,new WeakMap(),new Map(),true);
 const canvas={width:480,height:800},screen=new InstrumentScreen(canvas),source=liveDisplay('nav',screen);
 t.after(()=>{draws.dispose();library.dispose();scene.dispose();engine.dispose();});
 screen.offset.set(-.75,-.35);
 screen.repeat.set(2,4);
 const uploads=[];
 engine.updateDynamicTexture=(internal,image,flipY)=>uploads.push({internal,image,flipY});
 function frame(){
  draws.begin();
  return draws.materialFor(source,{}).albedoTexture;
 }
 const map=frame();
 assert.equal(map.uScale,2);assert.equal(map.vScale,4);
 assert.equal(map.uOffset,-.75);assert.equal(map.vOffset,-.35);
 assert.equal(frame(),map);assert.equal(frame(),map);
 assert.equal(uploads.length,1);
 screen.needsUpdate=true;
 assert.equal(frame(),map);
 assert.equal(uploads.length,2);
 for(const {internal,image,flipY} of uploads){
  assert.equal(internal,map.getInternalTexture());
  assert.equal(image,canvas);
  assert.equal(flipY,false);
 }
 screen.dispose();
 assert.equal(map.getInternalTexture(),null);
 source.dispose();
 assert.equal(draws.surfaces.size,0);
});
