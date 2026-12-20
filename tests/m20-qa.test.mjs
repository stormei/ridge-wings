import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {sampleTrollDetail} from '../src/scenery/terrain/troll-detail.js';

// Bounds and decimetre packing independently specified in
// public/terrain/trollveggen/source.txt. Do not use the renderer decoder.
const read=name=>readFileSync(new URL('../public/terrain/trollveggen/'+name,import.meta.url));
test('M20 samples surveyed cell centres and protects the exterior of the two DEM sheets',()=>{
 const {out,width,height,channels}=decodeRgbPng(read('crest-dtm.png'));
 assert.deepEqual([width,height,channels],[2200,2300,3]);
 const crest=new Uint16Array(width*height);
 for(let i=0;i<crest.length;i++)crest[i]=out.readUInt16BE(i*channels);
 const file=read('valley-dtm.u16');
 const valley=new Uint16Array(840*800);
 assert.equal(file.length,valley.length*2);
 for(let i=0;i<valley.length;i++)valley[i]=file.readUInt16LE(i*2);
 const detail={crest,valley};
 const check=(lat,lon,expected)=>{
  const actual=sampleTrollDetail(detail,lat,lon,-137);
  assert.ok(Math.abs(actual-expected)<.001,JSON.stringify({lat,lon,expected,actual}));
 };
 for(const [x,y,msl] of [[540,420,1360.8],[1280,890,908.6],[1520,2010,1327.3]]){
  check(62.494-(y+.5)*.021/2300,7.700+(x+.5)*.044/2200,msl);
 }
 for(let y=50;y<760;y+=77)for(let x=300;x<800;x+=59)
  check(62.536-(y+.5)*.056/800,7.709+(x+.5)*.126/840,valley[y*840+x]/10);
 for(const [lat,lon] of [[62.235,8.245278],[62.53,7.835],[62.536,7.78],[62.473,7.717],[62.50,7.709]])
  check(lat,lon,-137);
 // Probe an interior 1.8 km square at a simulated 10 m grid pitch.
 // Compare with the same samples taken without footprint filtering.
 function profile(pitch){
  const sample=(x,y)=>sampleTrollDetail(detail,62.4835+y/111320,
   7.722+x/(111320*Math.cos(62.5*Math.PI/180)),0,pitch);
  const roughness=[];
  for(let y=-900;y<=900;y+=10)for(let x=-900;x<=900;x+=10){
   const average=.25*(sample(x-10,y)+sample(x+10,y)+sample(x,y-10)+sample(x,y+10));
   roughness.push(Math.abs(sample(x,y)-average));
  }
  roughness.sort((a,b)=>a-b);
  return {p99:roughness[Math.floor(roughness.length*.99)],max:roughness.at(-1)};
 }
 const raw=profile(0),filtered=profile(10);
 assert.ok(filtered.p99>0&&filtered.p99<raw.p99);
 assert.ok(filtered.max<raw.max);
});
