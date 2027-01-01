import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {bakeGeometry,encodePages} from '../scripts/te2-geometry.mjs';
import {loadGeometry,prepareGeometry,geometryDigest,geometryPath} from '../src/scenery/bjorli/te2-geometry.js';
import {fieldCells,displacementAt,reliefInfluence,overlapsSurvey} from '../src/scenery/bjorli/te2-displacement.js';
import {createTerrainMorpher} from '../src/scenery/terrain/terrain-morph.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {terrainBlockBounds} from '../src/scenery/terrain/terrain-block-bounds.js';
import {sampleLodSurfaceHeight} from '../src/scenery/terrain/terrain-clipmap.js';
import {reliefGrid} from '../src/scenery/terrain/ground-relief.js';

test('bounded, pinned M2 bake and exact gutters across every internal axis',async()=>{
 const {packed,offsets,manifest}=bakeGeometry();
 assert.equal(manifest.geometry.sha256,geometryDigest);
 const field=await loadGeometry(url=>{
  assert.equal(url,geometryPath);
  return new Response(packed);
 });
 assert.equal(field.length,fieldCells);
 const cm=(i,j)=>Math.round(offsets[j*1000+i]*100)||0;
 for(let j=0;j<1000;j++)for(let i=0;i<1000;i++)
  assert.equal(Math.round(100*displacementAt(field,i-499.5,j-499.5)),cm(i,j));
 for(let d=250;d<1000;d+=250)for(let i=0;i<1000;i++){
  assert.ok(Math.abs(displacementAt(field,d-500,i-499.5)-(cm(d-1,i)+cm(d,i))/200)<1e-8);
  assert.ok(Math.abs(displacementAt(field,i-499.5,d-500)-(cm(i,d-1)+cm(i,d))/200)<1e-8);
 }
 assert.equal(displacementAt(field,500,0),0);
 offsets[0]=NaN;
 assert.throws(()=>encodePages(offsets),/displacement/);
});

test('invalid, stale and aborted displacement stays out of the render chain',async t=>{
 await assert.rejects(loadGeometry(()=>new Response(deflateSync(Buffer.alloc(fieldCells*2)))),/revision/);
 await assert.rejects(loadGeometry(()=>new Response(deflateSync(Buffer.alloc(8)))),/incomplete/);
 t.mock.method(console,'warn',()=>{});
 const offline=prepareGeometry(async()=>{throw Error('offline');});
 await offline.ready;
 assert.equal(offline.state,'fallback');
 assert.equal(offline.field,null);
 offline.dispose();
 const cancelled=prepareGeometry(async()=>new Int16Array(fieldCells));
 cancelled.dispose();
 await cancelled.ready;
 assert.equal(cancelled.state,'disposed');
 assert.equal(cancelled.field,null);
});

const bounds={minX:-90,maxX:90,minZ:-90,maxZ:90};
test('square and moving ring boundaries ease into unchanged parent geometry',()=>{
 assert.ok(overlapsSurvey(bounds));
 assert.ok(!overlapsSurvey({...bounds,minX:500,maxX:1200}));
 assert.equal(reliefInfluence(-78,0,bounds),0);
 assert.equal(reliefInfluence(0,78,bounds),0);
 assert.equal(reliefInfluence(0,0,bounds),1);
 const b={minX:-800,maxX:800,minZ:-800,maxZ:800};
 assert.equal(reliefInfluence(500,0,b),0);
 assert.equal(reliefInfluence(0,-482.5,b),.5);
 assert.equal(reliefInfluence(-465,0,b),1);
});

function ring(n=128){
 const points=new Float32Array(3*(n+1)**2);
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  const k=3*(j*(n+1)+i);
  points[k]=i*180/n-90;
  points[k+2]=j*180/n-90;
 }
 const g=terrainSurface(points,[],new Float32Array((n+1)**2),[],gridIndices(n));
 // An empty photographic thumbnail must not veto the precomputed field.
 const relief=reliefGrid({icao:'ENLB'},[],new Uint8Array(256*256*4));
 Object.assign(g.userData,{regularTerrainGrid:true,relief:{...relief,landform:true,geometryM2:true}});
 return {name:'near',bounds,segments:n,key:'A',mesh:{visible:true,geometry:g},baseHeights:new Float32Array((n+1)**2).fill(2)};
}

test('one immutable field survives restitch, WASM, failed worker recovery and synchronous publication',async t=>{
 const field=new Int16Array(fieldCells).fill(47);
 const slot={field,dispose(){}};
 const sync=createTerrainMorpher({geometryM2:slot,workerFactory:()=>null});
 const a=ring();
 a.mesh.geometry.userData.relief.adaptive=true;
 sync([a]);
 const original=a.mesh.geometry;
 assert.equal(sampleLodSurfaceHeight(a,0,0,true),2);
 assert.ok(Math.abs(sampleLodSurfaceHeight(a,0,0)-2.47)<1e-5);
 assert.equal(sampleLodSurfaceHeight(a,-90,0),2);
 sync.dispose();
 let copies=0,calls=0;
 const worker={terminate(){},postMessage(message,transfer){
  if(message.input.geometryM2)copies++;
  const data=structuredClone(message,{transfer});
  if(++calls===3)this.onerror();
  else self.onmessage({data});
 }};
 const prior=globalThis.self;
 t.after(()=>{if(prior===undefined)delete globalThis.self;else globalThis.self=prior;});
 globalThis.self={postMessage(message,transfer){worker.onmessage({data:structuredClone(message,{transfer})});}};
 t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)));
 await import('../src/scenery/terrain/terrain-morph-worker.js');
 const morph=createTerrainMorpher({geometryM2:slot,workerFactory:()=>worker});
 for(let i=0;i<3;i++){
  const r=ring();
  r.mesh.geometry.userData.relief.adaptive=true;
  await morph.prepare(r,[r]);
  const g=r.mesh.geometry;
  assert.deepEqual(g.attributes.position.array,original.attributes.position.array);
  assert.deepEqual(g.attributes.normal.array,original.attributes.normal.array);
  assert.deepEqual(g.userData.contactHeights,r.baseHeights);
  assert.deepEqual(g.boundingBox,original.boundingBox);
  assert.ok(g.userData.adaptive.triangles<2*r.segments**2);
  assert.deepEqual(g.userData.adaptive,original.userData.adaptive);
  assert.equal(slot.last.adaptive.triangles,g.userData.adaptive.triangles);
  if(i<2)assert.deepEqual(g.userData.terrainBlocks.data,terrainBlockBounds(g.attributes.position.array,r.segments));
 }
 assert.equal(morph.stats.wasmSurfaces,2);
 assert.equal(morph.stats.mainThreadJobs,1);
 assert.equal(copies,1);
 assert.equal(field.byteLength,2032128);
 morph.dispose();
});
