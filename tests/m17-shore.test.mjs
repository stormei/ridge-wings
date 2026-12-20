import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferAttribute,BufferGeometry} from 'three';
import {shoreWindow,nearWindow,regionalShore} from '../src/scenery/water/regional-shore.js';
import {prepareHydroTile} from '../src/scenery/water/hydro-tile.js';

function field(x,z,lakes,dem){
 const w=shoreWindow({x,z},new Map(),128);
 w.near=nearWindow(w,lakes,dem);
 return regionalShore(w);
}
function read(f,x,z){
 const i=2*(Math.floor(z-f.z-1536)*1024+Math.floor(x-f.x-1536));
 return [(f.detail[i]-128)*.5,f.detail[i+1]];
}

test('one metre triangle raster preserves two metre island, signed depth proxy and shifted overlap',()=>{
 const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
 const poly={outer:rect(-800,-700,0,700),holes:[rect(-21,-1,-19,1)]};
 const tile=prepareHydroTile({lakes:[{id:1,elevation:120,polygons:[poly]}],rivers:[]},'-1_0');
 const lakes=meshMap(tile);
 const grade=(x,z)=>800+.4*x;
 const a=field(0,0,lakes,grade),b=field(128,0,lakes,grade);
 assert.equal(a.detail.byteLength,2*1024**2);
 assert.deepEqual(read(a,-1,0),[.5,102]);
 assert.deepEqual(read(a,0,0),[-.5,102]);
 assert.deepEqual(read(a,-20,0),[-.5,102]);
 assert.deepEqual(read(a,-20,1),[.5,102]);
 assert.deepEqual(read(a,-160,0),[63.5,102]);
 assert.deepEqual(read(a,160,0),[-64,102]);
 for(let j=0;j<1024;j++){
  assert.deepEqual(a.detail.subarray(2*(j*1024+128),2*(j+1)*1024),
   b.detail.subarray(2*j*1024,2*(j*1024+896)));
 }
});

test('Lesjaskogsvatnet uses original shoreline without requiring NVE tiles',()=>{
 const f=field(6800,839,new Map(),()=>650);
 assert.ok(read(f,6800,839)[0]>0);
 assert.ok(read(f,6800,689)[0]<0);
 assert.equal(read(f,6800,839)[1],0);
 assert.equal(regionalShore(shoreWindow({x:6800,z:839},new Map())).detail,undefined);
});

function meshMap(tile){
 const lakes=new Map();
 for(const {key,positions,indices} of tile.meshes){
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(positions,3));
  geometry.setIndex(new BufferAttribute(indices,1));
  lakes.set(key,{mesh:{geometry}});
 }
 return lakes;
}

test('Eikesdalsvatnet signed field agrees with direct ring crossings across a regional tile edge',()=>{
 const data=JSON.parse(gunzipSync(readFileSync('public/scenery/m14/-1_-2.json.gz')));
 const lake=data.lakes.find(l=>l.id==='L1994-265149-0');
 const tile=prepareHydroTile({lakes:[lake],rivers:[]},'-1_-2');
 const f=field(-5080,-39950,meshMap(tile),()=>22);
 function contains(ring,x,z){
  let inside=false,[u,v]=ring.at(-1);
  for(const [a,b] of ring){
   if((v>z)!==(b>z)&&x<u+(a-u)*(z-v)/(b-v))inside=!inside;
   u=a;v=b;
  }
  return inside;
 }
 let wet=0,dry=0;
 for(let z=-40400.5;z<-39550;z+=17)for(let x=-5500.5;x<-4610;x+=19){
  const expected=lake.polygons.some(({outer,holes=[]})=>contains(outer,x,z)&&!holes.some(h=>contains(h,x,z)));
  assert.equal(read(f,x,z)[0]>0,expected,x+' / '+z);
  if(expected)wet++;else dry++;
 }
 assert.ok(wet&&dry);
});
