import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
// Independent checks of geographic data, flow direction and mirror projection.
import {mirrorView} from '../src/rendering/babylon/lake-mirror.js';
import {FlightView,reverseProjection} from '../src/rendering/babylon/camera.js';
import {channelDirections,riverGeometry} from '../src/scenery/bjorli/bjorli-river.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {prepareHydroTile} from '../src/scenery/water/hydro-tile.js';
import {regionalShore,shoreWindow} from '../src/scenery/water/regional-shore.js';

function signedDistance(x,z,rings){
 let wet=false,distance=Infinity;
 for(const ring of rings){
  let [u,v]=ring.at(-1);
  for(const [a,b] of ring){
   const dx=a-u,dz=b-v;
   if((b>z)!==(v>z)&&x<u+(z-v)*dx/dz)wet=!wet;
   const t=Math.min(1,Math.max(0,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)));
   distance=Math.min(distance,Math.hypot(x-u-t*dx,z-v-t*dz));
   u=a;v=b;
  }
 }
 return wet?distance:-distance;
}

test('M15 Upland shore texels follow NVE lake 35898 including its island',t=>{
 const id='9_0';
 const tile=JSON.parse(gunzipSync(readFileSync(new URL('../public/scenery/m14/'+id+'.json.gz',import.meta.url))));
 const lake=tile.lakes.find(l=>l.id.startsWith('L35898-'));
 const rings=lake.polygons.flatMap(p=>[p.outer,...p.holes]);
 assert.ok(rings.length>1);
 const {mask}=prepareHydroTile({lakes:[lake],rivers:[]},id);
 const shore=regionalShore(shoreWindow({x:197370,z:18430},new Map([[id,mask]])));
 const side=Math.sqrt(shore.data.length);
 const errors=[];
 let inland=0,shoals=0,deep=0;
 // Offset by half a 4 m texel and sample every fourth cell across the lake.
 for(let z=17502;z<18800;z+=16)for(let x=196482;x<197720;x+=16){
  const d=signedDistance(x,z,rings);
  const i=Math.floor((x-shore.x)/4)+side*Math.floor((z-shore.z)/4);
  const sampled=shore.data[i]*128/255;
  if(d<=0){assert.equal(sampled,0);inland++;continue;}
  assert.ok(sampled>0);
  if(d<=32)shoals++;
  if(d>=128)deep++;
  errors.push(Math.abs(sampled-Math.min(128,d)));
 }
 assert.ok(inland>500&&shoals>150&&deep>150);
 errors.sort((a,b)=>a-b);
 const p95=errors[Math.floor(.95*errors.length)];
 t.diagnostic(JSON.stringify({inland,wet:errors.length,shoals,deep,p95,max:errors.at(-1)}));
 assert.ok(p95<=4,'95th percentile exceeds one texel');
});


test('local channel flow points northwest at the River view and follows a descending test plane',t=>{
 const ids=['-1_-1','-1_0','0_-1','0_0'];
 const tiles=new Map(ids.map(id=>{
  const path=new URL('../public/scenery/m14/'+id+'.json.gz',import.meta.url);
  const {rivers}=JSON.parse(gunzipSync(readFileSync(path)));
  return [id,prepareHydroTile({rivers,lakes:[]},id)];
 }));
 const g=riverGeometry();
 t.after(()=>g.dispose());
 channelDirections(g,tiles);
 const {position:p,flowDirection:q}=g.attributes;
 for(let i=0;i<p.count;i++)p.setY(i,.03*p.getX(i)+.04*p.getZ(i));
 g.computeVertexNormals();
 const n=g.attributes.normal;
 let mapped=0,near=0,descending=0;
 for(let i=0;i<p.count;i++){
  const dx=q.getX(i),dz=q.getY(i),norm=Math.hypot(dx,dz);
  assert.ok(norm<=1.00001);
  if(norm>0)mapped++;
  if(Math.hypot(p.getX(i)+155,p.getZ(i)+258)>25)continue;
  near++;
  if(dx<0&&dz<0&&n.getX(i)*dx+n.getZ(i)*dz>.04)descending++;
 }
 t.diagnostic(JSON.stringify({mapped,total:p.count,near,descending}));
 assert.ok(near>50&&descending/near>.95);
});

test('rolled lake cameras reflect the same world points and clip below-water geometry at WebGPU depth',t=>{
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 for(const [x,y,z,level] of [[6800,50,839,28],[197370,875,18430,185]]){
  const eye=new PilotCamera(52,1.6,.02,80000);
  const reflected=new FlightView();
  eye.position.set(x,y,z);
  eye.lookAt(x+210,level,z-87);
  eye.rotateZ(.3);
  eye.updateMatrixWorld(true);
  assert.equal(mirrorView(new FlightView().sync(eye),level,reflected),true);
  const reversed=Matrix.Identity();
  reverseProjection(reflected.projection.m,reversed.m);reversed.markAsUpdated();
  for(const h of [-3,3,20]){
   const point=new Vector3(x+210,level+h,z-87);
   const expected=Vector3.TransformCoordinates(new Vector3(point.x,level-h,point.z),eye.view.multiply(eye.projection));
   const actual=Vector3.TransformCoordinates(point,reflected.view.multiply(reversed));
   // The mirror camera flips X to preserve triangle winding.
   assert.ok(Math.abs(actual.x+expected.x)<1e-8);
   assert.ok(Math.abs(actual.y-expected.y)<1e-8);
   if(h<0)assert.ok(actual.z>1);
   else assert.ok(actual.z>=0&&actual.z<=1);
  }
 }
});
