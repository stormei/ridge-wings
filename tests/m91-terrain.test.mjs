import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {createTerrainLayer,terrainStyle,terrainTile} from '../src/rendering/babylon/terrain.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {createTerrainMorpher} from '../src/scenery/terrain/terrain-morph.js';
import {enableTerrainVisibility} from '../src/scenery/terrain/terrain-visibility.js';

test('flight terrain dependencies including worker entry points stay free of Three.js',()=>{
 const files=new Set(['grid','morph','focus','stream','surface','tile-loader','visibility','transition','residency']
  .map(name=>'../src/scenery/terrain/terrain-'+name+'.js').concat([
   '../src/rendering/babylon/terrain.js','../src/scenery/terrain/site-terrain.js',
   '../src/scenery/bjorli/bjorli-horizon.js','../src/scenery/andalsnes/andalsnes-dtm.js'
  ]).map(f=>new URL(f,import.meta.url).href));
 for(const file of files){
  const text=readFileSync(new URL(file),'utf8');
  for(const [,id] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)['"]([^'"]+)['"]/g)){
   assert.doesNotMatch(id,/^(?:three(?:\/|$)|@takram\/three-)/,file);
   if(id.startsWith('.')&&/\.[cm]?[jt]s$/.test(id))files.add(new URL(id,file).href);
  }
 }
 for(const name of ['grid','morph'])assert.ok([...files].some(f=>f.endsWith('/terrain-'+name+'-worker.js')));
});

test('native terrain shares GPU buffers, retains full picking geometry and releases both views',async t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const materials=createMaterialLibrary(scene);
 const camera={view:Matrix.Identity(),projection:Matrix.Scaling(.01,.01,.01),layers:{mask:1}};
 let visible=true;
 const renderer={scene,materials,frame:1,frustum:{intersectsSphere:()=>visible},
  lakeMirror:{active:true,includes:()=>true,view:{...camera},draws:[]}};
 const layer=createTerrainLayer(renderer),morph=createTerrainMorpher({workerFactory:()=>null});
 t.after(()=>{morph.dispose();layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 const n=96,count=(n+1)**2,xyz=new Float32Array(3*count),index=gridIndices(n);
 for(let i=0;i<count;i++){xyz[3*i]=i%(n+1);xyz[3*i+2]=Math.floor(i/(n+1));}
 const g=terrainSurface(xyz,new Float32Array(4*count).fill(1),new Float32Array(count),new Float32Array(2*count),index);
 const style=terrainStyle({roughness:.88}),tile=terrainTile(g,style);
 const lod={name:'near',key:'original',segments:n,mesh:tile,baseHeights:new Float32Array(count),
  bounds:{minX:0,maxX:n,minZ:0,maxZ:n}};
 await morph.prepare(lod,[lod]);
 enableTerrainVisibility(tile,n,camera,true);
 layer.add(tile);
 layer.submit(camera);
 const rear=renderer.lakeMirror.draws[0],main=scene.meshes.find(m=>m!==rear);
 assert.ok(rear&&main&&main.isVisible);
 const gpu=main.geometry;
 assert.equal(gpu,rear.geometry);
 assert.equal(main.material,rear.material);
 assert.equal(g.index.array,index);
 assert.equal(main.subMeshes[0].indexStart,0);
 assert.equal(rear.subMeshes[0].indexStart,index.length);
 assert.equal(main.subMeshes[0].indexCount,index.length);
 const uv=gpu.getVertexBuffer('uv');
 lod.baseHeights=new Float32Array(count).fill(14);
 await morph.prepare(lod,[lod],g);
 renderer.frame++;layer.submit(camera);
 assert.equal(main.geometry,gpu);
 assert.equal(gpu.getVertexBuffer('uv'),uv);
 assert.equal(gpu.getVerticesData('position')[1],14);
 assert.equal(layer.pick({origin:{x:10,y:20,z:10},direction:{x:0,y:-1,z:0}}).y,14);
 visible=false;renderer.lakeMirror.active=false;
 layer.submit(camera);
 assert.ok(!main.isVisible&&!rear.isVisible);
 layer.remove(tile);style.dispose();
 assert.ok(gpu.isDisposed()&&main.isDisposed()&&rear.isDisposed());
 assert.equal(scene.meshes.length,0);
});

test('standalone TIFF decoder preserves signed elevations, byte order and missing heights',async()=>{
 const {decodeCityHeights}=await import('../src/scenery/molde/molde-city-dtm.js');
 // One uncompressed 2 × 2 float strip. Encode independently of the reader.
 for(const le of [true,false]){
  const fields=[[256,4,2],[257,4,2],[258,3,32],[259,3,1],[262,3,1],[273,4,136],[277,3,1],[278,4,2],[279,4,16],[339,3,3]];
  const data=new DataView(new ArrayBuffer(152));
  data.setUint16(0,le?0x4949:0x4d4d);
  data.setUint16(2,42,le);data.setUint32(4,8,le);data.setUint16(8,fields.length,le);
  fields.forEach(([tag,type,value],i)=>{
   const offset=10+i*12;
   data.setUint16(offset,tag,le);data.setUint16(offset+2,type,le);data.setUint32(offset+4,1,le);
   if(type===3)data.setUint16(offset+8,value,le);
   else data.setUint32(offset+8,value,le);
  });
  [-1.5,0,583.25,NaN].forEach((h,i)=>data.setFloat32(136+4*i,h,le));
  assert.deepEqual([...decodeCityHeights(data.buffer,2)],[-15,0,5833,-32768]);
 }
});
