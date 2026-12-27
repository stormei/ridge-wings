import test from 'node:test';
import assert from 'node:assert/strict';
import {localHomes,localPaint} from '../src/scenery/bjorli/local-homes.js';
import {norwegianGeometry} from '../src/scenery/norwegian-architecture.js';
import {buildLandmark} from '../src/scenery/bjorli/landmark-models.js';
import survey from '../src/scenery/bjorli/village-survey.json' with {type:'json'};

test('ENLB roof profiles reach both building layers without duplicating homes',()=>{
 const homes=[...localHomes(2000,true).values()].flat();
 const paint=[...localPaint(true).values()];
 assert.equal(homes.length+paint.length,2566);
 const near=paint.filter(v=>v.profile);
 const far=homes.filter(b=>b.roofAxis);
 assert.equal(near.length+far.length,Object.values(survey).filter(([fit])=>fit).length);
 assert.ok(near.length>60&&far.length>900);
 for(const {profile} of near)assert.ok(profile.rise>0&&profile.eave>=2);
 for(const b of far){
  assert.ok(Math.abs(Math.hypot(...b.roofAxis)-1)<1e-6);
  assert.ok(b.h-b.roofHeight>=2.4);
 }
});

test('mapped ENLB corners triangulate and cabin porches share the building mesh',()=>{
 const site={lat:62.235,lon:8.245278},sx=111320*Math.cos(site.lat*Math.PI/180);
 let outlines=0,porches=0;
 for(const b of [...localHomes(2000,true).values()].flat()){
  if(b.p.length>4)outlines++;
  else if(!b.porch)continue;
  b.p=b.p.map(([x,z])=>[site.lon+x/sx,site.lat-z/111320]);
  const g=norwegianGeometry(b,site,0);
  assert.ok(g.attributes.position.array.every(Number.isFinite),b.id);
  assert.equal(g.attributes.position.count,g.attributes.roofDetail.count);
  if(b.porch){
   const plain=norwegianGeometry({...b,porch:false},site,0);
   if(g.attributes.position.count>plain.attributes.position.count)porches++;
   plain.dispose();
  }
  g.dispose();
 }
 assert.ok(outlines>1200&&porches>100,[outlines,porches].join('/'));
});

test('custom village meshes refit to terrain and keep one colour per vertex',()=>{
 for(const id of ['station','forecourt','bjorliheimen','ski']){
  const a=buildLandmark(id,()=>0),b=buildLandmark(id,()=>11);
  const {position,color}=a.attributes;
  assert.equal(position.count,color.count);
  assert.ok(position.count>10000);
  for(let i=0;i<position.count;i++)
   assert.ok(Math.abs(b.attributes.position.getY(i)-position.getY(i)-11)<.001,id);
  a.dispose();b.dispose();
 }
});
