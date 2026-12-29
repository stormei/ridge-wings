import {FlightPart,FlightMaterial,streams,CreatePlaneVertexData} from './flight-part-fixture.mjs';
import {FlightGeometry,FlightStream} from '../src/aircraft/flight-geometry.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {prepareArcusPlacards,applyArcusPlacardSurface}from '../src/aircraft/arcus/arcus-placard-surface.js';
test('separate atlas cards get separate metric edges without changing geometry or artwork',()=>{
 const g=new FlightGeometry({},null);g.setAttribute('position',new FlightStream(Float32Array.from([0,0,0,.04,0,0,.04,.02,0,0,.02,0,.1,0,0,.12,0,0,.12,.01,0,.1,.01,0]),3));g.setAttribute('normal',new FlightStream(Float32Array.from(Array.from({length:8},()=>[0,0,1]).flat()),3));g.setAttribute('uv',new FlightStream(Float32Array.from([0,0,.5,0,.5,.5,0,.5,.5,.5,1,.5,1,1,.5,1]),2));g.index=new FlightStream(Uint16Array.from([0,1,2,0,2,3,4,5,6,4,6,7]),1);
 const m=new FlightMaterial({surface:'coated'});m.name='PBR19 | cockpit operating signs';const mesh=new FlightPart(fixture.world,'Mesh',g,m);assert(prepareArcusPlacards(mesh));
 for(const a of ['position','normal','uv'])assert.deepEqual(mesh.geometry.attributes[a].array,g.attributes[a].array);assert.deepEqual(mesh.geometry.index.array,g.index.array);
 const f=mesh.geometry.attributes.arcusPlacardFrame;assert(Math.abs(f.getZ(0)-.04)<1e-7);assert(Math.abs(f.getW(0)-.02)<1e-7);assert(Math.abs(f.getZ(4)-.02)<1e-7);assert(Math.abs(f.getW(4)-.01)<1e-7);
 applyArcusPlacardSurface(m);const shader={uniforms:{},vertexShader:fixture.vertexShader,fragmentShader:fixture.fragmentShader};m.onBeforeCompile(shader);assert(shader.fragmentShader.includes('labelHeight'));assert(shader.fragmentShader.includes('labelResolved'));assert(!shader.fragmentShader.includes('uTime'));assert.equal(Object.keys(shader.uniforms).length,0);assert.equal(m.aoMap,null);mesh.geometry.dispose();g.dispose();m.dispose();
});
test('gauges, glass and aircraft markings do not get the sticker treatment',()=>{
 for(const name of ['Dial artwork | asi','Instrument cover | optical glass','LOD0 decal | LIVERY_LEFT']){const g=streams(CreatePlaneVertexData({size:1})),m=new FlightMaterial({surface:'coated'});m.name=name;const mesh=new FlightPart(fixture.world,'Mesh',g,m);assert.equal(prepareArcusPlacards(mesh),false);assert.equal(mesh.geometry,g);g.dispose();m.dispose();}
});

test('prominent checklist receives real rounded sidewalls while its atlas coordinates stay affine',()=>{
 const g=streams(CreatePlaneVertexData({width:.132,height:.026,sideOrientation:Mesh.BACKSIDE})),m=new FlightMaterial({surface:'coated'});m.name='PBR19 | cockpit operating signs';const mesh=new FlightPart(fixture.world,'Mesh',g,m);assert(prepareArcusPlacards(mesh));assert(mesh.userData.arcusSolidPlacards);
 const result=mesh.geometry,p=result.attributes.position,n=result.attributes.normal,uv=result.attributes.uv,role=result.attributes.arcusPlacardProfile;
 assert.equal(p.count/3,34);let sides=0,front=0;
 for(let i=0;i<p.count;i++){
  assert(Math.abs(uv.getX(i)-(p.getX(i)/.132+.5))<1e-6);assert(Math.abs(uv.getY(i)-(p.getY(i)/.026+.5))<1e-6);
  if(role.getX(i)>.75){sides++;assert(Math.abs(n.getZ(i))<1e-6);}else{front++;assert(Math.abs(p.getZ(i)-.00055)<1e-7);}
 }
 assert.equal(front,30);assert.equal(sides,72);assert(result.boundingBox.max.z-result.boundingBox.min.z>.0005);
 result.dispose();g.dispose();m.dispose();
});
