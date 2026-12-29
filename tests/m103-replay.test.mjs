import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionFrame,InspectionCamera} from '../src/rendering/babylon/inspection.js';
import {captureReplayTerrain} from '../src/flight/flight-recording.js';
import {frameReplay,replayMarkers,replayTerrain} from '../src/ui/replay-scene.js';
import {createReplayLine} from '../src/ui/replay-line.js';

test('recorded heights and north-first rows survive upload and route fitting',()=>{
 const samples=[{x:200,y:1200,z:-180},{x:700,y:900,z:450}];
 const snapshot=captureReplayTerrain(samples,(x,z)=>x*.5-z*.25,5);
 const {geometry}=replayTerrain(snapshot);
 const {position,normal,uv}=geometry.attributes;
 assert.equal(position.count,25);
 for(let i=0;i<25;i++){
  assert.equal(position.getY(i),snapshot.heights[i]);
  assert.ok(normal.getY(i)>0);
 }
 assert.equal(position.getZ(0),snapshot.bounds.minZ);
 assert.equal(position.getX(24),snapshot.bounds.maxX);
 assert.equal(uv.getY(0),1);
 assert.equal(uv.getY(24),0);
 const camera=new InspectionCamera();
 const controls={target:new Vector3(),stop(){},update(){camera.lookAt(this.target);}};
 frameReplay(controls,camera,[geometry.boundingBox.min,geometry.boundingBox.max,...samples]);
 assert.equal(controls.target.x,450);
 assert.equal(controls.target.z,135);
 assert.equal(controls.target.y,(geometry.boundingBox.min.y+Math.max(1200,geometry.boundingBox.max.y))/2);
 assert.equal(camera.position.x,1965);
 frameReplay(controls,camera,[samples[0],{x:250,y:1300,z:-175}],true);
 assert.deepEqual(controls.target.asArray(),[225,1250,-177.5]);
 assert.equal(camera.position.y,1520);
});

test('native debrief marker and thermal ring keep dimensions and draw order',()=>{
 const scene=new InspectionFrame();
 const {marker,coreMarker}=replayMarkers(scene);
 assert.equal(marker.children[1].geometry.boundingBox.max.x,50);
 assert.equal(coreMarker.children[0].geometry.boundingBox.max.x,25);
 assert.equal(coreMarker.children[1].renderOrder,6);
 assert.equal(coreMarker.children[0].material.depthTest,false);
 marker.dispose();coreMarker.dispose();
 assert.equal(scene.airfieldParts.length,0);
});

test('long flight ribbons keep four vertices per segment and 32-bit indices',()=>{
 const samples=21600,points=Array.from({length:samples*3},(_,i)=>i%3===0?i/3:0);
 const line=createReplayLine(points,null,{color:0xff0000,linewidth:3});
 assert.ok(line.geometry.index.array instanceof Uint32Array);
 assert.equal(line.geometry.attributes.position.count,(samples-1)*4);
 assert.equal(line.geometry.index.array.at(-1),(samples-1)*4-1);
 assert.equal(line.geometry.attributes.uv.getX((samples-1)*4-1),samples-1);
 assert.equal(line.geometry.attributes.color.getX(0),1);
});
