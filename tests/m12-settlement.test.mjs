import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {createMappedScenery} from '../src/scenery/bjorli/bjorli-scenery.js';
import {BJORLI_VEGETATION_EXCLUSIONS as data} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import {BJORLI_BUILDINGS} from '../src/scenery/bjorli/bjorli-airfield.js';
import {villageFacades,createVillageRoads} from '../src/scenery/bjorli/bjorli-settlement.js';

function build(name='BJORLI',search='',source=data){
 const previous=globalThis.location;
 try{
  globalThis.location={search};
  const scenery=createMappedScenery({scene:new Scene(),name,data:source,isReady:()=>true,sampleHeight:(x,z)=>x*.005+z*.002});
  scenery.update(null,0);
  return scenery;
 }finally{
  if(previous===undefined)delete globalThis.location;
  else globalThis.location=previous;
 }
}

test('settlement preserves transforms, traffic and shoulder parameters',t=>{
 const a=build(),b=build('BJORLI','?scenery12=0');
 t.after(()=>{a.dispose();b.dispose();});
 for(const name of ['BUILDINGS','ROOFS','MOVING_CARS','CAR_CABINS']){
  const mesh='BJORLI_'+name;
  assert.deepEqual(a.root.getObjectByName(mesh).instanceMatrix.array,b.root.getObjectByName(mesh).instanceMatrix.array);
 }
 const aa=a.root.getObjectByName('BJORLI_ROADS').geometry.attributes;
 const bb=b.root.getObjectByName('BJORLI_ROADS').geometry.attributes;
 assert.ok(aa.position.count>bb.position.count);
 const selectors=new Set();
 for(let i=0;i<aa.uv.count;i++){
  assert.ok(aa.uv.getY(i)>=0&&aa.uv.getY(i)<=1);
  selectors.add(Math.round(100*aa.uv.getX(i)));
 }
 assert.deepEqual(selectors,new Set([16,50,83]));
 assert.equal(b.root.children.length,5);
 assert.ok(b.root.children.every(mesh=>!mesh.material.map));
 assert.equal(a.root.children.length,6);
 const joinery=a.root.getObjectByName('BJORLI_JOINERY');
 assert.ok(joinery.geometry.index.count>0&&joinery.geometry.index.count<36000);
 assert.ok(joinery.geometry.attributes.position.array.every(Number.isFinite));
 a.update(null,1);
 assert.equal(joinery,a.root.getObjectByName('BJORLI_JOINERY'));
});

test('detail respects GLB replacements and ignores distant buildings and other sites',()=>{
 const omitted=BJORLI_BUILDINGS.map(({mapX,mapZ})=>[mapX,mapZ,15,8,0,6]);
 omitted.push([1700,0,8,10,0,5]);
 assert.equal(villageFacades(omitted,[]),null);
 const other=build('VAGA','?scenery12=1',{structures:[[0,10,5,10,0,6]],roads:[]});
 assert.ok(other.root.children.every(mesh=>!mesh.material.map));
 assert.equal(other.root.children.length,5);
 other.dispose();
});

test('joinery conforms to rotated local wall axes and masks are mipmapped and released',()=>{
 const a=build('BJORLI','',{structures:[[10,20,10,8,Math.PI/2,5]],roads:[]});
 const mesh=a.root.getObjectByName('BJORLI_JOINERY');
 const {position,normal}=mesh.geometry.attributes;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i)-10,z=position.getZ(i)-20;
  const distance=x*normal.getX(i)+z*normal.getZ(i);
  assert.ok(Math.abs(distance-(Math.abs(normal.getX(i))>.9?4.035:5.035))<.001);
 }
 let disposed=0;
 for(const child of a.root.children){
  const texture=child.material.map;
  if(!texture)continue;
  assert.ok(texture.generateMipmaps);
  texture.addEventListener('dispose',()=>disposed++);
 }
 a.dispose();
 assert.equal(disposed,4);
 assert.equal(a.root.parent,null);
});

test('local shoulders and interior samples follow a crowned section without widening the road',()=>{
 const sample=(x,z)=>.1*x-.03*z*z;
 const g=createVillageRoads([[0,0,20,0,11,0]],sample);
 const {position:p,uv}=g.attributes;
 assert.equal(p.count,11*7);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i);
  assert.equal(x,2*Math.floor(i/7));
  assert.ok(Math.abs(z-11*(uv.getY(i)-.5))<1e-6);
  assert.ok(Math.abs(p.getY(i)-sample(x,z)-.17)<1e-6);
 }
 assert.ok(uv.getY(0)===0&&uv.getY(6)===1);
 assert.ok(p.getY(3)>p.getY(0)+.8);
 g.dispose();
 const far=createVillageRoads([[1500,0,1520,0,11,0]],()=>0);
 assert.equal(far.attributes.position.count,4);
 assert.ok(Math.abs(far.attributes.position.getY(0)-.12)<1e-6);
 far.dispose();
});
