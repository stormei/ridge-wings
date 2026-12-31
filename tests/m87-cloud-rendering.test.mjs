import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import reference from './fixtures/m87-cloud-rendering.json' with {type:'json'};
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
  const expected=reference[i];
  assert.ok(Math.abs(matrix.m[i]-expected)<=1e-9*Math.max(1,Math.abs(expected)),
   `${label}[${i}] ${matrix.m[i]} vs ${expected}`);
 }
}

test('absolute cloud motion and both shadow transforms match the reference across camera changes',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 // Inputs, ray bases, history and cascades captured at e33ba1fc from clouds
 // 0.7.6 using high-precision matrices. Camera at (82000,3100,-63000),
 // XYZ rotation (.35,.7,-.22), two practical splits, lambda .65, far 30 km.
 // Each row group starts with world/view/projection/inverseProjection, then
 // ray, previous VP (except first) and matrix/inverse pairs for each sun.
 // 63° shifted lens, 44° square lens and a 3 km orthographic view.
 const motion=createCloudMotion(),view=new FlightView();
 let cursor=0;
 for(const tier of [0,3]){
  const rig=createCascadeRig(tier),current=createCascadeRig(tier);
  // Retain the captured M87 grid and splits for the golden matrices.
  const side=tier===0?256:512;
  rig.mapSize.set(side,side);
  rig.splitLambda=.65;
  for(const [near,far,orthographic] of [[.035,80000,false],[.3,120000,false],[1,50000,true]]){
   const [world,eye,projection,inverse]=reference[cursor++];
   view.sync({near,far,isOrthographicCamera:orthographic,
    matrixWorld:{elements:world},matrixWorldInverse:{elements:eye},
    projectionMatrix:{elements:projection},projectionMatrixInverse:{elements:inverse}});
   motion.advance(view);
   compare(motion.rayBasis,reference[cursor++],'ray');
   if(cursor>2)compare(motion.previousVP,reference[cursor++],'history');
   for(const sun of [new Vector3(.6,.7,.1).normalize(),new Vector3(0,1,0),new Vector3(-1,.025,0).normalize()]){
    rig.update(view,sun,1e6-999000*sun.y);
    current.update(view,sun,1e6-999000*sun.y);
    assert.equal(current.far,rig.far);
    for(const [i,cascade] of rig.cascades.entries()){
     const next=current.cascades[i];
     const span=(c,width)=>2/(c.projectionMatrix.m[0]*width);
     assert.ok(span(next,current.mapSize.x)<span(cascade,side));
     const point=new Vector3(81911,500,-63045);
     const clip=Vector3.TransformCoordinates(point,next.matrix);
     assert.ok(Vector3.Distance(Vector3.TransformCoordinates(clip,next.inverseMatrix),point)<1e-6);
     compare(cascade.matrix,reference[cursor++],'shadow '+i);
     compare(cascade.inverseMatrix,reference[cursor++],'inverse '+i);
    }
   }
  }
 }
 assert.equal(cursor,reference.length);
});
