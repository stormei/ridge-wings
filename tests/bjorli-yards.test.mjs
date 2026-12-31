import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {BJORLI_VEGETATION_EXCLUSIONS as map} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import {BJORLI_RUNWAY as runway} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {yardPixel,atlasSize} from '../src/scenery/bjorli/yard-map.js';
import {createHabitat,STRIDE} from '../src/scenery/vegetation/habitat.js';
import {facilityModel} from '../src/scenery/bjorli/facility-glb.js';

const raster=inflateSync(readFileSync('public/terrain/bjorli-yards.bin'));
const mask=(x,z)=>{
 const k=yardPixel(raster,x,z);
 return k?raster.subarray(k,k+4):Buffer.alloc(4);
};

test('yard raster spans the local survey and leaves the airfield clear',()=>{
 assert.equal(raster.length,atlasSize**2*4);
 let plots=0,shaded=0;
 for(const [x,z] of map.structures){
  if(Math.max(Math.abs(x),Math.abs(z))>=5000)continue;
  plots++;
  const p=mask(x,z);
  if(p[2]>130)shaded++;
 }
 assert.equal(plots,2271);
 assert.ok(shaded>2250,shaded);
 const a=runway.headingDeg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 for(let u=-460;u<=460;u+=2)for(let v=-44;v<=44;v+=2){
  assert.ok(mask(runway.centerX+u*s+v*c,runway.centerZ-u*c+v*s).every(b=>!b));
 }
 assert.ok(mask(230,233).every(b=>!b));
 assert.equal(yardPixel(raster,5000,-3401),0);
});

test('adjacent one-metre samples agree with atlas gutters across page boundaries',()=>{
 let count=0;
 for(let x=-4864;x<=4864;x+=128)for(let z=-4997;z<4997;z+=9){
  const left=yardPixel(raster,x-1,z),right=yardPixel(raster,x,z);
  if(!left||!right)continue;
  assert.deepEqual(raster.subarray(left+4,left+8),mask(x,z));
  assert.deepEqual(raster.subarray(right-4,right),mask(x-1,z));
  count++;
 }
 assert.ok(count>4000);
});

test('garden shrubs can refine built-up land without seeding drives or water',()=>{
 function sample(extra){
  const h=createHabitat({location:{icao:'ENLB',lat:62.235,elevationM:583},yards:raster,settings:{},
   sampleLandClass:()=>6,worldCover:()=>50,sampleHeight:()=>8,forestRealism:true,...extra});
  const out=new Float32Array(STRIDE);
  let accepted=0;
  for(let z=-3390;z<-3200;z++)for(let x=-2100;x<-1910;x++){
   if(!h.plant(out,0,x,z,(x*7349+z)>>>0,.13)){
    const [drive,,shadow,margin]=mask(x,z);
    assert.ok(drive<=40&&shadow<=16&&margin>73);
    assert.ok(out[3]>0&&out[3]<12);
    accepted++;
   }
  }
  return accepted;
 }
 assert.ok(sample({})>10);
 assert.equal(sample({isWater:()=>true}),0);
 assert.equal(sample({isExcluded:()=>true}),0);
});

test('Blender landmarks use opaque glass with a separate finish and baked vertex shading',async()=>{
 for(const id of ['station','bjorliheimen']){
  const bytes=readFileSync('assets/source/bjorli/'+id+'.glb');
  const root=await facilityModel(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
  assert.equal(root.children.length,5);
  const glass=root.children.find(m=>m.material.userData.bjorliGlass);
  assert.ok(glass.material.roughness<.2);
  for(const m of root.children){
   const {position,color}=m.geometry.attributes;
   assert.equal(position.count,color.count);
   assert.ok(color.array.every(v=>v>=0&&v<=1));
   assert.ok(m.material.vertexColors);
   assert.ok(color.array.some(v=>v!==color.array[0]));
  }
  root.dispose();
 }
});

test('combined terrain atlas preserves the yard directory and both land-mask resolutions',async()=>{
 const {packLandMask,pitch,reserve}=await import('../src/scenery/bjorli/yard-map.js');
 for(let z=0;z<80;z++)for(let x=0;x<80;x++){
  const offset=(z*atlasSize+x)*4;
  assert.ok(Math.min(raster[offset],raster[offset+1])*pitch<atlasSize-reserve*pitch);
 }
 for(const width of [1024,2048]){
  const data=new Uint8Array(width*width*4);
  data[0]=101;data[data.length-1]=127;
  packLandMask(raster,{image:{width,data}});
  assert.equal(raster[4*(atlasSize-width)*(atlasSize+1)],101);
  assert.equal(raster.at(-1),127);
 }
});

test('split rails and stones align with their resident settlement tile and follow terrain',async()=>{
 const {yardEdges}=await import('../src/scenery/bjorli/yard-edges.js');
 const {alignBuildings}=await import('../src/scenery/buildings.js');
 let runs=0,vertices=0;
 for(let i=-3;i<=2;i++)for(let j=-3;j<=2;j++){
  const edges=yardEdges(raster,i+'_'+j,()=>0,2000);
  if(!edges)continue;
  const {geometry,ranges}=edges;
  runs+=ranges.length;
  const {position:p,color}=geometry.attributes;
  vertices+=p.count;
  assert.equal(p.count,color.count);
  assert.equal(ranges[0].start,0);
  assert.equal(ranges.at(-1).end,p.count);
  const initial=p.array.slice();
  assert.ok(alignBuildings(geometry,ranges,()=>3,.04));
  for(let k=0;k<p.count;k++){
   assert.ok(Math.abs(p.getY(k)-initial[3*k+1]-3)<1e-5);
   assert.ok(Math.abs(p.getX(k)-(i+.5)*2000)<1050&&Math.abs(p.getZ(k)-(j+.5)*2000)<1050);
  }
  geometry.dispose();
 }
 assert.ok(runs>250&&vertices>50000);
});

test('garden exceptions never occupy the centres of roads or surveyed buildings',()=>{
 for(const [x,z,u,v] of map.roads){
  for(const t of [0,.5,1]){
   const sample=mask(x+(u-x)*t,z+(v-z)*t);
   assert.equal(sample[3],0);
  }
 }
 for(const [x,z] of map.structures)assert.equal(mask(x,z)[3],0);
});

test('rounded bends keep both shoulders and car positions continuous across the way node',async()=>{
 const {roadNetwork}=await import('../src/scenery/norwegian-roads.js');
 const {roadBends}=await import('../src/scenery/bjorli/road-bends.js');
 const {visitCars}=await import('../src/scenery/road-traffic.js');
 const a=[980,1000,1000,1000,4.8,0,0,10,0,0,.4142];
 const b=[1000,1000,1020,1020,4.8,0,20,10,0,.4142,0];
 const g=roadNetwork([a,b]);
 g.align((x,z)=>(x+z)*.01);
 const p=g.surface.attributes.position,k=g.lanes[1].first;
 for(let i=0;i<2;i++)for(const coord of ['getX','getY','getZ']){
  assert.equal(p[coord](k+i),p[coord](k+i-2));
 }
 const cx=(p.getX(k)+p.getX(k+1))*.5,cz=(p.getZ(k)+p.getZ(k+1))*.5;
 assert.ok(cx<999.9&&cz>1000.5&&Math.hypot(cx-1000,cz-1000)<=1.101);
 const car=t=>{
  const cars=[];
  visitCars(g,{x:1000,z:1000},t,(...args)=>cars.push(args));
  assert.equal(cars.length,1);
  return cars[0];
 };
 const before=car(1.999),after=car(2.001);
 assert.ok(Math.hypot(before[0]-after[0],before[2]-after[2])<.04);
 // Neither a single edge at a tile seam nor a three-way junction may move.
 assert.equal(roadBends([a]).size,0);
 const drive=[1000,1000,1000,960,3,1,0,0,2,0,0];
 const junction=roadBends([a,b,drive]);
 assert.deepEqual([...junction.keys()],[drive]);
 assert.equal(junction.get(drive).entryWidth,4.8);
 const mouth=roadNetwork([drive],null,junction);
 mouth.align(()=>0);
 const q=mouth.surface.attributes.position;
 assert.ok(Math.abs(q.getX(1)-q.getX(0))>5&&q.getY(0)<.15);
 assert.ok(Math.abs(q.getX(q.count-1)-q.getX(q.count-2))===3);
 assert.equal(roadBends([a,[...b,[1000,1000,1020,1020,20,28]]]).size,0);
});

test('station and hotel enter the sun depth pass, refit, and retire with their tiles',async()=>{
 const {createPriorityLandmarks}=await import('../src/scenery/bjorli/priority-landmarks.js');
 const {plane}=await import('../src/scenery/airfield/ground.js');
 const {packSceneryCasters}=await import('../src/rendering/babylon/scenery-shadows.js');
 for(const [name,x,z] of [['station',-2272,-2624],['bjorliheimen',-1511,-1904]]){
  const ring={mesh:{visible:true,id:1,geometry:plane(1,1)},segments:1,
   bounds:{minX:x-12,maxX:x+12,minZ:z-12,maxZ:z+12}};
  const scene={},layer=createPriorityLandmarks(scene,[ring]);
  layer.update({x,z},0);
  const root=scene.airfieldParts.find(p=>p.userData.sceneryShadowRevision);
  assert.ok(root.children.some(p=>p.name==='ENLB '+name&&p.castShadow&&p.receiveShadow));
  const pack=()=>packSceneryCasters([root],{x,y:10,z});
  const depth=pack();
  assert.ok(depth.positions.length>1000);
  const revision=root.userData.sceneryShadowRevision;
  const p=ring.mesh.geometry.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+4);
  p.needsUpdate=true;
  layer.update({x,z},500);
  assert.ok(root.userData.sceneryShadowRevision>revision);
  assert.ok(Math.abs(pack().positions[1]-depth.positions[1]-4)<1e-4);
  layer.update({x:50000,z:90000},1000);
  assert.equal(pack().count,0);
  layer.dispose();
  assert.equal(scene.airfieldParts.length,0);
 }
});

test('both shoulder strips face up at every rounded M25 bend in the square',async t=>{
 const {roadNetwork}=await import('../src/scenery/norwegian-roads.js');
 const {roadBends}=await import('../src/scenery/bjorli/road-bends.js');
 const {gunzipSync}=await import('node:zlib');
 const root='public/scenery/m25/';
 const {tiles}=JSON.parse(readFileSync(root+'manifest.json'));
 let arcs=0,triangles=0,segments=0;
 for(let i=-3;i<3;i++)for(let j=-3;j<3;j++){
  const id=i+'_'+j;
  if(!tiles[id])continue;
  const {roads}=JSON.parse(gunzipSync(readFileSync(root+id+'.json.gz')));
  const bends=roadBends(roads);
  for(const [road,bend] of bends){
   if(bend.start)arcs++;
   segments++;
   const {surface}=roadNetwork([road],null,bends);
   const p=surface.attributes.position,a=surface.index.array;
   for(let i=0;i<a.length;i+=3){
    const l=a[i],m=a[i+1],n=a[i+2];
    const y=(p.getZ(m)-p.getZ(l))*(p.getX(n)-p.getX(l))-
     (p.getX(m)-p.getX(l))*(p.getZ(n)-p.getZ(l));
    assert.ok(y>0,'Folded road near '+id+' segment '+road[8]);
    triangles++;
   }
   surface.dispose();
  }
 }
 t.diagnostic(JSON.stringify({arcs,segments,triangles}));
 assert.ok(arcs>4000&&triangles>100000);
});
