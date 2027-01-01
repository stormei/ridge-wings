import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {clutterCell,createGroundClutter} from '../src/scenery/terrain/ground-clutter.js';
import {reliefGrid} from '../src/scenery/terrain/ground-relief.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {isBjorliApronArea} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {clump,deadfall,sward} from '../src/scenery/terrain/clutter-templates.js';
import {smoothstep} from '../src/scenery/terrain/terrain-math.js';
import {swaleCentre} from '../src/scenery/terrain/drainage.js';

function fixture(code=10){
 const photo=new Uint8Array(256*256*4);
 for(let k=0;k<photo.length;k+=4)photo.set([98,132,75,255],k);
 const array=new Float32Array(3*65*65);
 for(let j=0;j<=64;j++)for(let i=0;i<=64;i++){
  const x=i*10-320,z=j*10-320;
  array.set([x,.12*x-.08*z,z],3*(j*65+i));
 }
 const userData={relief:{photo,strips:[],upland:700},contactHeights:new Float32Array(65**2)};
 const ring={segments:64,bounds:{minX:-320,maxX:320,minZ:-320,maxZ:320},
  mesh:{geometry:{attributes:{position:{array}},userData},visible:true}};
 return {scene:new FlightWorld(0,0),ring,scans:{color:{value:null},gravel:{value:null}},cover:()=>code};
}
function items(options,i0=-5,j0=-5){
 const out=[];
 for(let j=j0;j<j0+10;j++)for(let i=i0;i<i0+10;i++)out.push(...clutterCell(options,i,j));
 return out;
}
test('world cells are repeatable and follow the rendered slope and land class',()=>{
 const options=fixture(),forest=items(options);
 assert.deepEqual(items(options),forest);
 assert.equal(new Set(forest.map(b=>b.type)).size,3);
 for(const item of forest){
  const {x,y,z,c,s,tx,tz,range}=item;
  assert.ok(Math.abs(y-(.12*x-.08*z))<1e-5);
  assert.ok(Math.abs(tx-(.12*c-.08*s))<1e-5);
  assert.ok(Math.abs(tz-(-.12*s-.08*c))<1e-5);
  assert.ok(range>0&&range<=80);
 }
 assert.ok(items(fixture(60)).filter(b=>b.type==='stone').length>forest.filter(b=>b.type==='stone').length);
 assert.ok(items(fixture(40)).every(b=>b.type==='herb'&&b.h<.17));
 for(const code of [50,70,80,95])assert.deepEqual(items(fixture(code)),[]);
});
test('clutter excludes strips, Bjorli apron, buildings, roads, snow and water',()=>{
 const options=fixture(),relief=options.ring.mesh.geometry.userData.relief;
 const {centerX,centerZ,headingDeg,widthM}=BJORLI_RUNWAY,a=headingDeg*Math.PI/180;
 relief.strips=reliefGrid({icao:'ENLB'},[],relief.photo).strips;
 const near=items(options);
 assert.ok(near.length>100);
 for(const b of near){
  const d=Math.abs((b.x-centerX)*Math.cos(a)+(b.z-centerZ)*Math.sin(a))-widthM/2;
  assert.ok(d>2);
  if(d<33)assert.equal(b.type,'herb');
 }
 assert.ok(!items(options,18,18).some(b=>isBjorliApronArea(b.x,b.z)));
 relief.strips=[];
 relief.spans=new Float32Array([-70,20,70,20,4,-17,-17,-17,-17,-9]);
 options.excluded=(x,z)=>z<-30;
 assert.ok(items(options).every(b=>Math.abs(b.z-20)>4.8&&Math.hypot(b.x+17,b.z+17)>9.8&&b.z>=-30));
 for(const pixel of [[232,223,211,255],[88,130,190,255],[22,60,33,0]]){
  for(let k=0;k<relief.photo.length;k+=4)relief.photo.set(pixel,k);
  assert.deepEqual(items(options),[]);
 }
});
test('clutter reuses bounded streams and refreshes on terrain and late mask changes',()=>{
 const options=fixture(),field=createGroundClutter(options),eye={x:0,y:2,z:0};
 const parts=options.scene.airfieldParts;
 assert.equal(parts.length,3);
 let now=0;
 function settle(){for(let k=0;k<55;k++)field.update(eye,now+=20);}
 field.update(eye,now);
 assert.equal(field.stats.count,0);
 settle();
 const count=field.stats.count;
 assert.ok(count>400);
 let oldY;
 for(const part of parts){
  const {array,colors,version}=part.instances;
  assert.ok(part.count>0&&part.count*16<=array.length&&part.count*4<=colors.length);
  assert.ok(array.every(Number.isFinite)&&colors.every(Number.isFinite));
  assert.ok(part.geometry.attributes.normal.array.every(Number.isFinite));
  field.update(eye,now+=20);
  assert.equal(part.instances.version,version);
 }
 oldY=parts[0].instances.array[13];
 const g=options.ring.mesh.geometry;
 g.userData.contactHeights=g.userData.contactHeights.slice();
 for(let k=1;k<g.attributes.position.array.length;k+=3)g.attributes.position.array[k]+=.25;
 field.update(eye,now+=20);
 assert.ok(field.stats.count>count*.9);
 settle();
 assert.ok(Math.abs(parts[0].instances.array[13]-oldY-.25)<1e-5);
 options.excluded=()=>true;
 field.refresh();
 settle();
 assert.equal(field.stats.count,0);
 options.excluded=()=>false;
 field.refresh();
 settle();
 assert.ok(field.stats.count>400);
 field.update({...eye,y:140},now+=20);
 assert.equal(field.stats.count,0);
 assert.ok(parts.every(b=>!b.visible));
 field.dispose();
 assert.equal(parts.length,0);
});

test('a paused camera can turn or widen its field of view without regenerating the ground',()=>{
 const options=fixture(),field=createGroundClutter(options),eye={x:0,y:2,z:0};
 const gaze={x:0,y:0,z:1};
 for(let k=0;k<55;k++)field.update(eye,k*20,gaze,.63);
 function extents(){
  const positions=[];
  for(const part of options.scene.airfieldParts){
   for(let i=0;i<part.count;i++)positions.push(part.instances.array[16*i+14]);
  }
  return [Math.min(...positions),Math.max(...positions)];
 }
 const facing=extents(),narrow=field.stats.count;
 assert.ok(facing[0]>=-4&&facing[1]>30);
 gaze.z=-1;
 field.update(eye,1200,gaze,.63);
 const reversed=extents();
 assert.ok(reversed[1]<=4&&reversed[0]<-30);
 field.update(eye,1210,gaze,.24);
 assert.ok(field.stats.count>narrow);
 field.dispose();
});

test('detailed ground adds wider managed patches and tracks both swales without invading pavement',()=>{
 const options=fixture(),relief=options.ring.mesh.geometry.userData.relief;
 relief.strips=reliefGrid({icao:'ENLB'},[],relief.photo).strips;
 const {centerX,centerZ,headingDeg,widthM}=BJORLI_RUNWAY,a=headingDeg*Math.PI/180;
 const across=p=>(p.x-centerX)*Math.cos(a)+(p.z-centerZ)*Math.sin(a);
 const verge=p=>Math.abs(across(p))<widthM/2+33;
 const control=items(options).filter(verge);
 options.terrainDetail=true;
 const field=items(options).filter(verge);
 assert.deepEqual(items(options).filter(verge),field);
 assert.ok(field.length>control.length*1.4);
 assert.ok(!items(options,18,18).some(b=>isBjorliApronArea(b.x,b.z)));
 const sides=new Set();
 for(const p of field){
  assert.equal(p.type,'herb');
  const side=-Math.sign(across(p)),d=Math.abs(across(p));
  const along=(p.x-centerX)*Math.sin(a)-(p.z-centerZ)*Math.cos(a);
  assert.ok(d>widthM/2+2.2);
  if(p.h>.14){
   assert.ok(Math.abs(d-swaleCentre(along,side))<3.8);
   sides.add(side);
  }
 }
 assert.equal(sides.size,2);
 for(const code of [50,70,80,95])assert.deepEqual(items({...options,cover:()=>code}),[]);
 options.excluded=()=>true;
 assert.deepEqual(items(options),[]);
});

test('fractured limbs and grass use finite, bounded geometry with fewer tuft triangles',()=>{
 const log=deadfall(true),tuft=sward();
 assert.notDeepEqual(log.attributes.position.array,deadfall().attributes.position.array);
 assert.equal(log.index.count,deadfall().index.count);
 assert.ok(tuft.index.count<clump().index.count*.6);
 for(const g of [tuft,log]){
  for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
  assert.ok(g.index.array.every(v=>v<g.attributes.position.count));
 }
});

test('detailed cell rejection matches exhaustive selection at ground level and steep pitch',()=>{
 const options={...fixture(),terrainDetail:true},field=createGroundClutter(options);
 options.ring.mesh.geometry.userData.relief.spans=new Float32Array([
  240,240,320,320,6, -8,-120,22,126,3.5, -14,11,-14,11,-4, -87,80,0,290,0
 ]);
 const eye={x:-.01,y:4,z:.3},all=[];
 for(let i=-10;i<=8;i++)for(let j=-9;j<=9;j++)all.push(...clutterCell(options,i,j));
 let time=0;
 for(let i=0;i<60;i++)field.update(eye,time+=20);
 for(const [x,y,z,cone] of [[0,0,1,.87],[0,0,-1,.4],[.8,-.6,0,.72],[0,-1,0,.9]]){
  field.update(eye,time+=20,{x,y,z},cone);
  const expected=all.filter(p=>{
   const dx=p.x-eye.x,dy=p.y-eye.y,dz=p.z-eye.z,d=Math.hypot(dx,dy,dz);
   return dx*x+dy*y+dz*z>=d*cone-4&&1-smoothstep(d/p.range,.58,1)>.015;
  });
  assert.equal(field.stats.count,expected.length);
  const key=(a,b,c)=>[a,b,c].map(Math.fround).join(',');
  const actual=[];
  for(const p of options.scene.airfieldParts){
   const a=p.instances.array;
   for(let j=0;j<p.count;j++)actual.push(key(a[16*j+12],a[16*j+13],a[16*j+14]));
  }
  assert.deepEqual(actual.sort(),expected.map(p=>key(p.x,p.y,p.z)).sort());
 }
 field.dispose();
 assert.equal(options.scene.airfieldParts.length,0);
});

test('local span cache follows camera excursions, republished roads and retirement',()=>{
 const options={...fixture(30),terrainDetail:true},field=createGroundClutter(options);
 const relief=options.ring.mesh.geometry.userData.relief,eye={x:0,y:3,z:0};
 relief.spans=new Float32Array([195,-45,195,45,9]);
 let n=0;
 function settle(){for(let i=0;i<55;i++)field.update(eye,n+=20);}
 settle();
 eye.x=195;eye.y=26;
 settle();
 assert.ok(field.stats.count>100);
 for(const p of options.scene.airfieldParts){
  const a=p.instances.array;
  for(let i=0;i<p.count;i++){
   if(Math.abs(a[i*16+14])<45)assert.ok(Math.abs(a[i*16+12]-195)>9.89);
  }
 }
 relief.spans=new Float32Array([195,0,195,0,-120]);
 settle();
 assert.equal(field.stats.count,0);
 eye.y=150;
 settle();
 relief.spans=new Float32Array(0);
 eye.y=26;
 settle();
 assert.ok(field.stats.count>100);
 field.dispose();
});
