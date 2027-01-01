import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bakeLandscape,vergeProfile} from '../scripts/m84-geometry.mjs';
import {loadGeometry,prepareGeometry,landscapePath,landscapeDigest} from '../src/scenery/bjorli/te2-geometry.js';
import {BJORLI_RUNWAY as runway} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {airfieldPoint,bjorliApronTerrainHeight} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';
import {swaleCentre} from '../src/scenery/terrain/drainage.js';
import {shapeGround} from '../src/scenery/terrain/ground-relief.js';
import {roadProfile} from '../src/scenery/terrain/m84-profiles.js';

test('pinned reconstruction preserves existing water, woodland, apron and mapped footprints',async t=>{
 const {prior,offsets,inputs,manifest,packed}=bakeLandscape();
 assert.equal(manifest.geometry.sha256,landscapeDigest);
 const field=await loadGeometry(path=>{
  assert.equal(path,landscapePath);
  return new Response(packed);
 },undefined,true);
 assert.equal(field.byteLength,2032128);
 const fixed=i=>assert.equal(offsets[i],prior[i]);
 let count=0,substantial=0;
 for(let j=0;j<offsets.length;j++){
  const x=j%1000-499.5,z=Math.floor(j/1000)-499.5,k=j*4;
  if(inputs.masks[k]||inputs.masks[k+2]||inputs.masks[k+3]||
     channelAt(x,z)?.bank>-14||bjorliApronTerrainHeight(x,z,1)<1)fixed(j);
  const difference=Math.abs(offsets[j]-prior[j]);
  if(difference>.005)count++;
  if(difference>.08)substantial++;
 }
 for(let u=0;u<=350;u++)for(let v=17;v<=67;v++){
  const {x,z}=airfieldPoint(u,v);
  fixed(Math.floor(z+500)*1000+Math.floor(x+500));
 }
 assert.ok(count>120000&&substantial>60000);
 const a=runway.headingDeg*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
 function strip(u,v){
  const x=runway.centerX+u*s-v*c,z=runway.centerZ-u*c-v*s;
  return Math.floor(z+500)*1000+Math.floor(x+500);
 }
 let lip=0,bed=0,shoulder=0,collector=0;
 for(let u=-425;u<=425;u++){
  for(let v=-8;v<=8;v++)fixed(strip(u,v));
  if(Math.abs(u)>=320)continue;
  const d=swaleCentre(u,1);
  shoulder+=offsets[strip(u,12.75)];
  collector+=offsets[strip(u,17)];
  lip+=offsets[strip(u,d+4.75)];
  bed+=offsets[strip(u,d)];
 }
 assert.ok((lip-bed)/639>.9);
 assert.ok((shoulder-collector)/639>.2);
 t.diagnostic(JSON.stringify({count,substantial,meanBankToBed:(lip-bed)/639,meanShoulderToCollector:(shoulder-collector)/639}));
});

test('M84 loader chooses one immutable revision and keeps M2 fallback',async t=>{
 t.mock.method(console,'warn',()=>{});
 const calls=[];
 const load=async(fetch,signal,m84)=>{
  calls.push(!!m84);
  if(m84)throw Error('unavailable');
  return new Int16Array([123]);
 };
 const slot=prepareGeometry(load,true);
 await slot.ready;
 assert.equal(slot.state,'ready');
 assert.equal(slot.variant,'m2');
 assert.deepEqual(calls,[true,false]);
 assert.equal(slot.field[0],123);
 slot.dispose();
 const trial=prepareGeometry(async()=>new Int16Array([456]),true);
 await trial.ready;
 assert.equal(trial.state,'ready');
 assert.equal(trial.variant,'m84');
 trial.dispose();
 assert.equal(trial.field,null);
});

test('drainage tracks the actual swale, reduces existing cuts and leaves apron crossing clear',()=>{
 assert.ok(vergeProfile(0,swaleCentre(0,1),0,0)<-.7);
 assert.equal(Math.abs(vergeProfile(300,-swaleCentre(300,-1),0,0)),0);
 assert.ok(roadProfile(5.2,0,0,0,0)<-.5);
 assert.ok(roadProfile(5.2,0,0,0,-.55)>-.25);
 assert.ok(roadProfile(8.5,0,0,.45,0)>roadProfile(8.5,0,0,0,0));
});

function surface(landscapeM84,{kind=0,slope=0,mapped=true}={}){
 const n=128,stride=n+1,size=stride*stride;
 const positions=new Float32Array(size*3),normals=new Float32Array(size*3);
 const photo=new Uint8Array(256*256*4);
 const colour=slope?[137,116,103,255]:[103,133,82,255];
 for(let i=0;i<photo.length;i+=4)photo.set(colour,i);
 for(let i=0;i<size;i++){
  const x=i%stride,z=Math.floor(i/stride);
  positions.set([x,x*slope,z],3*i);
  normals[3*i+1]=1/Math.sqrt(1+slope*slope);
 }
 const spans=mapped?[60,0,60,128,3,35,42,90,42,-2,0,88,128,88,0]:[];
 const relief={landscapeM84,landform:true,strips:[],photo,spans,landUse:new Uint8Array(size).fill(kind)};
 return shapeGround({positions,normals},{relief,segments:n,bounds:{minX:0,minZ:0,maxX:n,maxZ:n}});
}

test('regional cuts and cultivated ground retain contact, margins and stitched seams',()=>{
 const a=surface(false,{kind:4}),b=surface(true,{kind:4});
 assert.deepEqual(a.contactHeights,b.contactHeights);
 assert.deepEqual(a.edgeCodes,b.edgeCodes);
 const h=(s,x,z)=>s.positions[3*(z*129+x)+1];
 for(let j=0;j<=128;j++){
  for(const i of [0,12,116,128]){
   assert.equal(h(a,i,j),h(b,i,j));
   assert.equal(h(a,j,i),h(b,j,i));
  }
  for(const i of [58,60,62])assert.equal(h(a,i,j),h(b,i,j));
 }
 for(const z of [42,88])assert.equal(h(a,68,z),h(b,68,z));
 assert.ok(h(b,68,64)<-.3);
 assert.ok(h(b,72,64)>.05);
 assert.ok(Math.abs(h(b,40,64)-h(a,40,64))>.001);
 for(const kind of [1,5,6])assert.deepEqual(surface(true,{kind}).positions,surface(false,{kind}).positions);
});

test('without mapped classes exposed mineral relief changes, uniform green fields remain undisturbed',()=>{
 const compare=slope=>[false,true].map(flag=>surface(flag,{mapped:false,slope}));
 const [a,b]=compare(0);
 assert.deepEqual(a.positions,b.positions);
 const [c,d]=compare(.72);
 assert.deepEqual(c.contactHeights,d.contactHeights);
 let changed=0;
 for(let k=1;k<d.positions.length;k+=3)if(Math.abs(c.positions[k]-d.positions[k])>.05)changed++;
 assert.ok(changed>500);
});
