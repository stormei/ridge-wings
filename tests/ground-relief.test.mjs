import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shapeGround,reliefGrid,uplandStart} from '../src/scenery/terrain/ground-relief.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {createTerrainMorpher} from '../src/scenery/terrain/terrain-morph.js';
import {sampleLodSurfaceHeight} from '../src/scenery/terrain/terrain-clipmap.js';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';

const n=128,stride=n+1;
function grid({site={icao:'ENLB'},x0=-128,z0=-128,colour=[110,133,68,255],step=2,nearby=[]}={}){
 const p=new Float32Array(3*stride*stride);
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  const k=3*(j*stride+i);
  p[k]=x0+step*i;p[k+2]=z0+step*j;
 }
 const photo=new Uint8ClampedArray(256*256*4);
 for(let k=0;k<photo.length;k+=4)photo.set(colour,k);
 const geometry=terrainSurface(p,[],[],[],gridIndices(n));
 geometry.userData.regularTerrainGrid=true;
 geometry.userData.relief=reliefGrid(site,nearby,photo);
 return {mesh:{geometry,visible:true},name:'near',baseHeights:new Float32Array(stride*stride),
  bounds:{minX:x0,maxX:x0+n*step,minZ:z0,maxZ:z0+n*step},segments:n};
}

test('relief moves triangles and normals, preserves survey contact, apron and ring overlap',async()=>{
 const lod=grid(),g=lod.mesh.geometry,update=createTerrainMorpher({workerFactory:()=>null});
 await update.prepare(lod,[lod]);
 const p=g.attributes.position.array,a=BJORLI_RUNWAY.headingDeg*Math.PI/180;
 let low=0,high=0;
 for(let k=0;k<p.length;k+=3){
  const x=p[k],y=p[k+1],z=p[k+2];
  const across=(x-BJORLI_RUNWAY.centerX)*Math.cos(a)+(z-BJORLI_RUNWAY.centerZ)*Math.sin(a);
  if(Math.abs(across)<=9||Math.max(Math.abs(x),Math.abs(z))>=116)assert.equal(y,0);
  low=Math.min(low,y);high=Math.max(high,y);
 }
 assert.ok(low<-.1&&low>-.22&&high>.05&&high<=.1);
 assert.equal(g.boundingBox.min.y,low);
 assert.equal(g.boundingBox.max.y,high);
 assert.ok(g.attributes.normal.array.some(v=>v<-.01));
 assert.equal(sampleLodSurfaceHeight(lod,4,65,true),0);
 assert.notEqual(sampleLodSurfaceHeight(lod,4,65),0);
 assert.ok(lod.baseHeights.every(v=>v===0));
 const apron=grid({x0:96,z0:100});
 update([apron]);
 assert.equal(sampleLodSurfaceHeight(apron,231,233),0);
 update.dispose();
});

test('non-Bjorli terrain follows the world through shifts and protects both arrival and departure strips',async()=>{
 const site={icao:'TEST',runwayM:920,headingDeg:0};
 const update=createTerrainMorpher({workerFactory:()=>null});
 const first=grid({site}),shift=grid({site,x0:-112});
 update([first]);
 await update.prepare(shift,[shift]);
 for(let z=-64;z<=64;z+=4){
  assert.equal(sampleLodSurfaceHeight(first,10,z),0);
  assert.equal(sampleLodSurfaceHeight(first,68,z),sampleLodSurfaceHeight(shift,68,z));
 }
 assert.notEqual(sampleLodSurfaceHeight(shift,68,0),0);
 const arrival=grid({site,nearby:[{site,frame:{x:68,z:0,sx:1}}]});
 await update.prepare(arrival,[arrival]);
 assert.equal(sampleLodSurfaceHeight(arrival,68,0),0);
 update.dispose();
});

test('blue water, bright snow, absent imagery and coarse grids cannot emboss the surface',()=>{
 for(const colour of [[28,66,96,255],[235,245,250,255],[92,116,77,0]]){
  const lod=grid({colour}),g=lod.mesh.geometry;
  g.computeVertexNormals();
  const original={positions:g.attributes.position.array,normals:g.attributes.normal.array};
  const before=original.positions.slice();
  const result=shapeGround(original,{...lod,relief:g.userData.relief});
  assert.deepEqual(result.positions,before);
  assert.equal(shapeGround(original,{...lod,relief:g.userData.relief,segments:10}),original);
 }
});

test('retaining a tile publishes the replacement material mask and contact triangles together',async()=>{
 const update=createTerrainMorpher({workerFactory:()=>null});
 const lod=grid(),current=lod.mesh.geometry;
 await update.prepare(lod,[lod]);
 assert.notEqual(sampleLodSurfaceHeight(lod,4,65),0);
 const replacement=grid({colour:[34,89,135,255]});
 replacement.baseHeights.fill(17);
 await update.prepare(replacement,[lod],current);
 assert.equal(current.userData.relief,replacement.mesh.geometry.userData.relief);
 assert.equal(sampleLodSurfaceHeight(lod,4,65),17);
 assert.equal(sampleLodSurfaceHeight(lod,4,65,true),17);
 assert.equal(current.boundingBox.min.y,17);
 update.dispose();
});

test('contact samples retain both stitched triangle halves after compacting heights',async()=>{
 const lod=grid(),parent=grid({step:4,x0:-256,z0:-256}),update=createTerrainMorpher({workerFactory:()=>null});
 parent.name='middle';
 delete parent.mesh.geometry.userData.relief;
 parent.baseHeights.fill(4);
 const reference=grid();
 delete reference.mesh.geometry.userData.relief;
 for(let i=0;i<stride*stride;i++)reference.baseHeights[i]=lod.baseHeights[i]=Math.sin(i*.27);
 update([parent]);
 await update.prepare(reference,[reference,parent]);
 await update.prepare(lod,[lod,parent]);
 assert.deepEqual(lod.baseHeights,reference.baseHeights);
 for(let i=-126;i<128;i+=6)for(const f of [.2,1.75]){
  const x=i+f,z=i+.9;
  assert.equal(sampleLodSurfaceHeight(lod,x,z,true),sampleLodSurfaceHeight(reference,x,z));
 }
 update.dispose();
});

test('road cuts stop at intersections, preserve land class and clear when a resident grid moves',async()=>{
 const site={icao:'TEST',runwayM:920,headingDeg:0};
 const lod=grid({site,x0:100}),g=lod.mesh.geometry;
 const idx=(x,z)=>((z+128)/2)*stride+(x-100)/2;
 g.attributes.biome.array=new Float32Array(stride*stride).fill(4);
 g.userData.relief.spans=new Float32Array([200,-128,200,128,3,100,0,356,0,3,260,-128,260,128,0,180,60,220,60,-1.25]);
 const update=createTerrainMorpher({workerFactory:()=>null});
 await update.prepare(lod,[lod]);
 const colour=g.attributes.biome.array;
 assert.ok(sampleLodSurfaceHeight(lod,206,40)<-.2);
 assert.equal(sampleLodSurfaceHeight(lod,206,0),0);
 assert.ok(Math.abs(sampleLodSurfaceHeight(lod,206,60))<.1);
 assert.equal(sampleLodSurfaceHeight(lod,206,40,true),0);
 assert.ok(colour.every(value=>(value&7)===4));
 assert.ok(((colour[idx(206,40)]>>3)&255)>80);
 assert.equal(colour[idx(260,40)]>>11,255);
 assert.equal(colour[idx(200,126)],4);
 const previous=g.attributes.biome.version;
 await update.prepare(lod,[lod]);
 assert.equal(g.attributes.biome.version,previous);
 const fresh=grid({site,x0:100});
 fresh.mesh.geometry.attributes.biome.array=new Float32Array(stride*stride).fill(1);
 fresh.mesh.geometry.userData.relief.spans=new Float32Array();
 await update.prepare(fresh,[lod],g);
 assert.ok(g.attributes.biome.array.every(value=>value===1));
 update.dispose();
});

test('photographic margins require continuity and vegetation, and avoid cutting a full ditch',async()=>{
 const lod=grid({site:{icao:'TEST',runwayM:920,headingDeg:0},x0:100}),g=lod.mesh.geometry;
 const {photo}=g.userData.relief;
 for(let row=0;row<256;row++){
  for(let col=98;col<=102;col++)photo.set([110,112,110,255],4*(row*256+col));
  for(let col=160;col<=176;col++)photo.set([51,88,112,255],4*(row*256+col));
 }
 photo.set([110,112,110,255],4*(128*256+70));
 g.userData.relief.spans=new Float32Array();
 g.computeVertexNormals();
 const out=shapeGround({positions:g.attributes.position.array,normals:g.attributes.normal.array},
  {...lod,relief:g.userData.relief});
 const idx=64*stride;
 assert.ok(out.edgeCodes[idx+50]>0&&out.edgeCodes[idx+50]<180);
 assert.equal(out.edgeCodes[idx+35],0);
 assert.ok((out.edgeCodes[idx+79]>>8)>0);
 assert.ok(Math.abs(out.positions[(idx+54)*3+1])<.18);
});

test('survey clipping respects departure coordinates and the E136 paved width on arrival',async()=>{
 const {mappedMargins}=await import('../src/scenery/terrain/mapped-margins.js');
 const pos=new Float32Array([-300,0,-770,300,0,-170]);
 const site={enlb:true,x:0,z:0,sx:1};
 const spans=mappedMargins([site],pos);
 const radii=spans.filter((_,i)=>i%5===4);
 assert.ok(radii.includes(4)&&radii.includes(0)&&radii.some(x=>x<0));
 assert.equal(mappedMargins([{...site,enlb:false}],pos).length,0);
 const shift={...site,x:4200,z:1700};
 assert.equal(mappedMargins([shift],pos).length,0);
 const moved=mappedMargins([shift],new Float32Array([3900,0,930,4500,0,1530]));
 assert.equal(moved.length,spans.length);
 for(let i=0;i<moved.length;i++){
  const expected=spans[i]+[4200,1700,4200,1700,0][i%5];
  assert.ok(Math.abs(moved[i]-expected)<.001);
 }
});

// The feature flag keeps the original profile available for matched replays.
function sculpt(options,landform=true,spans=new Float32Array()){
 const lod=grid(options),g=lod.mesh.geometry;
 Object.assign(g.userData.relief,{landform,spans});
 if(options.height)lod.baseHeights.fill(options.height);
 if(options.grade){
  for(let i=0;i<lod.baseHeights.length;i++){
   const x=g.attributes.position.array[3*i];
   lod.baseHeights[i]=x*options.grade+Math.cos(x*.14);
  }
 }
 const update=createTerrainMorpher({workerFactory:()=>null});
 update([lod]);update.dispose();
 return lod;
}

test('new landforms resolve hollows and crests across photographic sites and mesh pitches',()=>{
 const site={icao:'TEST',runwayM:920,headingDeg:0};
 for(const step of [1,2,6]){
  const options={site,x0:200,step};
  const before=sculpt(options,false),after=sculpt(options);
  const a=after.mesh.geometry.attributes.position.array,b=before.mesh.geometry.attributes.position.array;
  let oldPower=0,power=0,min=0,max=0;
  for(let i=1;i<a.length;i+=3){
   assert.ok(Number.isFinite(a[i]));
   oldPower+=b[i]**2;power+=a[i]**2;
   min=Math.min(min,a[i]);max=Math.max(max,a[i]);
  }
  assert.ok(power>4*oldPower);
  assert.ok(min<-.12&&min>-.95&&max>.12&&max<.95);
  assert.deepEqual(after.mesh.geometry.userData.contactHeights,after.baseHeights);
  assert.deepEqual(after.mesh.geometry.index.array,before.mesh.geometry.index.array);
 }
});

test('dry heath develops fractured ribs above the local treeline and preserves snow, roads and water',()=>{
 const site={icao:'ENLB',lat:62.235,elevationM:583,treelineM:1080};
 const options={site,x0:-1128,z0:4772,colour:[147,112,82,255],height:650};
 const spans=new Float32Array([-1000,4772,-1000,5028,4,-950,4772,-950,5028,0]);
 const high=sculpt(options,true,spans);
 const low=sculpt({...options,height:120},true,spans);
 const relief=lod=>lod.mesh.geometry.attributes.position.array.filter((_,i)=>i%3===1)
  .map((v,i)=>v-lod.baseHeights[i]);
 const heights=relief(high);
 assert.ok(heights.every(v=>Math.abs(v)<2.2));
 assert.ok(heights.filter(v=>Math.abs(v)>.45).length>1800);
 assert.ok(Math.max(...heights)>1.2&&Math.min(...heights)<-1.1);
 assert.ok(Math.max(...relief(low))<.4);
 assert.equal(sampleLodSurfaceHeight(high,-1000,4900),650);
 assert.equal(sampleLodSurfaceHeight(high,-950,4900),650);
 assert.deepEqual(high.mesh.geometry.userData.contactHeights,high.baseHeights);
 for(const colour of [[230,230,230,255],[64,84,98,255]]){
  assert.ok(relief(sculpt({...options,colour})).every(v=>v===0));
 }
 assert.ok(uplandStart(47)>uplandStart(62));
 assert.equal(uplandStart(site.lat,site.treelineM),940);
});

test('rock shoulders stay fixed after a shift, with untouched seam and contact heights',()=>{
 const options={site:{icao:'TEST',runwayM:920,headingDeg:0},x0:200,colour:[127,112,90,255],grade:1};
 const first=sculpt(options),next=sculpt({...options,x0:216});
 let max=0;
 for(let z=-128;z<=128;z+=2)for(let x=200;x<=456;x+=2){
  const y=sampleLodSurfaceHeight(first,x,z),base=sampleLodSurfaceHeight(first,x,z,true);
  const edge=Math.min(x-200,456-x,128-Math.abs(z));
  if(edge<=12)assert.equal(y,base);
  if(edge>50)assert.equal(y,sampleLodSurfaceHeight(next,x,z));
  max=Math.max(max,Math.abs(y-base));
 }
 assert.ok(max>.34&&max<1.8);
});

test('landform masks preserve runways, apron, structures, road junctions, banks and missing coverage',()=>{
 const strip=sculpt({}),prior=sculpt({},false),apron=sculpt({x0:96,z0:100});
 const a=BJORLI_RUNWAY.headingDeg*Math.PI/180;
 for(let s=-95;s<=95;s+=2){
  const x=BJORLI_RUNWAY.centerX+s*Math.sin(a),z=BJORLI_RUNWAY.centerZ-s*Math.cos(a);
  assert.equal(sampleLodSurfaceHeight(strip,x,z),0);
  const u=x+18*Math.cos(a),v=z+18*Math.sin(a);
  assert.equal(sampleLodSurfaceHeight(strip,u,v),sampleLodSurfaceHeight(prior,u,v));
 }
 assert.equal(sampleLodSurfaceHeight(apron,231,233),0);
 const options={site:{icao:'TEST',runwayM:920,headingDeg:0},x0:100};
 const spans=new Float32Array([200,-128,200,128,3,100,0,356,0,3,260,-128,260,128,0,
  180,60,220,60,-1.25,206,-60,206,-60,-10]);
 const lod=sculpt(options,true,spans);
 for(const [x,z] of [[200,24],[206,0],[260,40],[206,60],[206,-60],[208,-54]]){
  assert.equal(sampleLodSurfaceHeight(lod,x,z),0);
 }
 assert.ok(sampleLodSurfaceHeight(lod,206,40)<-.15);
 for(const colour of [[28,66,96,255],[235,245,250,255],[92,116,77,0]]){
  const g=sculpt({...options,colour}).mesh.geometry;
  assert.ok(g.attributes.position.array.every((v,k)=>k%3!==1||v===0));
 }
});

test('building setbacks reach grids whose bounds exclude the building centre',async()=>{
 const {mappedMargins}=await import('../src/scenery/terrain/mapped-margins.js');
 const {BJORLI_VEGETATION_EXCLUSIONS}=await import('../src/scenery/bjorli/bjorli-vegetation-exclusions.js');
 const [x,z,r]=BJORLI_VEGETATION_EXCLUSIONS.buildings.find(b=>b[2]>40);
 const strip={enlb:true,x:0,z:0,sx:1};
 const bounds=new Float32Array([x+35,0,z-10,x+60,0,z+10]);
 for(const enabled of [true,false]){
  const spans=mappedMargins([strip],bounds,enabled);
  const found=spans.some((a,i)=>i%5===0&&a===Math.fround(x)&&spans[i+1]===Math.fround(z)&&spans[i+4]===Math.fround(-r));
  assert.equal(found,enabled);
 }
});

test('landform codes coexist with both margin bytes and disappear on a retained baseline grid',async()=>{
 const update=createTerrainMorpher({workerFactory:()=>null});
 function replacement(landform){
  const lod=grid({site:{icao:'TEST',runwayM:920,headingDeg:0},x0:100});
  const g=lod.mesh.geometry;
  g.attributes.biome.array=new Float32Array(stride*stride).fill(5);
  Object.assign(g.userData.relief,{landform,spans:new Float32Array([200,-128,200,128,3,260,-128,260,128,0])});
  return lod;
 }
 const lod=replacement(true),current=lod.mesh.geometry;
 await update.prepare(lod,[lod]);
 const values=current.attributes.biome.array;
 const idx=x=>64*stride+(x-100)/2;
 assert.ok(values.every(v=>Number.isInteger(v)&&v<2**24&&(v&7)===5));
 assert.ok(values.some(v=>(v>>19)>16));
 assert.ok(values.some(v=>(v>>19)>0&&(v>>19)<16));
 assert.ok(((values[idx(206)]>>3)&255)>80);
 assert.equal((values[idx(260)]>>11)&255,255);
 assert.equal(values[idx(260)]>>19,0);
 assert.ok(values.some(v=>(v>>19)>0&&((v>>11)&255)>0));
 await update.prepare(replacement(false),[lod],current);
 const baseline=current.attributes.biome.array;
 assert.ok(baseline.every((v,i)=>v===(values[i]&0x7ffff)));
 assert.deepEqual(current.userData.contactHeights,lod.baseHeights);
 update.dispose();
});

test('upland fragments follow visible shoulders and do not occupy surveyed corridors',async()=>{
 const {fractureFans,createFractureFans}=await import('../src/scenery/bjorli/rock-field.js');
 const {FlightWorld}=await import('../src/rendering/babylon/flight-world.js');
 const site={icao:'TEST',lat:62,elevationM:580,runwayM:600,headingDeg:0};
 const options={site,x0:-1128,z0:4772,colour:[147,112,82,255],height:680};
 const high=sculpt(options,true,new Float32Array([-1000,4772,-1000,5028,4]));
 const stones=fractureFans(high,-72,350);
 assert.ok(stones.length>100);
 assert.deepEqual(stones,fractureFans(high,-72,350));
 for(const b of stones){
  assert.equal(b.y,sampleLodSurfaceHeight(high,b.x,b.z));
  assert.ok(Math.abs(b.x+1000)>4);
 }
 assert.deepEqual(fractureFans(sculpt({...options,height:60}),-72,350),[]);
 const scene=new FlightWorld(0,0);
 const field=createFractureFans(scene,high,null);
 const mesh=scene.airfieldParts[0];
 field.update({x:-1000,z:4900,y:690});
 assert.ok(mesh.visible&&mesh.count>10&&mesh.count*16<=mesh.instances.array.length);
 assert.ok(mesh.instances.array.every(Number.isFinite));
 field.update({x:-1000,z:4900,y:1000});
 assert.equal(mesh.visible,false);
 field.dispose();
});
