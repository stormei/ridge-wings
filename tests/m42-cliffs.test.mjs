import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {KTX2Decoder, LiteTranscoder_UASTC_ASTC, LiteTranscoder_UASTC_BC7, ZSTDDecoder} from '@babylonjs/ktx2decoder';
import {trollWall,scanFormat} from '../src/rendering/babylon/scenery-textures.js';
import {alpineRockEnabled} from '../src/scenery/bjorli/alpine-rock.js';
import {shapeCliffs} from '../src/scenery/terrain/cliff-relief.js';

test('M42 respects the historical rock comparison switches',()=>{
 assert.ok(alpineRockEnabled(''));
 assert.equal(alpineRockEnabled('?scenery42=0'),false);
 assert.ok(alpineRockEnabled('?scenery42=1'));
 for(const key of ['terrainRealism','scenery12','scenery20','scenery21','scenery41','scenery42','rockGeometry','rockDetail'])
  assert.equal(alpineRockEnabled('?'+key+'=0&scenery42=1'),false);
});

test('Trollveggen 2K material decodes to both supported linear block formats',async()=>{
 const wasm=name=>readFile(new URL(import.meta.resolve('@babylonjs/ktx2decoder/wasm/'+name+'.wasm')));
 LiteTranscoder_UASTC_ASTC.WasmBinary=await wasm('uastc_astc');
 LiteTranscoder_UASTC_BC7.WasmBinary=await wasm('uastc_bc7');
 ZSTDDecoder.WasmModuleURL='data:application/wasm;base64,'+(await wasm('zstddec')).toString('base64');
 const bytes=await readFile(new URL('../public'+trollWall,import.meta.url));
 const decoder=new KTX2Decoder();
 for(const caps of [{astc:true},{bptc:true}]){
  const data=await decoder.decode(bytes,caps);
  assert.ifError(data.errors);
  assert.equal(data.transcodedFormat,scanFormat(caps));
  assert.equal(data.isInGammaSpace,false);
  assert.equal(data.mipmaps.length,12);
  for(const [level,mip] of data.mipmaps.entries()){
   const side=2048>>level;
   assert.equal(mip.width,side);assert.equal(mip.height,side);
   assert.equal(mip.data.byteLength,16*Math.ceil(side/4)**2);
  }
 }
});

test('cliff relief preserves flats, low terrain, forest, coarse LOD and stitched borders',()=>{
 function grid(pitch,slope,elevation,offset=0){
  const n=24,len=(n+1)**2,xyz=new Float32Array(3*len),heights=new Float32Array(len),land=new Float32Array(len);
  for(let k=0;k<len;k++){
   const x=(k%25+offset)*pitch;
   xyz[3*k]=x;xyz[3*k+1]=heights[k]=elevation+slope*x;xyz[3*k+2]=Math.floor(k/25)*pitch;
  }
  land[175+6]=1;
  const original=heights.slice();
  const count=shapeCliffs(xyz,heights,land,n,583);
  for(let k=0;k<len;k++){
   assert.equal(xyz[3*k+1],heights[k]);
   assert.ok(Math.abs(original[k]-heights[k])<4.37);
   if(k<25||k>=600||k%25===0||k%25===24||land[k])assert.equal(original[k],heights[k]);
  }
  return {count,heights};
 }
 assert.equal(grid(5,.45,500).count,0);
 assert.equal(grid(5,2,-400).count,0);
 assert.equal(grid(26,2,500).count,0);
 const a=grid(5,2,500),b=grid(5,2,500,2);
 assert.ok(a.count>400);
 for(let j=3;j<=21;j++)for(let i=10;i<21;i++)assert.equal(a.heights[j*25+i],b.heights[j*25+i-2]);
});

test('M42 uses the existing joint samples at medium distance and reuses the fine projection',async()=>{
 // Load the explicit M42 shaders in a fresh module graph without changing the
 // global switch used by the M41 and historical comparison tests.
 const {execFileSync}=await import('node:child_process');
 const code=`
  globalThis.location={search:'?scenery42=1'};
  const {rockSurfaceWGSL}=await import('./src/rendering/babylon/rock-surface.js');
  const {cliffGeology}=await import('./src/rendering/babylon/cliff-geology.js');
  console.log(JSON.stringify([rockSurfaceWGSL,cliffGeology]));
 `;
 const [surface,wall]=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',code]));
 assert.doesNotMatch(surface,/cliffPlanes\(/);
 assert.match(surface,/dot\(chipSample/);
 assert.match(wall,/chipSample=fine/);
 assert.equal(wall.match(/cliffPlanes\(/g).length,2);
 assert.match(wall,/shear\*geoDx.*shear\*geoDy/);
 const middle=surface.slice(surface.indexOf('let middle='),surface.indexOf('let chipsWeight='));
 assert.match(middle,/6300\.,dist/);
 assert.match(middle,/footprint/);
 assert.match(surface,/max\(openRock,steepWall\)/);
 assert.match(middle,/dot\(stoneSample/);
 assert.doesNotMatch(middle,/textureSample|groundNoise|cliffPlanes/);
});
