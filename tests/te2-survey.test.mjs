import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildSurvey,surveyWindow} from '../scripts/te2-survey.mjs';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {sampleDtm1Grid} from '../src/scenery/bjorli/bjorli-dtm1.js';

function fixture(sample){
 const width=40,height=38,out=new Uint8Array(width*height*3);
 for(let z=0;z<height;z++)for(let x=0;x<width;x++){
  const h=sample(x,z)+1000,i=(z*width+x)*3;
  out[i]=h>>8;
  out[i+1]=h;
 }
 return {width,height,channels:3,out};
}

test('ENLB centre registration matches the existing DTM1 sampler at the crop corners and interior',()=>{
 const {height,relief}=buildSurvey();
 assert.equal(height.length,1_000_000);
 assert.equal(relief.length,4_000_000);
 const {out}=decodeRgbPng(readFileSync(new URL('../public/terrain/bjorli-dtm1.png',import.meta.url)));
 const rgba=new Uint8Array(2000*2000*4);
 for(let i=0;i<2000*2000;i++){
  rgba[4*i]=out[3*i];
  rgba[4*i+1]=out[3*i+1];
 }
 for(const z of [0,313,500,999])for(const x of [0,455,801,999]){
  const metres=sampleDtm1Grid(rgba,x-499.5,z-499.5,0);
  assert.equal(height[z*1000+x],Math.round(metres*10));
 }
 assert.equal(relief.every((byte,i)=>i%4!==3||byte===255),true);
 assert.equal(createHash('sha256').update(relief).digest('hex'),
  'dc9abbc5996749d191ef2c9c54228d151d33e245d18db3e76a96c0e7965346ba');
});

test('linear grade has signed east and south channels and zero local prominence',()=>{
 const {height,relief}=surveyWindow(fixture((x,z)=>1000+2*x-3*z),8,8,24,22);
 for(let i=0;i<height.length;i++)
  assert.deepEqual([...relief.subarray(4*i,4*i+4)],[153,90,128,255]);
 const steep=surveyWindow(fixture((x,z)=>2000-15*x+12*z),8,8,1,1);
 assert.deepEqual([...steep.relief],[1,255,128,255]);
});

test('prominence measures metres above or below the full 17×17 mean',()=>{
 for(const dm of [-30,-5,5,30]){
  const patch=fixture((x,z)=>5800+(Math.max(Math.abs(x-8),Math.abs(z-8))<=1?dm:0));
  const {relief}=surveyWindow(patch,8,8,1,1);
  const offset=dm/10*(1-9/289);
  const expected=Math.min(255,Math.max(1,Math.round(128+127*offset)));
  assert.deepEqual([...relief],[128,128,expected,255]);
 }
});

test('subdividing on either axis preserves all derivatives, including page edges',()=>{
 const dtm=fixture((x,z)=>5800+(x*x+7*z+3*x*z)%18);
 const full=surveyWindow(dtm,8,8,24,22);
 for(const x of [0,12])for(const z of [0,11]){
  const page=surveyWindow(dtm,8+x,8+z,12,11);
  for(let i=0;i<11;i++){
   const start=(i+z)*24+x;
   for(const [key,n] of [['height',1],['relief',4]])
    assert.deepEqual(page[key].subarray(i*12*n,(i+1)*12*n),full[key].subarray(start*n,(start+12)*n));
  }
 }
});

test('valid zero, missing centre, missing halo and unsupported extents stay distinct',()=>{
 const dtm=fixture((x,z)=>x===8&&z===8?-1000:0);
 const {height,relief}=surveyWindow(dtm,8,8,10,1);
 assert.equal(height[0],65535);
 assert.equal(height[8],0);
 assert.deepEqual([...relief.subarray(0,4)],[128,128,128,0]);
 assert.deepEqual([...relief.subarray(32,36)],[128,128,128,0]);
 assert.deepEqual([...relief.subarray(36)],[128,128,128,255]);
 assert.throws(()=>surveyWindow(dtm,7,8,1,1),/halo/);
 assert.throws(()=>surveyWindow(dtm,8,8,24,23),/halo/);
 assert.throws(()=>surveyWindow({...dtm,channels:4},8,8,1,1),/RGB8/);
});
