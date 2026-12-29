import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {group,world} from './fixtures/discus.mjs';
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
  const asset=await loadFlightGLTF(world,name,{bytes,imageDecoder:()=>({width:1,height:1})});
  t.after(()=>asset.dispose());
  const {scene,animations}=asset;
  const native=bindPoseTracks(scene,animations);
  // Independent scalar glTF oracle. Read raw channels directly, without
  // reusing the optimized sampler, binary search or its parsed track names.
  const sampled=source.animations.flatMap(clip=>clip.channels.map(({target,sampler})=>{
   const {input,output}=clip.samplers[sampler],times=asset.stream(input).array,values=asset.stream(output).array;
   const field={translation:'position',rotation:'quaternion',weights:'morphTargetInfluences',scale:'scale'}[target.path];
   const row=asset.nodes[target.node],a=row[field]??row.children.find(n=>n[field])?.[field];
   const size=values.length/times.length;
   const duration=Math.max(...clip.samplers.map(s=>asset.stream(s.input).array.at(-1)));
   function reference(f){
    const time=f*duration;
    let i=0;while(i+1<times.length&&times[i+1]<=time)i++;
    const j=Math.min(i+1,times.length-1),u=i===j?0:Math.max(0,(time-times[i])/(times[j]-times[i]));
    const p=Array.from(values.subarray(i*size,(i+1)*size)),q=Array.from(values.subarray(j*size,(j+1)*size));
    let left=1-u,right=u;
    if(field==='quaternion'){
     const dot=p.reduce((sum,v,k)=>sum+v*q[k],0),theta=Math.acos(Math.min(1,Math.abs(dot)));
     if(theta>1e-6){left=Math.sin(theta*(1-u))/Math.sin(theta);right=Math.sin(theta*u)/Math.sin(theta);}
     if(dot<0)right*=-1;
    }
    return p.map((v,k)=>Math.fround(v*left+q[k]*right));
   }
   return {a,reference,name:row.name+'.'+field};
  }));
  let max=0,comparisons=0;
  for(const f of [0,.00001,.2,.5,.9201,.7,1,.37,0,1,.51]){
   for(const clip of animations)native.fraction(clip.name,f);
   native.update();
   for(const {a,reference,name} of sampled){
    const x=a.asArray?.()??a,y=reference(f);
    for(let i=0;i<x.length;i++){
     const diff=Math.abs(x[i]-y[i]);
     assert.ok(diff<=2e-6,name+' '+diff);
     max=Math.max(max,diff);comparisons++;
    }
   }
  }
  t.diagnostic(JSON.stringify({tracks:sampled.length,comparisons,max}));
  native.dispose();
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
 const part=group();
 part.position.set(.1,-.15,.2);Quaternion.RotationYawPitchRollToRef(-.03,.2,.8,part.quaternion);
 const position=part.position.clone(),rest=part.quaternion.clone();
 const centre=new Vector3(.02,.03,-.019),axis=new Vector3(0,-.157,1).normalize(),along=new Vector3(0,1,.157);
 const convert=p=>new Vector3(p.x,p.y,p.z),pose=controlPose(part,convert(centre));
 for(const [angle,travel] of [[.42,.023],[-.61,.01],[0,0]]){
  pose(convert(axis),angle,convert(along),travel);
  const q=Quaternion.RotationAxis(axis,angle);
  const delta=centre.clone().applyRotationQuaternionInPlace(q).negate().add(centre).add(along.scale(travel));
  const expected=position.clone().add(delta.applyRotationQuaternionInPlace(rest));
  assert.ok(Vector3.Distance(expected,part.position)<1e-12);
  assert.ok(Math.abs(Quaternion.Dot(rest.multiply(q),part.quaternion)-1)<1e-12);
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
