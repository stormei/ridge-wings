import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {floats} from '../src/scenery/airfield/ground.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {GroundPart} from '../src/scenery/airfield/ground.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {prepareHydroTile} from '../src/scenery/water/hydro-tile.js';
import {createBjorliRiver,channelDirections,excluded,riverGeometry as localGeometry} from '../src/scenery/bjorli/bjorli-river.js';
import {localChannelMask,localWaterPriority,trimChannel} from '../src/scenery/water/regional-hydro.js';
import {riverGeometry,createRiverMaterial} from '../src/scenery/water/river-water.js';
import {createFlightShader} from '../src/rendering/babylon/flight-shaders.js';
import {currentWGSL} from '../src/rendering/babylon/bjorli-river.js';

const rivers=new Map(),tiles=new Map(),all=new Map();
for(const id of ['-1_0','0_0','-1_-1','0_-1']){
 const path=new URL('../public/scenery/m14/'+id+'.json.gz',import.meta.url);
 const data=JSON.parse(gunzipSync(readFileSync(path)));
 tiles.set(id,prepareHydroTile({lakes:[],rivers:data.rivers},id));
 for(const r of data.rivers){
  all.set(r.id,r);
  if(r.width>=16)rivers.set(r.id,r);
 }
}
const local=rivers.get('R103004001-11606119-0');
const png=decodeRgbPng(readFileSync(new URL('../public/terrain/bjorli-dtm10.png',import.meta.url)));
// Read the nearest grid point independently of the renderer and JSBSim.
function msl(x,z){
 const i=Math.round((x+8000)/10),j=Math.round((z+8000)/10);
 assert.ok(i>=0&&i<png.width&&j>=0&&j<png.height);
 return png.out.readUInt16BE(png.channels*(i+j*png.width))/10-100;
}
const ground=(x,z)=>msl(x,z)-583;

test('ELVIS yields to occupied local cells away from protected ground',t=>{
 const wet=localChannelMask(),g=localGeometry(),covered=new Set();
 const cell=(x,z)=>Math.floor(x/4)+800*Math.floor(z/4);
 const p=g.attributes.position;
 for(let i=0;i<g.index.count;i+=3){
  const [a,b,c]=g.index.array.subarray(i,i+3);
  covered.add(cell((p.getX(a)+p.getX(b)+p.getX(c))/3,(p.getZ(a)+p.getZ(b)+p.getZ(c))/3));
 }
 g.dispose();
 let priority=0,protectedCount=0,protectedCell=0,kept=0;
 const missing=[];
 for(const r of all.values()){
  const mesh=riverGeometry(r,()=>0,{elvis:true});
  if(!mesh)continue;
  trimChannel(mesh,(x,z)=>{
   if(Math.max(Math.abs(x),Math.abs(z))>=1590)return false;
   const yieldLocal=localWaterPriority(wet,x,z);
   if(excluded(x,z)){assert.ok(yieldLocal);protectedCount++;}
   else if(excluded(4*Math.floor(x/4)+2,4*Math.floor(z/4)+2)){
    assert.ok(yieldLocal);
    protectedCell++;
   }
   else if(yieldLocal){
    priority++;
    if(!covered.has(cell(x,z)))missing.push([r.id,x,z]);
   }else kept++;
   return yieldLocal;
  });
  mesh.dispose();
 }
 t.diagnostic(JSON.stringify({priority,protectedCount,protectedCell,kept,missing}));
 assert.ok(priority>700&&kept>1500&&protectedCount>100);
 assert.deepEqual(missing,[]);
});

test('connected ELVIS channel crosses Bjorli in order of net DTM10 descent',t=>{
 const chain=[];
 let r=rivers.get('R103004084-11606187-0');
 while(r){
  assert.ok(!chain.includes(r));
  chain.push(r);
  if(r.id==='R103004089-11606190-0')break;
  const [x,z]=r.points.at(-1);
  const next=[...rivers.values()].filter(({points})=>points[0][0]===x&&points[0][1]===z);
  assert.equal(next.length,1);
  r=next[0];
 }
 assert.ok(chain.includes(local));
 const drops=chain.map(({points})=>msl(...points[0])-msl(...points.at(-1)));
 const total=drops.reduce((a,b)=>a+b,0);
 t.diagnostic(JSON.stringify({reaches:chain.length,total,local:drops[chain.indexOf(local)],rises:drops.filter(d=>d<0).length}));
 assert.ok(total>100&&drops[chain.indexOf(local)]>2);
});

test('actual ELVIS stations retain centreline alignment and downstream UV order',t=>{
 const g=riverGeometry(local,ground,{elvis:true});
 t.after(()=>g.dispose());
 const {position:p,flowDirection:f,uv}=g.attributes;
 let station=0,maxError=0,minCosine=1,interior=0;
 for(let k=1;k<local.points.length;k++){
  const [x,z]=local.points[k-1],[u,v]=local.points[k];
  const length=Math.hypot(u-x,v-z);
  for(let i=0;i<p.count;i+=2){
   const d=uv.getY(i)-station;
   if(d<=.001||d>=length-.001)continue;
   const a=(p.getX(i)+p.getX(i+1))/2,b=(p.getZ(i)+p.getZ(i+1))/2;
   maxError=Math.max(maxError,Math.hypot(a-x-d*(u-x)/length,b-z-d*(v-z)/length));
   minCosine=Math.min(minCosine,(f.getX(i)*(u-x)+f.getY(i)*(v-z))/length);
   interior++;
  }
  station+=length;
 }
 assert.ok(Math.abs(uv.getY(p.count-1)-station)<.001);
 assert.ok(maxError<.001);
 t.diagnostic(JSON.stringify({station,maxError,minCosine,interior}));
 assert.ok(minCosine>.5&&interior>100);
});

test('both Bjorli river materials receive the same fractional seconds past an hour',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),root=new GroundPart();
 const camera=new PilotCamera(),sunDirection=new Vector3(0,1,0);
 camera.position.set(-155,54,-258);
 const localRiver=createBjorliRiver({root,camera,riverTiles:tiles,sunDirection,
  isReady:()=>true,terrainRings:[],sampleHeight:ground,getTerrainRevision:()=>1});
 localRiver.update(camera.position,0);
 const mesh=root.children[0],localPass=mesh.material.userData.createBabylonMaterial(scene);
 const source=createRiverMaterial(sunDirection),geometry=riverGeometry(local,ground,{elvis:true});
 source.userData.elvis=true;
 const regionalPass=createFlightShader(scene,source,{geometry});
 t.after(()=>{
  localPass.material.dispose();regionalPass.material.dispose();
  localRiver.dispose();geometry.dispose();source.dispose();engine.dispose();
 });
 for(const {material} of [localPass,regionalPass]){
  for(const key of ['riverSlope','flowDirection'])assert.ok(material.options.attributes.includes(key));
  assert.ok(material.shaderPath.fragmentSource.includes(currentWGSL));
 }
 for(const time of [0,.125,1.999,2,3.999,4,3600,3600.015625]){
  localRiver.update(camera.position,time);
  source.uniforms.time.value=time;
  for(const pass of [localPass,regionalPass]){
   pass.update();
   assert.equal(pass.material.serialize().floats.seconds,time);
   assert.ok(pass.material.options.uniforms.includes('seconds'));
  }
 }
});

test('draped local vectors agree with independent closest ELVIS segment directions',t=>{
 const g=localGeometry();
 t.after(()=>g.dispose());
 channelDirections(g,tiles,ground);
 const {position:p,flowDirection:f,riverSlope:s}=g.attributes;
 const path=local.points,grades=[];
 let minDot=1,mapped=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i);
  if(Math.hypot(f.getX(i),f.getY(i))>0)mapped++;
  assert.ok(Number.isFinite(s.getX(i))&&s.getX(i)>=0);
  let best=8,dot=null;
  for(let j=1;j<path.length;j++){
   const [u,v]=path[j-1],[a,b]=path[j],dx=a-u,dz=b-v,len=Math.hypot(dx,dz);
   const fraction=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(len*len)));
   const d=Math.hypot(x-u-fraction*dx,z-v-fraction*dz);
   if(d<best){best=d;dot=(dx*f.getX(i)+dz*f.getY(i))/len;}
  }
  if(dot===null)continue;
  minDot=Math.min(minDot,dot);
  grades.push(s.getX(i));
 }
 grades.sort((a,b)=>a-b);
 const median=grades[Math.floor(grades.length*.5)],p95=grades[Math.floor(grades.length*.95)];
 t.diagnostic(JSON.stringify({mapped,total:p.count,samples:grades.length,minDot,median,p95}));
 assert.ok(grades.length>700&&minDot>.7);
 assert.ok(median>0&&p95<.02);
});
