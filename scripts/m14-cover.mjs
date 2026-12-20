// Derive regional visual masks from the native ESA WorldCover 2021 v200 Map COGs.
// Same cell edges as worldcover.js. One packed nibble per 4 x 2 source block.
import {mkdir,writeFile} from 'node:fs/promises';
import {inflateSync,deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {WORLD_COVER_CLASSES} from '../src/scenery/vegetation/worldcover.js';

const out='public/vegetation/region';
await mkdir(out,{recursive:true});
const meta={credit:'ESA WorldCover 10 m 2021 v200, CC BY 4.0, https://doi.org/10.5281/zenodo.7254221',
  changes:'Modal 4 x 2 class, water wins ties, nibble-packed and deflated',sources:[],tiles:{}};
const sha=b=>createHash('sha256').update(b).digest('hex');
const code=new Uint8Array(256).fill(255);
WORLD_COVER_CLASSES.forEach((v,i)=>code[v]=i);
for(const lat of [60,63])for(const lon of [6,9,3,12]){
  const url='https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N'+lat+'E'+String(lon).padStart(3,'0')+'_Map.tif';
  if(lat===63&&lon===3)continue; // Offshore, no ESA COG.
  console.log(url);
  const r=await fetch(url,{signal:AbortSignal.timeout(120000)});
  assert.equal(r.status,200);
  const b=Buffer.from(await r.arrayBuffer());
  meta.sources.push({url,etag:r.headers.get('etag')});
  assert.equal(b.readUInt32LE(0),0x002a4949);
  const tags={},ifd=b.readUInt32LE(4);
  for(let i=0;i<b.readUInt16LE(ifd);i++){
    const p=ifd+2+12*i;
    tags[b.readUInt16LE(p)]=b.readUInt32LE(p+8);
  }
  const n=tags[322],cols=Math.ceil(36000/n);
  assert.deepEqual([tags[256],tags[257],tags[258],tags[259],tags[277],tags[317],tags[323],n%8],[36000,36000,8,8,1,1,n,0]);
  assert.equal(b.readDoubleLE(tags[33922]+24),lon);
  assert.equal(b.readDoubleLE(tags[33922]+32),lat+3);
  const tiles=new Map(),counts=new Uint8Array(16);
  for(let row=0;row<cols;row++)for(let col=0;col<cols;col++){
    const offset=(row*cols+col)*4,start=b.readUInt32LE(tags[324]+offset);
    const tile=inflateSync(b.subarray(start,start+b.readUInt32LE(tags[325]+offset)));
    assert.equal(tile.length,n*n);
    for(let j=0;j<n&&j+row*n<36000;j+=2){
      const y=(lat+3)*6000-(j+row*n)/2-1,ty=Math.floor(y/1500);
      if(ty<240||ty>=257)continue;
      let last=-1,data;
      for(let i=0;i<n&&i+col*n<36000;i+=4){
        const x=lon*3000+(i+col*n)/4,tx=Math.floor(x/1500);
        if(tx<8||tx>=25)continue;
        if(last!==tx){
          last=tx;
          const key=tx+'_'+ty;
          if(!tiles.has(key))tiles.set(key,Buffer.alloc(1125000));
          data=tiles.get(key);
        }
        const index=(1499-y%1500)*750+((x%1500)>>1);
        let winner=0,max=0;
        for(let k=0;k<8;k++){
          const c=code[tile[j*n+i+(k&3)+(k>=4?n:0)]];
          if(c===255)throw Error('unknown class');
          const score=++counts[c];
          if(score>max||score===max&&c===8){winner=c;max=score;}
        }
        counts.fill(0);
        data[index]|=winner<<((x&1)*4);
      }
    }
  }
  for(const [key,data] of tiles){
    const packed=deflateSync(data);
    meta.tiles[key]=sha(packed);
    await writeFile(out+'/'+key+'.bin',packed);
  }
  console.log(tiles.size,'tiles');
}
assert.equal(Object.keys(meta.tiles).length,269);
await writeFile(out+'/index.json',JSON.stringify(meta,null,2)+'\n');
