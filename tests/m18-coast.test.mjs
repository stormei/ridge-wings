import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGameplayCoastMask,sampleCoast,regionalTileAt} from '../src/scenery/water/gameplay-coast-mask.js';
import {bindCoast,coastLayout} from '../src/rendering/babylon/coast.js';

const image=(width,height,red=0)=>({value:{image:{width,height,data:new Uint8Array(width*height).fill(red)}}});
const layer=(texture,ready=1)=>({texture,bounds:{value:new THREE.Vector4(0,0,2,2)},loaded:{value:ready}});
test('North-to-south coverage, half texel interpolation, gutter and fallback',()=>{
 const mask=image(2,2);
 mask.value.image.data.set([255,255,0,0]);
 const coast={...layer(mask),mask,slots:[]};
 assert.equal(sampleCoast(coast,1,.99),true);
 assert.equal(sampleCoast(coast,1,1.01),false);
 assert.equal(sampleCoast(coast,-.1,0),false);
 const detail=image(4,4,0);
 detail.value.image.data.set([255,255],9);
 const slot=layer(detail);
 coast.slots.push(slot);
 assert.equal(sampleCoast(coast,1,.5),false);
 assert.equal(sampleCoast(coast,1,1.5),true);
 slot.loaded.value=0;
 assert.equal(sampleCoast(coast,1,.5),true);
 coast.loaded.value=0;
 assert.equal(sampleCoast(coast,1,.5),false);
});

test('ENLB shares the terrain slot with M17 and preserves the last overview byte and paired coastal channels',()=>{
 const mask=image(2560,2048,255),slots=Array.from({length:9},(_,i)=>({...layer(null,0),key:String(i)}));
 for(const i of [0,1,8])Object.assign(slots[i],layer(image(2050,2050,1+i)));
 const lake={texture:{version:1,image:{width:2286,height:1251,data:new Uint8Array(2286*1251*2)}},detail:{bytes:new Uint8Array(1024**2*2)}};
 const layout=coastLayout(lake);
 assert.deepEqual(layout,{width:4610,height:7401,top:1251});
 const coast={...layer(mask),mask,slots,atlas:{getInternalTexture(){}},layout,revision:1,staging:new Uint8Array(2560*2048*2)};
 const calls=[];
 const engine={updateTextureData(_,data,x,y,w,h){
  assert.equal(data.length,2*w*h);
  assert.ok(x+w<=layout.width&&y+h<=layout.height);
  calls.push([x,y,data.at(-2),data.at(-1)]);
 }};
 const bind=()=>bindCoast({updateFloat4(){},setTexture(name){assert.equal(name,'lakeMask');}},coast,lake,{getEngine:()=>engine});
 bind();bind();
 assert.deepEqual(calls,[[0,0,0,0],[2286,0,0,0],[2050,5351,255,0],[0,1251,1,2],[0,5351,9,2]]);
 slots[1].key='new';
 slots[1].texture=image(2050,2050,46);
 coast.revision++;
 bind();
 assert.deepEqual(calls.at(-1),[0,1251,1,46]);
});

test('Rapid route jumps cap loads, reject stale completions and stop on disposal',async t=>{
 const site={lat:62.235,lon:8.245278};
 const pending=[];
 t.mock.method(THREE.TextureLoader.prototype,'loadAsync',url=>new Promise(resolve=>pending.push({url,resolve})));
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:new Uint8Array([255,0,0,255])})})})};
 t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
 const coast=createGameplayCoastMask(site);
 const turn=()=>new Promise(resolve=>setImmediate(resolve));
 const finish=item=>item.resolve({image:{width:1,height:1},dispose(){}});
 finish(pending.shift());await coast.ready;
 assert.equal(pending.length,3);
 const point={x:-48000,z:-25000};
 coast.update(point);
 assert.equal(pending.length,3);
 pending.splice(0).forEach(finish);await turn();
 assert.ok(coast.slots.every(s=>!s.loaded.value));
 const {col,row}=regionalTileAt(site,point.x,point.z);
 assert.match(pending[0].url,new RegExp(col+'-'+row+'.png$'));
 finish(pending.shift());await turn();
 assert.equal(coast.slots.filter(s=>s.loaded.value).length,1);
 coast.dispose();
 pending.splice(0).forEach(finish);await turn();
 assert.equal(pending.length,0);
 assert.ok(coast.slots.every(s=>!s.loaded.value));
});

test('Failed detail loads retain the overview and retry without crossing a boundary',async t=>{
 const site={lat:62.745594,lon:7.267617};
 let centerRequests=0,now=1000;
 t.mock.method(Date,'now',()=>now);
 t.mock.method(console,'warn',()=>{});
 t.mock.method(THREE.TextureLoader.prototype,'loadAsync',async url=>{
  if(url.endsWith('/13-3.png')&&++centerRequests===1)throw new Error('unavailable');
  const size=url.endsWith('/overview.png')?1:4;
  return {image:{width:size,height:size},dispose(){}};
 });
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:(_,__,w,h)=>({data:new Uint8Array(w*h*4).fill(w===1?255:0)})})})};
 t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
 const coast=createGameplayCoastMask(site);
 t.after(()=>coast.dispose());
 await coast.ready;
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(coast.isSea(0,0),true);
 const point={x:0,z:0};
 now+=14999;coast.update(point);
 assert.equal(centerRequests,1);
 now++;coast.update(point);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(centerRequests,2);
 assert.equal(coast.isSea(0,0),false);
});
