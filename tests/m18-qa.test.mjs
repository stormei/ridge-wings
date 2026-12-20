import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {bindCoast} from '../src/rendering/babylon/coast.js';

test('M18 terrain packing preserves both tile channels when one neighbour changes and the shelf refreshes',()=>{
 const engine=new NullEngine();
 const scene=new Scene(engine);
 try{
  const pixels=(w,h,k)=>new Uint8Array(w*h).fill(k);
  const slot=(size,key)=>({loaded:{value:1},texture:{value:{image:{data:pixels(size,size,key)}}},bounds:{value:{}},key:String(key)});
  const coast={mask:{value:{image:{data:pixels(2560,2048,200)}}},bounds:{value:{}},loaded:{value:1},revision:1,
   slots:Array.from({length:9},(_,i)=>slot(2050,10+i))};
  const lake={texture:{image:{data:pixels(64,64,20),width:64,height:32},version:1},detail:{bytes:pixels(1024,2048,66)}};
  coast.lake=lake;
  const uploads=[];
  engine.updateTextureData=(_,bytes,x,y,w,h)=>{
   const {width,height}=coast.layout;
   assert(x>=0&&y>=0&&x+w<=width&&y+h<=height);
   assert.equal(bytes.byteLength,w*h*2);
   uploads.push([x,y,w,h,bytes[0],bytes[1],bytes.at(-2),bytes.at(-1)]);
  };
  const bind=layer=>bindCoast({updateFloat4(){},setTexture(){}},coast,layer,scene);
  bind(null);
  bind(lake);
  const {top}=coast.layout;
  assert.equal(uploads.length,8);
  assert(uploads.some(([x,y,w,h,r,,end])=>x===2050&&y===top+4100&&w===2560&&h===2048&&r===200&&end===200));
  bind(lake);assert.equal(uploads.length,8);
  coast.slots[3]=slot(2050,41);
  coast.revision++;
  lake.detail.bytes=pixels(1024,2048,99);
  bind(lake);
  assert.deepEqual(uploads.slice(8),[[64,0,1024,1024,99,99,99,99],[2050,top,2050,2050,12,41,12,41]]);
 }finally{scene.dispose();engine.dispose();}
});
