// Offline only. Build from the same pinned survey/mask inputs as M1.
// The mixed ENLB derivative stays in ignored local evaluation storage.
import {buildPack} from './te2-pack.mjs';
import {buildLandforms} from './te2-landforms.mjs';
import {shapeBanks} from './te2-banks.mjs';
import {pageSide,pitch,pageCells,fieldCells} from '../src/scenery/bjorli/te2-displacement.js';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export function encodePages(offsets){
 if(offsets.length!==1000000)throw Error('Expected the ENLB 1 km square');
 const bytes=Buffer.alloc(fieldCells*2);
 const inside=x=>Math.min(999,Math.max(0,x));
 for(let page=0;page<16;page++){
  const left=(page%4)*pageSide-1,top=Math.floor(page/4)*pageSide-1;
  for(let j=0;j<pitch;j++)for(let i=0;i<pitch;i++){
   const d=offsets[inside(top+j)*1000+inside(left+i)];
   if(!Number.isFinite(d)||Math.abs(d)>2.4)throw Error('Invalid ENLB displacement');
   bytes.writeInt16LE(Math.round(d*100),2*(page*pageCells+j*pitch+i));
  }
 }
 return bytes;
}

export function bakeGeometry(){
 const {manifest,data}=buildPack();
 const height=new Uint16Array(1000000);
 for(let i=0;i<height.length;i++)height[i]=data['height.u16le'].readUInt16LE(i*2);
 const inputs={height,relief:data['relief.rgba'],masks:data['masks.rgba']};
 const offsets=shapeBanks(inputs,buildLandforms(inputs));
 const pages=encodePages(offsets),packed=deflateSync(pages,{level:9});
 const geometry={version:1,units:'signed cm LE relative to carved mesh',pageSide,pitch,pages:16,
  bytes:pages.length,compressedBytes:packed.length,sha256:createHash('sha256').update(pages).digest('hex')};
 return {manifest:{...manifest,geometry},packed,offsets,pages,survey:deflateSync(data['survey.rgba'],{level:9})};
}

if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)){
 const label=process.argv[2];
 if(!/^[\w-]+$/.test(label??''))throw Error('Usage: node scripts/te2-geometry.mjs <new-label>');
 const {manifest,packed,survey}=bakeGeometry(),dir='tmp/te2m2/'+label;
 mkdirSync('tmp/te2m2',{recursive:true});
 mkdirSync(dir);
 writeFileSync(dir+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
 writeFileSync(dir+'/enlb-geometry-v1.bin',packed);
 writeFileSync(dir+'/enlb-v1.bin',survey);
 console.log(dir,manifest.geometry);
}
