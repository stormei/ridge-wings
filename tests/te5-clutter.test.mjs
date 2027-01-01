import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {createGroundClutter,clutterCell} from '../src/scenery/terrain/ground-clutter.js';
import {hayfield,woodland} from '../src/scenery/terrain/clutter-templates.js';

function fixture(){
 const photo=new Uint8Array(256*256*4);
 for(let i=0;i<photo.length;i+=4)photo.set([92,121,66,255],i);
 const array=new Float32Array(3*129*129);
 for(let j=0;j<=128;j++)for(let i=0;i<=128;i++){
  const x=i*10-640,z=j*10-640;
  array.set([x,.12*x-.08*z,z],3*(j*129+i));
 }
 const userData={relief:{photo,strips:[],upland:700}};
 const ring={segments:128,bounds:{minX:-640,maxX:640,minZ:-640,maxZ:640},
  mesh:{geometry:{attributes:{position:{array}},userData},visible:true}};
 return {scene:new FlightWorld(0,0),ring,scans:{color:{value:null},gravel:{value:null}},
  cover:()=>30,terrainM3:true,terrainM5:true,terrainDetail:true};
}

test('layered grass and fern litter lower base mesh cost without invalid triangles',()=>{
 for(const [template,limit] of [[hayfield,57],[woodland,55]]){
  const g=template(),p=g.attributes.position.array,n=g.attributes.normal.array,idx=g.index.array;
  assert.ok(idx.length<=limit*3);
  for(let i=0;i<n.length;i+=3)assert.ok(Math.hypot(n[i],n[i+1],n[i+2])>.99);
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
   const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
   assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-6);
  }
 }
});

test('short layer respects the same seed, habitat, masks and regional boundary as taller plants',()=>{
 const base=fixture();
 function plants(options,x=0){
  const rows=[];
  for(let i=x-4;i<x+4;i++)for(let j=-4;j<4;j++)rows.push(...clutterCell(options,i,j));
  return rows;
 }
 const field=plants(base),low=p=>p.basalRange>0;
 assert.deepEqual(field,plants(base));
 assert.ok(field.filter(low).length>field.length*.3);
 assert.ok(field.filter(low).every(p=>p.type==='meadow'&&p.basalRange<=29));
 assert.ok(!plants({...base,cover:()=>10}).some(low));
 assert.ok(!plants(base,56).some(low));
 assert.ok(plants({...base,materialRadius:5000},56).some(low));
 assert.ok(!plants({...base,terrainM5:false}).some(low));
 assert.ok(!plants({...base,excluded:()=>true}).length);
});

test('five metre pass reuses the herb stream with a slope-correct short layer and bounded residency',t=>{
 const original=globalThis.location;
 t.after(()=>{if(original)globalThis.location=original;else delete globalThis.location;});
 const query='?location=bjorli&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1';
 const counts=[];
 for(const m5 of [0,1]){
  globalThis.location={search:query+'&terrainM5='+m5};
  const options=fixture(),field=createGroundClutter(options),parts=options.scene.airfieldParts;
  const eye={x:0,y:5,z:0},forward={x:0,y:-.2,z:Math.sqrt(.96)};
  for(let i=0;i<60;i++)field.update(eye,20*i,forward,.73);
  assert.equal(parts.length,5);
  assert.ok(parts.reduce((n,p)=>n+p.instances.array.length/16,0)<=3*19*19*18);
  assert.ok(parts.every(p=>p.count*16<=p.instances.array.length));
  const low=parts.find(p=>p.name==='GROUND_HERB');
  const tris=parts.reduce((n,p)=>n+p.count*p.geometry.index.count/3,0);
  counts.push({m5,instances:field.stats.count,short:low.count,triangles:tris});
  assert.equal(low.count>0,!!m5);
  const m=low.instances.array;
  for(let i=0;i<low.count*16;i+=16){
   for(const j of [i,i+8,i+12])assert.ok(Math.abs(m[j+1]-(.12*m[j]-.08*m[j+2]))<1e-5);
  }
  field.update({...eye,y:32},1240,forward,.73);
  assert.equal(low.count,0);
  assert.equal(field.stats.meadow>0,true);
  field.dispose();
  assert.equal(parts.length,0);
 }
 t.diagnostic(JSON.stringify(counts));
 assert.ok(counts[1].triangles<=counts[0].triangles);
});

test('rare broken stumps share deadfall slots, follow the slope and leave satellite branches down',t=>{
 const original=globalThis.location;
 t.after(()=>{if(original)globalThis.location=original;else delete globalThis.location;});
 globalThis.location={search:'?location=bjorli&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1&terrainM5=1'};
 const options=fixture();
 options.cover=()=>10;
 const wood=[];
 for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
  const items=clutterCell(options,i,j);
  const control=clutterCell({...options,terrainM5:false},i,j);
  assert.deepEqual(items.map(p=>[p.type,p.x,p.y,p.z]),control.map(p=>[p.type,p.x,p.y,p.z]));
  assert.ok(!control.some(p=>p.stump));
  wood.push(...items.filter(p=>p.type==='wood'));
 }
 const n=wood.filter(p=>p.stump).length;
 assert.ok(n>0&&n<wood.length*.2);
 const field=createGroundClutter(options),parts=options.scene.airfieldParts;
 const part=parts.find(p=>p.name==='GROUND_WOOD'),m=part.instances.array;
 const vertices=part.geometry.attributes.position.array;
 let now=0;
 for(const x of [0,62,0]){
  for(let k=0;k<60;k++)field.update({x,y:5+.12*x,z:0},now+=20);
  let upright=0;
  for(let i=0;i<part.count*16;i+=16){
   if(m[i+1]<0&&m[i]===0&&m[i+2]===0){
    upright++;
    assert.ok(-m[i+1]*(m[i+4]*m[i+10]-m[i+6]*m[i+8])>0);
    const levels=[];
    for(let j=0;j<vertices.length;j+=3){
     let d=m[i+13]-.12*m[i+12]+.08*m[i+14];
     for(let k=0;k<3;k++){
      const u=i+4*k;
      d+=vertices[j+k]*(m[u+1]-.12*m[u]+.08*m[u+2]);
     }
     levels.push(d);
    }
    assert.ok(Math.min(...levels)<0&&Math.max(...levels)>0&&Math.max(...levels)<.5);
   }else{
    assert.equal(m[i+4],0);
    assert.equal(m[i+6],0);
    assert.ok(m[i+5]>0);
   }
  }
  assert.ok(upright>0&&upright<part.count);
 }
 assert.equal(parts.length,5);
 field.dispose();
});
