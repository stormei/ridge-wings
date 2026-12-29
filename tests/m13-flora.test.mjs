import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {plantGeometry} from '../src/scenery/vegetation/species.js';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import {SITE as location} from '../src/scenery/vegetation/viewer-terrain.js';

test('M13 plant templates keep finite, repeatable geometry and shading normals',()=>{
 for(let kind=0;kind<8;kind++)for(let variant=0;variant<3;variant++)for(let level=0;level<=(kind<5?1:0);level++){
  const make=active=>plantGeometry(kind,level,variant,kind<5,true,active);
  const old=make(false),current=make(true),repeat=make(true);
  const {position,normal,part}=current.attributes;
  assert.deepEqual(position.array,repeat.attributes.position.array);
  assert.notDeepEqual(position.array,old.attributes.position.array);
  assert.ok(current.index.array.every(i=>i<position.count));
  assert.ok(position.array.every(Number.isFinite));
  assert.ok(current.boundingBox.min.y<0&&current.boundingBox.max.y<=1.04);
  const n=new Vector3();
  for(let i=0;i<position.count;i++){
   assert.ok(Math.abs(Vector3.FromArrayToRef(normal.array,i*3,n).length()-1)<1e-5);
   if(part.getX(i)===0){
    const stem=old.attributes.position;
    for(const axis of ['getX','getY','getZ'])assert.equal(position[axis](i),stem[axis](i));
   }
  }
  if(kind<6)assert.deepEqual(current.index.array,old.index.array);
  else assert.equal(current.index.count/3,kind===6?60:25);
  old.dispose();current.dispose();repeat.dispose();
 }
});

test('near sprays twist across the stem and the bent tip has its own normal',()=>{
 const g=plantGeometry(0,0,0,true,true,true);
 const {part,normal,position}=g.attributes;
 const i=part.array.indexOf(1);
 assert.ok(i>0);
 assert.notEqual(position.getY(i+2),position.getY(i+3));
 assert.notEqual(normal.getY(i),normal.getY(i+2));
 assert.notEqual(normal.getX(i),normal.getX(i+1));
 g.dispose();
});

test('streamed Bjorli enables M13 in both profiles while honoring earlier controls',t=>{
 const previous=globalThis.location;
 t.after(()=>{if(previous===undefined)delete globalThis.location;else globalThis.location=previous;});
 for(const [search,extra,active] of [['',{},true],['',{cinematicTrees:true},true],
  ['?scenery13=0',{},false],['?scenery12=0',{},false],['?forestRealism=0',{},false],
  ['',{terrainRings:null},false],['',{studioOnly:true},false],['',{location:{...location,icao:'ENML'}},false]]){
  globalThis.location={search};
  const scene=new FlightWorld(0,0);
  const forest=createVegetation({scene,location,camera:new PilotCamera(),sampleHeight:()=>0,
    terrainRings:[],sr16:()=>0,worldCover:()=>10,...extra});
  assert.equal(forest.stats.detailedFlora,active);
  if(search==='?scenery13=0')assert.ok(forest.stats.understory);
  forest.dispose();
  assert.equal(scene.children.length,0);
 }
});
