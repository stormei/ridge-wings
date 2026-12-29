import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera,OrthographicCamera,Vector3} from 'three';
import {FlightView} from '../src/rendering/babylon/camera.js';
import {createCloudMotion,createCascadeRig} from '../src/rendering/babylon/cloud-resolve.js';

test('all Babylon modules, cloud lab and volume worker have no Three-family JavaScript import path',()=>{
 const visited=new Set();
 function visit(url){
  if(visited.has(url.href))return;
  visited.add(url.href);
  const source=readFileSync(url,'utf8');
  for(const [,name] of source.matchAll(/\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]([^'"\n]+)['"]/g)){
   assert.doesNotMatch(name,/^(?:three|@takram|postprocessing)(?:\/|$)/,url.pathname);
   if(name.startsWith('.'))visit(new URL(name,url));
  }
 }
 const directory=new URL('../src/rendering/babylon/',import.meta.url);
 for(const file of readdirSync(directory,{recursive:true})){
  if(/\.[cm]?[jt]s$/.test(file))visit(new URL(file,directory));
 }
 for(const file of ['rendering/clouds/cumulus-worker.js','ui/cloud-lab.js'])
  visit(new URL('../src/'+file,import.meta.url));
});

function compare(matrix,reference,label){
 for(let i=0;i<16;i++){
  const expected=reference.elements[i];
  assert.ok(Math.abs(matrix.m[i]-expected)<=1e-9*Math.max(1,Math.abs(expected)),
   `${label}[${i}] ${matrix.m[i]} vs ${expected}`);
 }
}

test('absolute cloud motion and both shadow transforms match the reference across camera changes',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 const perspective=new PerspectiveCamera(63,1.6,.035,80000);
 perspective.setViewOffset(1600,1000,30,12,1500,970);
 const effect=new CloudsEffect(perspective);
 t.after(()=>{effect.dispose();engine.dispose();});
 const legacy=effect.shadowMaps,view=new FlightView(),motion=createCloudMotion();
 const cameras=[perspective,new PerspectiveCamera(44,1,.3,120000),new OrthographicCamera(-1400,1600,980,-980,1,50000)];
 Object.assign(legacy,{cascadeCount:2,maxFar:30000,farScale:1,splitMode:'practical',splitLambda:.65,margin:0,fade:true});
 let previous;
 for(const tier of [0,3]){
  const rig=createCascadeRig(tier);
  legacy.mapSize.set(rig.mapSize.x,rig.mapSize.y);
  for(const camera of cameras){
   camera.position.set(82000,3100,-63000);
   camera.rotation.set(.35,.7,-.22);
   camera.updateMatrixWorld();
   view.sync(camera);
   motion.advance(view);
   compare(motion.rayBasis,camera.matrixWorld.clone().setPosition(0,0,0).multiply(camera.projectionMatrixInverse),'ray');
   if(previous)compare(motion.previousVP,previous,'history');
   previous=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
   for(const sun of [new Vector3(.6,.7,.1).normalize(),new Vector3(0,1,0),new Vector3(-1,.025,0).normalize()]){
    const distance=1e6-999000*sun.y;
    legacy.update(camera,sun,distance);
    rig.update(view,sun,distance);
    for(const [i,cascade] of rig.cascades.entries()){
     compare(cascade.matrix,legacy.cascades[i].matrix,'shadow '+i);
     compare(cascade.inverseMatrix,legacy.cascades[i].inverseMatrix,'inverse '+i);
    }
   }
  }
 }
});
