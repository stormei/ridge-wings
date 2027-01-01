import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {KTX2Decoder,LiteTranscoder_UASTC_RGBA_UNORM,LiteTranscoder_UASTC_ASTC,
 LiteTranscoder_UASTC_BC7,ZSTDDecoder} from '@babylonjs/ktx2decoder';

const url=ext=>new URL('../public/textures/terrain/relief-detail.'+ext,import.meta.url);
const wasm=name=>readFile(new URL(import.meta.resolve('@babylonjs/ktx2decoder/wasm/'+name+'.wasm')));

test('shared material detail decodes as linear data with bounded contrast and full mips',async()=>{
 const bytes=await readFile(url('ktx2'));
 LiteTranscoder_UASTC_ASTC.WasmBinary=await wasm('uastc_astc');
 LiteTranscoder_UASTC_BC7.WasmBinary=await wasm('uastc_bc7');
 LiteTranscoder_UASTC_RGBA_UNORM.WasmBinary=await wasm('uastc_rgba8_unorm_v2');
 ZSTDDecoder.WasmModuleURL='data:application/wasm;base64,'+(await wasm('zstddec')).toString('base64');
 const decoder=new KTX2Decoder();
 for(const caps of [{astc:true},{bptc:true},{}]){
  const result=await decoder.decode(bytes,caps);
  assert.ifError(result.errors);
  assert.equal(result.isInGammaSpace,false);
  assert.equal(result.mipmaps.length,12);
  const packed=caps.astc||caps.bptc;
  for(const [i,mip] of result.mipmaps.entries()){
   const side=2048>>i;
   assert.equal(mip.width,side);
   assert.equal(mip.height,side);
   assert.equal(mip.data.byteLength,packed?16*Math.ceil(side/4)**2:side**2*4);
  }
  if(packed)continue;
  const full=result.mipmaps[0].data;
  for(let c=0;c<3;c++){
   let sum=0,sq=0;
   for(let k=c;k<full.length;k+=4){sum+=full[k];sq+=full[k]**2;}
   const mean=sum/(2048**2),sd=Math.sqrt(sq/(2048**2)-mean**2);
   assert.ok(Math.abs(mean-127.5)<6&&sd>28&&sd<45);
   assert.ok(Math.abs(result.mipmaps.at(-1).data[c]-mean)<5);
   // Wrapping should not introduce larger discontinuities than interior
   // steps. Compare the two outer axes with equivalent interior 4 × 4 block boundaries.
   let edge=0,inside=0;
   for(let p=0;p<2048;p++){
    for(const stride of [4,8192]){
     const k=c+p*(stride===4?8192:4);
     edge+=Math.abs(full[k]-full[k+2047*stride]);
     for(let q=64;q<2048;q+=128)inside+=Math.abs(full[k+q*stride]-full[k+(q-1)*stride]);
    }
   }
   assert.ok(edge<1.4*inside/16, "channel "+c+" edge ratio "+edge*16/inside);
  }
 }
});

test('terrain fallback retains three independent 1K JPEG channels',async()=>{
 const bytes=await readFile(url('jpg'));
 const sof=bytes.indexOf(Buffer.from([255,192]));
 assert.ok(sof>0);
 assert.equal(bytes.readUInt16BE(sof+5),1024);
 assert.equal(bytes.readUInt16BE(sof+7),1024);
 assert.equal(bytes[sof+9],3);
 assert.equal(bytes[sof+11],bytes[sof+14]);
 assert.equal(bytes[sof+14],bytes[sof+17]);
});

test('ENLB detail fallback retains both RGB pages with full chroma sampling',async()=>{
 const jpg=await readFile(new URL('../public/textures/terrain/enlb-detail.jpg',import.meta.url));
 const sof=jpg.indexOf(Buffer.from([255,192]));
 assert.ok(sof>0);
 assert.equal(jpg.readUInt16BE(sof+5),1024);
 assert.equal(jpg.readUInt16BE(sof+7),2048);
 assert.equal(jpg[sof+9],3);
 assert.equal(jpg[sof+11],jpg[sof+14]);
 assert.equal(jpg[sof+14],jpg[sof+17]);
});
