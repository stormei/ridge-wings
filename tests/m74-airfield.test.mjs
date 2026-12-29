import test from 'node:test';
import assert from 'node:assert/strict';
import {m74For} from '../src/scenery/bjorli/m74-profile.js';
import {fieldDaylight} from '../src/rendering/babylon/daylight-balance.js';
import {clubhouseTrees} from '../src/scenery/bjorli/m74-trees.js';
import {createHabitat,STRIDE,SPECIES} from '../src/scenery/vegetation/habitat.js';
import {trailerFittings} from '../src/scenery/bjorli/m74-equipment.js';

test('field pass only runs at Bjorli outside the editors',()=>{
 assert.ok(m74For('?location=bjorli'));
 for(const query of ['?location=bjorli&field74=0','?location=molde&field74=1','?location=bjorli&vegetationeditor=1','?location=bjorli&watereditor=1'])assert.ok(!m74For(query));
});
test('clear-day beam transfer preserves horizontal energy without accumulating bounce',()=>{
 for(const up of [-.2,.08,.5,1])for(const direct of [0,.5,1]){
  const light=intensity=>({diffuse:{r:1,g:1,b:1},intensity,groundColor:{set(...rgb){this.rgb=rgb;}}});
  const sun=light(2),fill=light(1),forest={direct,diffuse:1};
  fieldDaylight(sun,fill,up,direct,forest);
  assert.ok(Math.abs(sun.intensity*Math.max(0,up)+fill.intensity-(2*Math.max(0,up)+1))<1e-9);
  if(direct===0||up<0)assert.equal(sun.intensity,2);
  else assert.ok(fill.intensity<1&&sun.intensity>2);
  assert.equal(forest.diffuse,fill.intensity);
  assert.ok(fill.groundColor.rgb.every(v=>v>=0&&v<=1));
 }
});
test('club trees clear mapped obstacles and still respect water and live exclusions',()=>{
 const place=(extra={})=>createHabitat({worldCover:()=>10,location:{icao:'ENLB',elevationM:583},
  sampleHeight:()=>0,settings:{species:'auto'},...extra});
 const flat=place(),water=place({isWater:()=>true}),excluded=place({isExcluded:()=>true});
 const built=place({worldCover:()=>50}),bare=place({worldCover:()=>60}),lake=place({worldCover:()=>80});
 const output=new Float32Array(STRIDE);
 for(const t of clubhouseTrees){
  const add=h=>h.plant(output,0,t.x,t.z,3,0,false,t);
  assert.equal(add(flat),0,JSON.stringify(t));
  assert.equal(output[6],SPECIES.indexOf(t.species));
  assert.equal(output[3],Math.fround(t.height));
  assert.equal(add(built),0);assert.equal(add(bare),0);assert.ok(add(lake));
  assert.ok(built.plant(output,0,t.x,t.z,3,0,false,{...t}));
  assert.ok(add(water));assert.ok(add(excluded));
 }
});
test('fittings stay in one shadow caster inside the equipment area',()=>{
 const mesh=trailerFittings(),g=mesh.geometry;
 assert.ok(mesh.castShadow&&mesh.receiveShadow);
 assert.ok(g.index.count/3<3500);
 assert.equal(g.attributes.color.count,g.attributes.position.count);
 g.computeBoundingBox();
 assert.ok(g.boundingBox.min.y>0&&g.boundingBox.max.z<34);
 g.dispose();mesh.material.dispose();
});

import {shelterGeometry,shelterCentre} from '../src/scenery/bjorli/club-shelter.js';
import {applyClubWear} from '../src/scenery/bjorli/bjorli-apron-wear.js';
test('club shelter fits between the vehicles and benches in one indexed batch',()=>{
 const g=shelterGeometry();
 g.computeBoundingBox();
 const {min,max}=g.boundingBox;
 assert.ok(Math.abs(min.y)<1e-6);
 assert.ok(min.z+shelterCentre.z>21&&max.z+shelterCentre.z<29);
 assert.ok(min.x+shelterCentre.x>-31&&max.x+shelterCentre.x<-20);
 assert.ok(g.index.count<6000);
 assert.equal(g.attributes.uv.count,g.attributes.color.count);
 g.dispose();
});
test('club wear follows parked equipment without changing the runway join or aggregate',()=>{
 const p=new Uint8Array(790*590*4).fill(200);
 applyClubWear(p,790,590);
 const at=(x,z)=>4*((z-10)*10*790+(x+46)*10);
 for(const [x,z] of [[-25,25],[16,19],[-25,15]]){
  assert.ok(p[at(x,z)]<150);
  assert.deepEqual([...p.slice(at(x,z)+1,at(x,z)+4)],[200,200,200]);
 }
 assert.equal(p[at(0,65)],200);
 assert.equal(p[at(0,30)],200);
});
