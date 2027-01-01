// Node-only. First run norwegian-trees.py against the licensed tree scans.
// Both atlas banks are projections of the exact near meshes packed here.
import {readFileSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {bakeTree} from './botanical-mesh.mjs';
import {bakeAtlas} from './botanical-atlas.mjs';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';

const sources=JSON.parse(readFileSync(process.argv.slice(2).find(arg=>arg!=='--check')??'tmp/no40/masters.json'));
const near=[],chunks=[Buffer.from('RWB1')];
for(let kind=0;kind<5;kind++){
 const family=sources[Math.min(kind,2)];
 near.push([]);
 for(let level=0;level<2;level++)for(let variant=0;variant<4;variant++){
  const master=family.variants?.[variant-1]??family;
  const tree=bakeTree(master,kind,level,variant);
  const {position,normal,uv,part,index}=tree;
  const n=part.length;
  assert.ok(n>0&&n<=65535&&index.length%3===0&&index.every(i=>Number.isInteger(i)&&i>=0&&i<n));
  assert.ok(position.length===3*n&&normal.length===3*n&&uv.length===2*n);
  if(!level)near[kind].push(tree);
  chunks.push(Buffer.from(new Uint32Array([n,index.length]).buffer));
  for(const channel of [position,normal,uv,part]){
   assert.ok(channel.every(Number.isFinite));
   chunks.push(Buffer.from(new Float32Array(channel).buffer));
  }
  chunks.push(Buffer.from(new Uint16Array(index).buffer));
  if(index.length%2)chunks.push(Buffer.alloc(2));
  console.log(kind,level,variant,n,'vertices',index.length/3,'triangles');
 }
}
const data=Buffer.concat(chunks);
decodeBotanical(data);
const output='public/vegetation/botanical-models.bin';
const packed=deflateSync(data,{level:9});
if(process.argv.includes('--check'))assert.ok(packed.equals(readFileSync(output)));
else writeFileSync(output,packed);
await bakeAtlas((kind,variant)=>near[kind][variant]);
