import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createWater} from '../src/rendering/babylon/water.js';

test('water responds to wind and retains opaque mapped shore geometry',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const renderer={scene,overrides:new Map(),camera:{position:Vector3.Zero()}};
 let water;
 t.after(()=>{water?.dispose();engine.dispose();});
 // Record the bank mask operations. The shape triangulation and raycasts below use real geometry.
 const ctx={
  setTransform(){},moveTo(){},lineTo(){},closePath(){},
  fill(rule){this.rule=rule;},stroke(){this.bankWidth=this.lineWidth;},
  getImageData(x,y,w,h){return {data:new Uint8ClampedArray(w*h*4)};}
 };
 const waterPolygon={outer:[[0,0],[100,0],[100,100],[0,100]],holes:[[[40,40],[40,60],[60,60],[60,40]]]};
 const previous=globalThis.document;
 try{
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  water=createWater(new THREE.Scene(),renderer,{elevationM:500,waterElevationM:500,waterPolygon});
 }finally{
  if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
 }
 const surface=renderer.overrides.get(water.mesh.material);
 assert.equal(surface.needAlphaBlending(),false);
 assert.equal(surface.disableDepthWrite,false);
 const tuning={waveSpeed:1,coarse:1,waveSize:1,body:1,reflection:1,sunStrength:1};
 function waves(windFrom,windKts){
  water.update(new THREE.Vector3(150,80,160),10,{windFrom,windKts},Vector3.Up(),1,tuning);
  return surface.serialize().vectors4.waves;
 }
 const calm=waves(0,0),west=waves(270,12),strong=waves(270,24);
 // The shader maps the wind angle to (sin, cos) in east/south coordinates.
 assert.ok(Math.sin(west[1])>.9999,'westerly wind moves the swell east');
 assert.ok(Math.cos(waves(0,12)[1])>.9999,'northerly wind moves the swell south');
 assert.ok(calm[2]<west[2]&&west[2]<strong[2]);
 assert.equal(waves(270,48)[2],strong[2]);
 assert.equal(ctx.rule,'evenodd');
 assert.equal(ctx.globalCompositeOperation,'destination-out');
 assert.equal(ctx.bankWidth,16,'the stroke leaves an 8 m bank on the water side');
 water.mesh.updateMatrixWorld();
 const wet=x=>new THREE.Raycaster(new THREE.Vector3(x,10,50),new THREE.Vector3(0,-1,0)).intersectObject(water.mesh).length>0;
 assert.equal(wet(20),true);
 assert.equal(wet(50),false,'island');
 assert.equal(wet(105),false,'beyond mapped shore');
});
