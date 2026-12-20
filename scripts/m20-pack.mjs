// Offline data-channel packing. Supply a lossless RGB decode of ground-normal.jpg.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import assert from 'node:assert/strict';
const normal=decodeRgbPng(readFileSync(process.argv[2]));
const cliff=decodeRgbPng(readFileSync('public/terrain/trollveggen/cliff-surface.png'));
for(const image of [normal,cliff])assert.deepEqual([image.width,image.height],[1024,1024]);
assert.equal(cliff.channels,4);
const tga=Buffer.alloc(18+cliff.out.length);
tga[2]=2;tga.writeUInt16LE(1024,12);tga.writeUInt16LE(1024,14);
tga[16]=32;tga[17]=40; // Top left, 8 alpha bits. BGRA storage.
for(let i=0;i<1024*1024;i++){
 const j=i*4+18;
 tga[j]=cliff.out[4*i];tga[j+3]=cliff.out[4*i+3];
 tga[j+1]=normal.out[i*normal.channels+1];tga[j+2]=normal.out[i*normal.channels];
}
writeFileSync('tmp/m20-packed.tga',tga);
execFileSync(process.env.BASISU||'basisu',['-ktx2','-uastc','-uastc_level','3','-ktx2_zstandard_level','15',
 '-y_flip','-mipmap','-mip_slow','-linear','-file','tmp/m20-packed.tga',
 '-output_file','public/textures/terrain/bjorli/cliff-normal.ktx2'],{stdio:'inherit'});
