import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createM8Ortho,drawOrtho,opaquePng,orthoDimensions,orthoFootprint} from '../src/scenery/terrain/m8-ortho.js';
import {createTerrainTileLoader} from '../src/scenery/terrain/terrain-tile-loader.js';

const url=(x=137076,y=72755,z=18)=>'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+z+'/'+y+'/'+x+'?blankTile=false';
const manifest={site:'ENLB',version:1,source:'fixture',epoch:'2025',licence:'test',attribution:'fixture',
 stepM:.25,image:'ortho.png',boundsEastSouthM:[-500,-500,500,500]};
const signal=new AbortController().signal;

test('ENLB XYZ addresses have continuous metre edges and the correct centre',()=>{
 const [w,n,e,s]=orthoFootprint(url());
 assert.ok(-3<w&&w<0&&-36<n&&n<-34&&e>68&&s>35);
 assert.equal(e,orthoFootprint(url(137077))[0]);
 assert.equal(s,orthoFootprint(url(137076,72756))[1]);
 assert.ok(Math.abs((e-w)/256-.278)<.001);
 assert.equal(orthoFootprint(url(1,2,15)),undefined);
 assert.equal(orthoFootprint(url().replace('arcgisonline.com','example.org')),undefined);
});

test('reject missing provenance, oversized images, invalid grid and arbitrary source paths',()=>{
 assert.deepEqual(orthoDimensions(manifest),[4000,4000]);
 for(const change of [{site:'ENVR'},{licence:null},{source:' '},{attribution:''},{epoch:'unknown'},
  {boundsEastSouthM:[0,0,-1,2]},{boundsEastSouthM:[0,0,1,4.01]},{stepM:.1},{image:'../other.png'}]){
  assert.throws(()=>orthoDimensions({...manifest,...change}));
 }
});

function fixture(){
 const calls=[],gradients=[],bitmap={};
 const context={drawImage(...args){calls.push([this.globalCompositeOperation,...args]);},
  createLinearGradient(...args){gradients.push(args);return {addColorStop(){}};},fillRect(){}};
 const canvas={getContext:()=>context,transferToImageBitmap:()=>bitmap};
 return {calls,gradients,bitmap,canvas};
}

test('partial tile retains holes over the original photo with world-space edge fade',()=>{
 const {calls,gradients,bitmap,canvas}=fixture(),image={},base={};
 assert.equal(drawOrtho(canvas,base,{image,manifest},[500,0,550,50]),base);
 assert.equal(calls.length,0);
 assert.equal(drawOrtho(canvas,base,{image,manifest},[-516,-516,-452,-452]),bitmap);
 assert.deepEqual(calls,[['copy',image,64,64,4000,4000],['destination-over',base,0,0,256,256]]);
 assert.deepEqual(gradients,[[64,0,192,0],[0,64,0,192]]);
});

test('one shared pack decode, transferred bitmap ownership and bounded lifetime',async t=>{
 const previous=globalThis.OffscreenCanvas;
 t.after(()=>{if(previous)globalThis.OffscreenCanvas=previous;else delete globalThis.OffscreenCanvas;});
 globalThis.OffscreenCanvas=class {constructor(){return fixture().canvas;}};
 let read=0,released=0,retired=0;
 const base=()=>({close(){released++;}});
 const ortho=createM8Ortho(base,async()=>{read++;return {manifest,image:{width:4000,height:4000,close(){retired++;}}};});
 await ortho.load('other',signal,false);
 assert.equal(read,0);
 await Promise.all([ortho.load(url(),signal,false),ortho.load(url(137077),signal,true)]);
 assert.equal(read,1);
 assert.equal(ortho.stats.tiles,2);
 assert.equal(ortho.stats.bytes,64e6);
 assert.equal(released,2);
 ortho.dispose();
 assert.equal(ortho.stats.bytes,0);
 assert.equal(retired,1);
});

test('failed local source leaves provider and parent fallback intact',async()=>{
 const image={},error=Object.assign(new Error('missing'),{status:404});
 const ortho=createM8Ortho((url,signal,predict)=>{if(predict)throw error;return image;},async()=>{throw Error('no pack');});
 assert.equal(await ortho.load(url(),signal,false),image);
 assert.equal(ortho.stats.state,'fallback');
 await assert.rejects(ortho.load(url(),signal,true),error);
 ortho.dispose();
});

test('worker propagates coverage evidence while leaving ordinary tile requests unchanged',async()=>{
 const sent=[];
 const worker={postMessage:m=>sent.push(m),terminate(){}};
 const tileLoader=createTerrainTileLoader(null,()=>worker);
 const ortho=createM8Ortho(tileLoader.load);
 const request=ortho.load(url(),signal,false);
 assert.equal(sent[0].ortho,true);
 const image={width:256};
 worker.onmessage({data:{id:sent[0].id,image,ortho:{state:'ready',tiles:1}}});
 assert.equal(await request,image);
 assert.equal(ortho.stats.tiles,1);
 const other=ortho.load('unrelated',signal,false);
 assert.equal(sent[1].ortho,false);
 worker.onmessage({data:{id:sent[1].id,image}});
 await other;
 assert.equal(ortho.stats.tiles,1);
 ortho.dispose();tileLoader.dispose();
});

test('only truecolour PNG without a colour key can skip the underlay',()=>{
 const data=new Uint8Array(64),v=new DataView(data.buffer);
 v.setUint32(0,0x89504e47);v.setUint32(4,0x0d0a1a0a);
 v.setUint32(8,13);v.setUint32(12,0x49484452);
 data[25]=2;v.setUint32(37,0x49444154);
 assert.equal(opaquePng(data),true);
 assert.equal(opaquePng(data.subarray(0,40)),false);
 data[25]=6;
 assert.equal(opaquePng(data),false);
 data[25]=2;v.setUint32(37,0x74524e53);v.setUint32(49,0x49444154);
 assert.equal(opaquePng(data),false);
});

test('opaque interior skips the base while edge and uncovered tiles keep it',async t=>{
 const previous=globalThis.OffscreenCanvas;
 t.after(()=>{if(previous)globalThis.OffscreenCanvas=previous;else delete globalThis.OffscreenCanvas;});
 const {canvas,bitmap}=fixture(),base={};
 globalThis.OffscreenCanvas=class {constructor(){return canvas;}};
 let reads=0;
 const ortho=createM8Ortho(()=>{reads++;return base;},async()=>({
  manifest,opaque:true,image:{width:4000,height:4000,close(){}}
 }));
 assert.equal(await ortho.load(url(),signal,false),bitmap);
 assert.equal(reads,0);
 assert.equal(await ortho.load(url(137082),signal,false),bitmap);
 assert.equal(await ortho.load(url(137085),signal,false),base);
 assert.equal(reads,2);
 assert.equal(ortho.stats.localOnly,1);
 assert.equal(ortho.stats.tiles,2);
 ortho.dispose();
});
