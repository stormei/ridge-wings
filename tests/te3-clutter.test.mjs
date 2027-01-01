import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {clutterCell,createGroundClutter} from '../src/scenery/terrain/ground-clutter.js';
import {adaptiveGrid} from '../src/scenery/terrain/terrain-adaptive.js';
import {reliefGrid} from '../src/scenery/terrain/ground-relief.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';
import {meadow,fern} from '../src/scenery/terrain/clutter-templates.js';

function fixture(){
 const photo=new Uint8Array(256*256*4);
 for(let k=0;k<photo.length;k+=4)photo.set([98,132,75,255],k);
 const array=new Float32Array(3*129*129);
 for(let j=0;j<=128;j++)for(let i=0;i<=128;i++){
  const x=i*10-640,z=j*10-640;
  array.set([x,.12*x-.08*z,z],3*(j*129+i));
 }
 const userData={relief:{photo,strips:[],upland:700},adaptive:adaptiveGrid(array,128)};
 const ring={segments:128,bounds:{minX:-640,maxX:640,minZ:-640,maxZ:640},
  mesh:{geometry:{attributes:{position:{array}},userData},visible:true}};
 return {scene:new FlightWorld(0,0),ring,scans:{color:{value:null},gravel:{value:null}},
  cover:()=>10,terrainM3:true,terrainDetail:true};
}
function cluster(options,x=0,z=0){
 const out=[];
 for(let j=z-4;j<z+4;j++)for(let i=x-4;i<x+4;i++){
  const group=clutterCell(options,i,j);
  assert.ok(group.length<=18);
  out.push(...group);
 }
 return out;
}
test('folded plants share buried roots, retain nonzero normals and fit the original meshes',()=>{
 for(const [template,roots,triangles,vertices] of [[meadow,6,68,148],[fern,1,55,90]]){
  const geometry=template(),p=geometry.attributes.position.array,n=geometry.attributes.normal.array;
  assert.ok(geometry.index.array.length<=3*triangles&&p.length<3*vertices);
  assert.equal(p.filter((v,i)=>i%3===1&&v<0).length,roots);
  for(let i=0;i<n.length;i+=3)assert.ok(Math.hypot(n[i],n[i+1],n[i+2])>.9);
 }
});
test('meadow and woodland grow consistently on adaptive slopes and feather into M2',()=>{
 const options=fixture(),plants=cluster(options);
 assert.deepEqual(cluster(options),plants);
 assert.ok(plants.some(p=>p.type==='fern'));
 assert.ok(plants.some(p=>p.type==='meadow'&&p.range>53));
 for(const {x,y,z,c,s,tx,tz} of plants){
  assert.ok(Math.abs(y-(.12*x-.08*z))<1e-5);
  assert.ok(Math.abs(tx-(.12*c-.08*s))<1e-5);
  assert.ok(Math.abs(tz-(-.12*s-.08*c))<1e-5);
 }
 options.cover=()=>30;
 const margin=cluster(options,47,10);
 assert.ok(margin.some(p=>p.type==='meadow'));
 assert.ok(margin.some(p=>p.type==='herb'));
 assert.ok(margin.every(p=>p.type!=='meadow'||Math.abs(p.x)<500));
 assert.deepEqual(cluster(options,55,10),cluster({...options,terrainM3:false},55,10));
});
test('new plants avoid runway, water, roads, buildings and missing samples',()=>{
 const options=fixture(),relief=options.ring.mesh.geometry.userData.relief;
 const {centerX,centerZ,headingDeg,widthM}=BJORLI_RUNWAY,a=headingDeg*Math.PI/180;
 relief.strips=reliefGrid({icao:'ENLB'},[],relief.photo).strips;
 relief.spans=[-70,20,70,20,4,-17,-17,-17,-17,-9];
 const items=cluster(options);
 assert.ok(items.length>100);
 for(const {x,z} of items){
  assert.ok(Math.abs((x-centerX)*Math.cos(a)+(z-centerZ)*Math.sin(a))>widthM/2+2);
  assert.ok(Math.abs(z-20)>4.8&&Math.hypot(x+17,z+17)>9.8);
 }
 for(const code of [50,70,80,95])assert.deepEqual(cluster({...options,cover:()=>code}),[]);
 for(let z=-49;z<=49;z+=3)for(let x=-49;x<=49;x+=3){
  for(const p of clutterCell(options,x,z)){
   if(p.type==='meadow'||p.type==='fern')assert.ok(!(channelAt(p.x,p.z)?.bank>-1.25));
  }
 }
 relief.photo.fill(0);
 assert.deepEqual(cluster(options),[]);
});
test('M3 retains the old total instance budget and stops uploading when settled',t=>{
 const options=fixture(),original=globalThis.location;
 t.after(()=>{if(original)globalThis.location=original;else delete globalThis.location;});
 globalThis.location={search:'?location=bjorli&terrainV2=1&terrainM2=1&terrainM3=1'};
 const field=createGroundClutter(options),parts=options.scene.airfieldParts;
 assert.equal(parts.length,5);
 assert.ok(parts.reduce((n,p)=>n+p.instances.array.length/16,0)<=3*19*19*18);
 const eye={x:0,y:2,z:0};
 for(let k=0;k<60;k++)field.update(eye,k*20);
 assert.ok(field.stats.meadow>0&&field.stats.fern>0);
 assert.equal(field.stats.herb,field.stats.fern+field.stats.meadow);
 for(const p of parts){
  assert.ok(p.count*16<=p.instances.array.length);
  assert.ok(p.geometry.attributes.normal.array.every(Number.isFinite));
  const version=p.instances.version;
  field.update(eye,1220);
  assert.equal(p.instances.version,version);
 }
 field.update({...eye,y:145},1240);
 assert.equal(field.stats.count,0);
 assert.equal(field.stats.meadow+field.stats.fern,0);
 field.dispose();
});
