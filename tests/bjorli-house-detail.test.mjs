import test from 'node:test';
import assert from 'node:assert/strict';
import {localPaint} from '../src/scenery/bjorli/local-homes.js';
import {openings,roofFrame,solidJoinery} from '../src/scenery/bjorli/house-detail.js';
import {mappedBuildings} from '../src/scenery/bjorli/mapped-buildings.js';

test('bargeboards use the actual roof ridge, even on surveyed crosswise roofs',()=>{
 const paint=localPaint(true),specs=[...paint.keys()],root={buildingParts:[]};
 const {grounds}=mappedBuildings(root,'BJORLI',specs,()=>17,paint,true);
 const matrices=root.buildingParts[1].instances.array;
 for(const [i,spec] of specs.entries()){
  const {angle,rise,eave,span,length}=roofFrame(spec,paint.get(spec));
  const m=matrices.subarray(i*16,i*16+16);
  const near=(a,b)=>assert.ok(Math.abs(a-b)<.0001);
  near(m[8],length*Math.cos(angle));
  near(m[10],length*Math.sin(angle));
  near(Math.hypot(m[0],m[2]),span);
  near(m[13]+m[5],17+eave+rise);
  near(grounds[i].eave,eave);
 }
});

test('utility and domestic openings fit the wall and match projecting joinery',()=>{
 for(const [w,d] of [[9,21],[21,9]])for(const wallType of [1,2,3,4]){
  const finish={wallType},spec=[18,42,w,d,.712,7];
  const {eave}=roofFrame(spec,finish);
  const doors=[],boxes=[];
  openings(spec,eave,finish,(side,u,y,width,h,tile)=>{
   assert.ok(Math.abs(u)+width/2<(side%2?d:w)/2);
   assert.ok(y>=0&&y+h<=eave);
   if(tile)doors.push({side,u,y,h,tile});
   else if(wallType===3)assert.ok(y>eave/2);
  });
  assert.equal(doors.length,1);
  const {side,u,y,h,tile}=doors[0];
  assert.equal(tile,wallType>=3?4:1);
  solidJoinery(spec,10,finish,(...args)=>boxes.push(args));
  const a=spec[4]+side*Math.PI/2;
  const offset=(side%2?w:d)/2+(tile===4?.08:.49);
  const top=10+y+(tile===4?h+.06:-.21);
  assert.ok(boxes.some(([x,b,z])=>Math.hypot(x-18-u*Math.cos(a)+offset*Math.sin(a),
   b-top,z-42-u*Math.sin(a)-offset*Math.cos(a))<.00001));
 }
});

test('the station and hotel contact shadows follow each roof wing',async()=>{
 const {buildLandmark}=await import('../src/scenery/bjorli/landmark-models.js');
 for(const [id,n] of [['station',2],['bjorliheimen',5]]){
  const contacts=[];
  const g=buildLandmark(id,()=>5,contacts);
  assert.equal(contacts.length,n);
  for(const {x,z,width,depth,angle} of contacts){
   assert.ok(Number.isFinite(x+z+angle)&&width>10&&depth>10);
  }
  g.dispose();
 }
});
