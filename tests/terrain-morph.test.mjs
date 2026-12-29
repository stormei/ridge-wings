import {GroundPart,groundGeometry,floats} from '../src/scenery/airfield/ground.js';
import {lerp,clamp} from '../src/scenery/terrain/terrain-math.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleLodSurfaceHeight} from '../src/scenery/terrain/terrain-clipmap.js';
import {createTerrainMorpher} from '../src/scenery/terrain/terrain-morph.js';
function ring(span,key){const segments=12,positions=[],indices=[];
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){const x=-span/2+span*i/segments,z=-span/2+span*j/segments;positions.push(x,Math.sin(x*.003)*35+Math.cos(z*.004)*20,z);}
 for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i,b=a+1,c=a+segments+1;indices.push(a,c,b,b,c,c+1);}
 const geometry=groundGeometry(positions,{indices,deferSurface:true});
 return {name:key.split('-')[0],mesh:new GroundPart(geometry),key,segments,bounds:{minX:-span/2,maxX:span/2,minZ:-span/2,maxZ:span/2},baseHeights:Float32Array.from({length:positions.length/3},(_,i)=>positions[i*3+1])};
}
function fullReference(lods){const active=lods.filter(l=>l.mesh.visible);
 for(const lod of lods){const p=lod.mesh.geometry.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,lod.baseHeights[i]);}
 for(let level=active.length-2;level>=0;level--){const fine=active[level],coarse=active[level+1],p=fine.mesh.geometry.attributes.position,b=fine.bounds,band=Math.min(900,Math.max(80,Math.min(b.maxX-b.minX,b.maxZ-b.minZ)*.055));
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),edge=Math.min(x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z);if(edge>=band)continue;const height=sampleLodSurfaceHeight(coarse,x,z);if(height===null)continue;const q=clamp(edge/band,0,1);p.setY(i,lerp(fine.baseHeights[i],height,1-q*q*(3-2*q)));}
 }
 for(const l of active){l.mesh.geometry.computeVertexNormals();l.mesh.geometry.computeBoundingSphere();}
}
const sphereValues=({center:{x,y,z},radius})=>[x,y,z,radius];
function compare(a,b){for(let i=0;i<a.length;i++)if(a[i].mesh.visible){for(const name of ['position','normal'])assert.deepEqual(a[i].mesh.geometry.attributes[name].array,b[i].mesh.geometry.attributes[name].array);assert.deepEqual(sphereValues(a[i].mesh.geometry.boundingSphere),sphereValues(b[i].mesh.geometry.boundingSphere));}}
test('fine-only tile replacement leaves coarse buffers untouched and matches full rebuild exactly',()=>{
 const a=[ring(1000,'near'),ring(3000,'middle'),ring(9000,'far')],b=[ring(1000,'near'),ring(3000,'middle'),ring(9000,'far')],update=createTerrainMorpher();
 assert.equal(update(a),3);fullReference(b);compare(a,b);
 const versions=a.map(l=>l.mesh.geometry.attributes.normal.version);
 a[0]=ring(1100,'near-new');b[0]=ring(1100,'near-new');assert.equal(update(a),1);fullReference(b);compare(a,b);
 assert.equal(a[1].mesh.geometry.attributes.normal.version,versions[1]);assert.equal(a[2].mesh.geometry.attributes.normal.version,versions[2]);
 assert.equal(update(a),0);
 a[2]=ring(9500,'far-new');b[2]=ring(9500,'far-new');assert.equal(update(a),3);fullReference(b);compare(a,b);
 a[1].mesh.visible=b[1].mesh.visible=false;assert.equal(update(a),1);fullReference(b);compare(a,b);
 a[1].mesh.visible=b[1].mesh.visible=true;assert.equal(update(a),1);fullReference(b);compare(a,b);
});
test('prepared replacement matches synchronous terrain byte for byte and commits without another rebuild',async()=>{
 const a=[ring(1000,'near'),ring(3000,'middle'),ring(9000,'far')],b=[ring(1000,'near'),ring(3000,'middle'),ring(9000,'far')],update=createTerrainMorpher();update(a);fullReference(b);
 const replacement=ring(1100,'near-new');await update.prepare(replacement,a);a[0]=replacement;b[0]=ring(1100,'near-new');
 assert.equal(update(a),0);fullReference(b);compare(a,b);update.dispose();
});
test('focus preserves parent contact through treeline and only refines the alpine interior',async()=>{
 const update=createTerrainMorpher({workerFactory:()=>null});
 const parent=ring(3000,'outer'),rings=[parent],treeline=1080-583;
 for(const [height,delta,weight] of [[400,20,0],[treeline,20,0],[treeline+10,-20,0],[treeline+80,20,.5],[treeline+160,20,1]]){
  parent.baseHeights=new Float32Array(parent.baseHeights.length).fill(height);
  assert.equal(update(rings),1);
  const revision=update.revision,focus=ring(1000,'focus');
  focus.focusTreeline=treeline;
  focus.baseHeights.fill(height+delta);
  await update.prepare(focus,[focus,parent]);
  assert.equal(update.revision,revision);
  assert.equal(update(rings),0);
  assert.equal(sampleLodSurfaceHeight(focus,0,0),height+delta*weight);
  assert.equal(sampleLodSurfaceHeight(focus,500,0),height);
  assert.equal(focus.mesh.geometry.boundingBox.max.y,height+delta*weight);
 }
 update.dispose();
});
test('focus vertices follow actual sloping parent triangles when no treeline is configured',async()=>{
 const update=createTerrainMorpher(),parent=ring(3100,'outer'),focus=ring(900,'focus');
 update([parent]);
 const revision=update.revision;
 focus.baseHeights.fill(800);
 await update.prepare(focus,[focus,parent]);
 const p=focus.mesh.geometry.attributes.position;
 for(let i=0;i<p.count;i++){
  assert.equal(p.getY(i),Math.fround(sampleLodSurfaceHeight(parent,p.getX(i),p.getZ(i))));
 }
 assert.equal(update.revision,revision);
 update.dispose();
});
test('parent changed during preparation retries before publishing',async()=>{
 const {prepareTerrainChain}=await import('../src/scenery/terrain/terrain-morph-kernel.js');let sent=0;
 const a=[ring(1000,'near'),ring(3000,'middle'),ring(9000,'far')];
 const worker={postMessage({id,input}){sent++;setTimeout(()=>{if(sent===1){a[1]=ring(3500,'middle-new');update(a);}worker.onmessage({data:{id,result:prepareTerrainChain(input)}});},0);},terminate(){}};
 const update=createTerrainMorpher({workerFactory:()=>worker});update(a);const replacement=ring(1100,'near-new');await update.prepare(replacement,a);a[0]=replacement;
 assert.equal(sent,2);assert.equal(update(a),0);const b=[ring(1100,'near-new'),ring(3500,'middle-new'),ring(9000,'far')];fullReference(b);compare(a,b);update.dispose();
});
test('coarse replacement prepares dependent finer normals before an atomic commit',async()=>{
 const update=createTerrainMorpher(),a=[ring(1000,'near'),ring(3000,'middle'),ring(9000,'far')];update(a);
 const replacement=ring(9500,'far-new');await update.prepare(replacement,a);a[2]=replacement;
 const b=[ring(1000,'near'),ring(3000,'middle'),ring(9500,'far-new')];fullReference(b);compare(a,b);assert.equal(update(a),0);update.dispose();
});
test('retained Bjorli ring updates ground and finer dependants without changing topology or attribute identities',async()=>{
 const update=createTerrainMorpher(),a=[ring(1000,'near'),ring(3000,'middle'),ring(9000,'far')];update(a);
 const replacement=ring(3500,'middle-new'),resident=a[1].mesh.geometry;
 for(const g of [resident,replacement.mesh.geometry])g.attributes.biome=floats(new Float32Array(169),1);
 replacement.mesh.geometry.attributes.biome.array.fill(4);
 const {position,normal,biome}=resident.attributes,index=resident.index;
 await update.prepare(replacement,a,resident);
 a[1]={...replacement,mesh:a[1].mesh};
 assert.equal(resident.index,index);assert.equal(resident.attributes.position,position);
 assert.equal(resident.attributes.normal,normal);assert.equal(resident.attributes.biome,biome);
 assert.equal(biome.getX(10),4);
 const b=[ring(1000,'near'),ring(3500,'middle-new'),ring(9000,'far')];
 fullReference(b);compare(a,b);assert.equal(update(a),0);
 assert.equal(sampleLodSurfaceHeight(a[1],650,-420),sampleLodSurfaceHeight(b[1],650,-420));
 update.dispose();
});
test('a worker error releases all concurrent ring jobs for fallback', {timeout:2000},async()=>{
 const calls=[];
 const worker={postMessage({id}){calls.push(id);if(calls.length===2)queueMicrotask(()=>worker.onmessage({data:{id,error:'failure'}}));},terminate(){}};
 const update=createTerrainMorpher({workerFactory:()=>worker});
 const near=ring(1000,'near'),far=ring(8000,'far');
 await Promise.all([update.prepare(near,[near]),update.prepare(far,[far])]);
 assert.equal(update.stats.mainThreadJobs,2);
 assert.equal(update([near]),0);assert.equal(update([far]),0);
 update.dispose();
});

test('waiting for a frame slot leaves the visible ring intact and retries if a dependant changed',async()=>{
 const update=createTerrainMorpher(),a=[ring(1000,'near'),ring(3000,'middle'),ring(9000,'far')];
 update(a);
 const prior=a[0].mesh.geometry.attributes.position.array;
 const replacement=ring(9500,'far-new');
 let attempt=0;
 await update.prepare(replacement,a,null,async()=>{
  if(++attempt!==1)return;
  await Promise.resolve();
  assert.equal(a[0].mesh.geometry.attributes.position.array,prior);
  a[0]=ring(1100,'near-new');update(a);
 });
 assert.equal(attempt,2);
 assert.equal(update.stats.staleRetries,1);
 a[2]=replacement;
 const b=[ring(1100,'near-new'),ring(3000,'middle'),ring(9500,'far-new')];fullReference(b);compare(a,b);
 update.dispose();
});

test('M27 regular grid stitching preserves normals and can cancel before resident publication',async()=>{
 const a=ring(1000,'near-a'),b=ring(1000,'near-b'),parent=ring(2300,'middle');
 const update=createTerrainMorpher();
 b.mesh.geometry.userData.regularTerrainGrid=true;
 await update.prepare(a,[a,parent]);
 await update.prepare(b,[b,parent]);
 compare([a],[b]);
 assert.equal(update.stats.savedIndexBytes,b.mesh.geometry.index.array.byteLength);
 const resident=a.mesh.geometry,version=resident.attributes.position.version;
 let obsolete=false;
 const result=await update.prepare(b,[b,parent],resident,async()=>{obsolete=true;},()=>obsolete);
 assert.equal(result,false);
 assert.equal(resident.attributes.position.version,version);
});
