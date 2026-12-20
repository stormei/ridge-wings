import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {prepareHydroTile,lakeLevel} from '../src/scenery/water/hydro-tile.js';
import {shoreWindow,regionalShore} from '../src/scenery/water/regional-shore.js';

function sample(field,x,z){
 return field.data[Math.floor((z-field.z)/4)*1024+Math.floor((x-field.x)/4)];
}
const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
function fixture(){
 const polygon={outer:rect(-2400,-800,2400,800),holes:[rect(-40,-40,40,40),rect(2064,-40,2160,40)]};
 const tiles=new Map();
 for(const id of ['-1_-1','0_-1','-1_0','0_0']){
  const {mask}=prepareHydroTile({lakes:[{id:'a',elevation:425,polygons:[polygon]}],rivers:[]},id);
  tiles.set(id,mask);
 }
 return tiles;
}
test('regional shoreline spans all four tile quadrants and preserves dry islands and graded margins',()=>{
 const field=regionalShore(shoreWindow({x:0,z:0},fixture()));
 assert.equal(field.data.byteLength,1024*1024);
 assert.equal(field.size,4096);
 assert.equal(sample(field,0,0),0);
 for(const sign of [-1,1]){
  for(const distance of [2,6,10,46,106,122]){
   const value=sample(field,sign*(40+distance),2);
   assert(Math.abs(value*128/255-distance)<.26);
  }
  assert.equal(sample(field,sign*202,2),255);
  assert.equal(sample(field,2,sign*202),255);
  assert.equal(sample(field,2,sign*810),0);
 }
 assert(Math.abs(sample(field,50,50)*128/255-(Math.hypot(12,12)-2))<.26);
});
test('worker anchor shifts preserve every overlapping sample, including the off-window bank halo',()=>{
 const tiles=fixture(),a=shoreWindow({x:0,z:0},tiles);
 assert.equal(shoreWindow({x:230,z:-180},tiles).key,a.key);
 const first=regionalShore(a),second=regionalShore(shoreWindow({x:512,z:0},tiles));
 for(let j=0;j<1024;j++){
  const row=j*1024;
  assert.deepEqual(first.data.subarray(row+128,row+1024),second.data.subarray(row,row+896));
 }
 assert(sample(first,2046,2)<50);
 tiles.delete('0_0');
 assert.notEqual(shoreWindow({x:0,z:0},tiles).key,a.key);
});

test('Upland lake uses the same axes and wet interior as the regional M14 grid',()=>{
 const origin={x:197370,z:18430},tiles=new Map();
 for(const id of ['9_0','9_1']){
  const {lakes}=JSON.parse(gunzipSync(readFileSync('public/scenery/m14/'+id+'.json.gz')));
  tiles.set(id,prepareHydroTile({lakes,rivers:[]},id).mask);
 }
 const field=regionalShore(shoreWindow(origin,tiles));
 assert.equal(lakeLevel(tiles,origin.x,origin.z),768);
 assert(sample(field,origin.x,origin.z)>0);
 for(let x=field.x+2;x<field.x+4096;x+=52)for(let z=field.z+2;z<field.z+4096;z+=52){
  assert.equal(sample(field,x,z)>0,lakeLevel(tiles,x,z)!==null);
 }
});

test('Lesjaskogsvatnet optics work independently of the regional terrain masks',()=>{
 const masks=new Map();
 const field=regionalShore(shoreWindow({x:6800,z:839},masks));
 assert(sample(field,6800,839)>0);
 assert.equal(sample(field,6800,689),0);
 assert.equal(lakeLevel(masks,6800,839),null);
});

test('shore bridge bounds outstanding work, retries worker errors and ignores late replies',async t=>{
 const {Group,MeshBasicMaterial}=await import('three');
 const {createRegionalHydro}=await import('../src/scenery/water/regional-hydro.js');
 const requests=[];
 let worker;
 const previous=globalThis.Worker;
 t.after(()=>{if(previous)globalThis.Worker=previous;else delete globalThis.Worker;});
 globalThis.Worker=class{
  constructor(){worker=this;}
  postMessage(request){
   if(request.id==='shore')requests.push(request);
   else this.onmessage({data:{id:request.id,tile:prepareHydroTile({lakes:[],rivers:[]},request.id)}});
  }
  terminate(){}
 };
 t.mock.method(globalThis,'fetch',async url=>new Response(url.endsWith('manifest.json')?
  JSON.stringify({span:20000,tiles:['0_0']}):''));
 const lakeMaterial=new MeshBasicMaterial();
 const hydro=createRegionalHydro({scene:new Group(),lakeMaterial,revision:()=>0});
 await new Promise(r=>setImmediate(r));
 const viewer={x:6800,z:839};
 hydro.update(viewer,1);hydro.update(viewer,2);
 assert.equal(requests.length,1);
 worker.onmessage({data:{id:'shore',error:'forced'}});
 hydro.update(viewer,3);
 assert.equal(requests.length,2);
 const result=regionalShore(requests[1].shore);
 worker.onmessage({data:{id:'shore',shore:result}});
 assert.equal(lakeMaterial.userData.regionalShore.revision,1);
 hydro.update(viewer,4);
 assert.equal(requests.length,2);
 hydro.update({...viewer,x:8500},5);
 assert.equal(requests.length,3);
 hydro.dispose();
 worker.onmessage({data:{id:'shore',shore:result}});
 assert.equal(lakeMaterial.userData.regionalShore,undefined);
 lakeMaterial.dispose();
});
