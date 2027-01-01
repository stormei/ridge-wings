import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {sampleDtm1Grid} from '../src/scenery/bjorli/bjorli-dtm1.js';
import {m8ElevationSegments,m8ResolveMetre} from '../src/scenery/terrain/m8-elevation.js';
import {shapeGround} from '../src/scenery/terrain/ground-relief.js';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {sampleLodSurfaceHeight} from '../src/scenery/terrain/terrain-clipmap.js';

const boundsAt=(x,z)=>({minX:x-285,maxX:x+285,minZ:z-285,maxZ:z+285});

test('near ring uses block-aligned metre samples only inside the DTM1 core',()=>{
 for(const x of [-879,0,790]){
  const n=m8ElevationSegments(boundsAt(x,0),320);
  assert.equal(n,576);
  assert.equal(n%32,0);
  assert.ok(570/n<=1);
 }
 assert.equal(m8ElevationSegments(boundsAt(-879.5,0),320),320);
 assert.equal(m8ElevationSegments(boundsAt(0,980),320),320);
 assert.equal(m8ElevationSegments(boundsAt(0,0),640),640);
 assert.equal(m8ElevationSegments(boundsAt(NaN,0),448),448);
});

test('denser mesh reduces reconstruction error at real DTM1 cell centres outside the M2 area',t=>{
 const {width,height,channels,out}=decodeRgbPng(readFileSync('public/terrain/bjorli-dtm1.png'));
 const data=new Uint8Array(width*height*4);
 for(let i=0;i<width*height;i++){
  data[4*i]=out[channels*i];
  data[4*i+1]=out[channels*i+1];
 }
 const bounds=boundsAt(-590,-590);
 function error(segments){
  const positions=new Float32Array((segments+1)**2*3);
  for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
   const x=bounds.minX+570*i/segments,z=bounds.minZ+570*j/segments;
   positions[3*(j*(segments+1)+i)+1]=sampleDtm1Grid(data,x,z,0);
  }
  let sum=0;
  for(let z=-849.5;z<-525;z++)for(let x=-849.5;x<-525;x++){
   const i=((z+999.5)*width+x+999.5)*channels;
   const observed=((out[i]<<8)+out[i+1]-1000)/10;
   sum+=Math.abs(sampleLodSurfaceHeight({positions,bounds,segments},x,z)-observed);
  }
  return sum/(325*325);
 }
 const prior=error(320),updated=error(m8ElevationSegments(bounds,320));
 t.diagnostic('Mean absolute height residual in metres '+JSON.stringify({prior,updated}));
 assert.ok(updated<prior,JSON.stringify({prior,updated}));
});

test('M8 supports adaptive topology without synthetic displacement and retains masked holes',()=>{
 const n=64,segments=n,index=gridIndices(n);
 const bounds={minX:645,maxX:709,minZ:612,maxZ:676};
 const positions=new Float32Array(3*(n+1)**2);
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  positions.set([bounds.minX+i,.125*j,bounds.minZ+j],3*(j*(n+1)+i));
 }
 const relief={strips:[],photo:new Uint8Array(256*256*4),elevationM8:true,adaptive:true};
 const surface={positions,normals:new Float32Array(positions.length)};
 const result=shapeGround(surface,{relief,bounds,index,segments});
 assert.equal(result.geometryM2,null);
 assert.ok(result.adaptive.triangles<2*n*n);
 for(let i=0;i<result.contactHeights.length;i++)assert.equal(result.contactHeights[i],positions[3*i+1]);
 const masked=shapeGround(surface,{relief,bounds,index:index.subarray(3),segments});
 assert.equal(masked.adaptive,null);
});

test('screen footprint selects the metre grid with hysteresis and respects resolution',()=>{
 assert.equal(m8ResolveMetre(5,722),true);
 assert.equal(m8ResolveMetre(500,722),true);
 assert.equal(m8ResolveMetre(710,722,false),false);
 assert.equal(m8ResolveMetre(710,722,true),true);
 assert.equal(m8ResolveMetre(914,722,true),false);
 assert.equal(m8ResolveMetre(914,1444),true);
 assert.equal(m8ResolveMetre(NaN,722),false);
});
