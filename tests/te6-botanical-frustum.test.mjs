import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';
import {crownBase} from '../src/scenery/vegetation/crown-atlas.js';
import {forestSideSupport,forestScanSource} from '../src/rendering/babylon/forest-visibility.js';

test('all packed vertices fit the lateral GPU test under worst-case simultaneous deformation',()=>{
 const tree=decodeBotanical(inflateSync(readFileSync('public/vegetation/botanical-models.bin')));
 for(let i=0;i<40;i++){
  const p=tree(i>>3,i>>2&1,i%4).attributes.position;
  for(let j=0;j<p.count;j++){
   const y=p.getY(j),r=Math.hypot(p.getX(j),p.getZ(j));
   const lean=Math.abs(y)*Math.hypot(.065,.033);
   // Rotations preserve length. Include branch, open-edge and cluster scales,
   // even though not every vertex can simultaneously reach all maxima.
   const radial=(r*1.155*1.37*1.045+lean)*1.12*1.21;
   assert.ok(radial<=2.35);
   const a=y*(1-y);
   for(const shift of crownBase){
    for(const edge of [0,1]){
     const h=y+(shift-.48*edge)*Math.max(0,a)-.23*edge*a;
     assert.ok(Math.abs(h-.5)+.06*Math.abs(a)<=.78);
    }
   }
  }
 }
 for(const trial of [false,true]){
  const shader=forestScanSource(true,trial);
  assert.ok(shader.includes('sides.xy*(2.35*width+.04*h)+sides.zw*(.78*h)'));
  assert.ok(shader.includes('keep(t,config.water,config.waterSides,page.w,false)'));
 }
});

test('cylinder margins cover both side planes with roll, off-axis projection and reflection',()=>{
 const out=new Float32Array(8);
 const mul=(m,v)=>[0,1,2,3].map(i=>m[i]*v[0]+m[4+i]*v[1]+m[8+i]*v[2]+m[12+i]*v[3]);
 for(const roll of [0,.37,1.2,2.8])for(const flip of [1,-1])for(const perspective of [1,0]){
  const c=Math.cos(roll),s=Math.sin(roll);
  const v=[c,s,0,0,-s*flip,c*flip,0,0,0,0,1,0,25,300,-884,1];
  const p=[1.3,0,.1,0,0,1.8,.22,0,.17,-.3,-1,-perspective,0,0,-.1,1-perspective];
  forestSideSupport(out,4,v,p);
  for(let i=0;i<64;i++)for(const y of [-12,12]){
   const a=i*Math.PI/32;
   const q=mul(p,mul(v,[8*Math.cos(a),y,8*Math.sin(a),0]));
   for(let j=0;j<2;j++)assert.ok(Math.abs(q[j])+Math.abs(q[3])<=8*out[4+j]+12*out[6+j]+1e-5);
  }
 }
});
