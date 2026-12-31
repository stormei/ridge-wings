import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {KTX2Decoder, LiteTranscoder_UASTC_ASTC, LiteTranscoder_UASTC_BC7, ZSTDDecoder} from '@babylonjs/ktx2decoder';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {scanFormat,cliffScan,packCliffPixels} from '../src/rendering/babylon/scenery-textures.js';
import {bjorliScans, compressedScan} from '../src/scenery/bjorli/bjorli-scans.js';

test('Bjorli detail uses the adapter format or leaves the original images in place', () => {
  assert.equal(scanFormat({astc:true, bptc:true}), Constants.TEXTUREFORMAT_COMPRESSED_RGBA_ASTC_4x4);
  assert.equal(scanFormat({bptc:true}), Constants.TEXTUREFORMAT_COMPRESSED_RGBA_BPTC_UNORM);
  assert.equal(scanFormat({etc2:true}), null);
  assert.equal(scanFormat({}), null);
});

test('all six local Bjorli scans and cliff variant decode to complete native mip chains in both WebGPU formats', async () => {
  const wasm = name => readFile(new URL(import.meta.resolve('@babylonjs/ktx2decoder/wasm/'+name+'.wasm')));
  LiteTranscoder_UASTC_ASTC.WasmBinary = await wasm('uastc_astc');
  LiteTranscoder_UASTC_BC7.WasmBinary = await wasm('uastc_bc7');
  ZSTDDecoder.WasmModuleURL = 'data:application/wasm;base64,'+(await wasm('zstddec')).toString('base64');
  const decoder = new KTX2Decoder();
  assert.equal(bjorliScans.size, 6);
  for (const [url, usage] of [...bjorliScans,[cliffScan,"normal"]]) {
    const bytes = await readFile(new URL('../public'+compressedScan(url), import.meta.url));
    for (const caps of [{astc:true}, {bptc:true}]) {
      const data = await decoder.decode(bytes, caps);
      assert.ifError(data.errors);
      assert.equal(data.isInGammaSpace, usage === 'srgb', url);
      assert.equal(data.transcodedFormat, scanFormat(caps));
      const highRes=/(grass|ground|gravel)-color[.]jpg$/.test(url);
      assert.equal(data.mipmaps.length, highRes?12:11, url);
      if(highRes&&!url.includes('gravel'))assert.ok(data.hasAlpha,url);
      for (const [level, mip] of data.mipmaps.entries()) {
        const side = (highRes?2048:1024) >> level;
        assert.equal(mip.width, side);
        assert.equal(mip.height, side);
        assert.equal(mip.data.byteLength, 16 * Math.ceil(side / 4) ** 2);
      }
    }
  }
});

test('uncompressed cliff fallback preserves normal XY, packs stone and flips rows',()=>{
  const source=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16];
  assert.deepEqual([...packCliffPixels(source,source,2)],
    [9,10,9,12,13,14,13,16,1,2,1,4,5,6,5,8]);
  assert.deepEqual([...packCliffPixels(source,null,1)],[1,2,128,128]);
});
