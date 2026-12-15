import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {urbanSlateRoof,urbanGeometry,finishUrbanRoofs} from '../src/scenery/molde/molde-urban.js';
test('slate variation preserves explicit colours and avoids walls and commercial roofs',()=>{
 const site={lat:62.74,lon:7.2};let selected=0;
 for(let id=1;id<150;id++){
  const b={id,home:true,roof:'gabled',h:5,p:[[7.2,62.74],[7.2003,62.74],[7.2003,62.7401],[7.2,62.7401]]};
  assert.equal(urbanSlateRoof({...b,roofColour:'#555555'}),false);assert.equal(urbanSlateRoof({...b,home:false}),false);
  if(!urbanSlateRoof(b))continue;selected++;const g=urbanGeometry(b,site),d=g.attributes.roofDetail,n=g.attributes.normal;
  assert.ok([...d.array].every(Number.isFinite));let roof=false;
  for(let i=0;i<d.count;i++){if(n.getY(i)<.5)assert.equal(d.getZ(i),0);if(d.getZ(i)>0)roof=true;}
  assert.ok(roof);g.dispose();
 }
 assert.ok(selected>5&&selected<100);
 const m=finishUrbanRoofs(new THREE.MeshStandardMaterial()),s={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'};m.onBeforeCompile(s);assert.match(s.fragmentShader,/fwidth/);assert.match(s.vertexShader,/roofDetail/);m.dispose();
});
