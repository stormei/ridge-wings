import assert from 'node:assert/strict';
import test from 'node:test';
import {Scene,PlaneGeometry,Mesh} from 'three';
import {norwegianStyle,norwegianGeometry} from '../src/scenery/norwegian-architecture.js';
import {BJORLI_VEGETATION_EXCLUSIONS as local} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import {localHomes,localPaint,retainsJoinery} from '../src/scenery/bjorli/local-homes.js';
import kinds from '../src/scenery/bjorli/m24-kinds.json' with {type:'json'};
import {createRegionalSettlement} from '../src/scenery/regional-settlement.js';

const site={lat:62.235,lon:8.245278};
const p=[[0,0],[14,0],[14,8],[0,8]].map(([x,z])=>[site.lon+x/(111320*Math.cos(site.lat*Math.PI/180)),site.lat-z/111320]);
test('M24 uses stable, distinct wall families and keeps mapped roof form and dimensions',()=>{
 const finishes=new Set();
 for(const kind of ['house','cabin','barn','shed','industrial']){
  const b={id:785,kind,roof:'gabled',h:6,p};
  const style=norwegianStyle(b);
  assert.deepEqual(norwegianStyle({...b}),style);
  finishes.add(style.wallType);
  const g=norwegianGeometry(b,site,5);
  const {position,facadeDetail,roofDetail}=g.attributes;
  for(const a of Object.values(g.attributes)){
   assert.equal(a.count,position.count);
   assert.ok(a.array.every(Number.isFinite));
  }
  let roof=-Infinity,entrance=false;
  for(let i=0;i<position.count;i++){
   if(roofDetail.getZ(i)>0)roof=Math.max(roof,position.getY(i));
   if(roofDetail.getZ(i)===-style.wallType&&facadeDetail.getZ(i)<0)entrance=true;
  }
  assert.ok(entrance);
  assert.ok(Math.abs(roof-10.7)<.01);
  g.dispose();
 }
 assert.equal(finishes.size,5);
 const flat=norwegianGeometry({id:44,roof:'flat',h:5,p,kind:'house',colour:'#ffffff'},site,2);
 const {color,roofDetail}=flat.attributes;
 const wall=roofDetail.array.findIndex((v,i)=>i%3===2&&v<0);
 assert.ok(wall>=2);
 assert.ok(color.getX((wall-2)/3)>.99);
 for(let i=0;i<roofDetail.count;i++)assert.ok(roofDetail.getZ(i)<=0);
 flat.dispose();
});

test('M24 preserves local joinery and every original Bjorli structure exactly once',()=>{
 const groups=localHomes(2000),paint=localPaint();
 assert.equal(kinds.length,local.structures.length);
 assert.equal(kinds.filter(Boolean).length,2564);
 const ids=new Set();
 for(const list of groups.values())for(const b of list){
  assert.ok(!ids.has(b.id));ids.add(b.id);
  const i=Number(b.id.slice(5)),original=local.structures[i];
  assert.ok(!retainsJoinery(original)&&!paint.has(original));
  for(let axis=0;axis<2;axis++)
   assert.ok(Math.abs(b.p.reduce((sum,q)=>sum+q[axis],0)/4-original[axis])<1e-6);
 }
 assert.equal(ids.size+paint.size,local.structures.length);
});

test('M24 returns to identical building coordinates after streaming a local tile twice',async()=>{
 const scene=new Scene(),flat=new PlaneGeometry(1,1);
 const ring={bounds:{minX:-80000,maxX:80000,minZ:-80000,maxZ:80000},segments:1,mesh:new Mesh(flat)};
 const stream=createRegionalSettlement({scene,site,includeLocal:true,rings:[ring],revision:()=>0,load:async()=>({tiles:{}})});
 async function visit(){
  for(let i=0;i<200;i++){stream.update({x:0,z:0});await Promise.resolve();}
  const meshes=scene.children[0].buildingParts;
  assert.ok(meshes.length&&meshes.every(m=>m.material.userData.norwegian));
  return meshes.map(m=>m.geometry.attributes.position.getX(0));
 }
 const first=await visit();
 stream.update({x:48000,z:0});
 assert.equal(scene.children[0].buildingParts.length,0);
 assert.deepEqual(await visit(),first);
 stream.dispose();flat.dispose();ring.mesh.material.dispose();
});
