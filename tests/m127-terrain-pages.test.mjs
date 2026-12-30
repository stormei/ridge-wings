import assert from 'node:assert/strict';
import test from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {createTerrainLayer,terrainTile} from '../src/rendering/babylon/terrain.js';
import {createTerrainAtlas,terrainPagePlan} from '../src/rendering/babylon/terrain-atlas.js';

test('base DEM shares exact UV layouts, detaches revised attributes and retains through sibling disposal',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),dataset={},selected=[];
 const renderer={scene,frame:1,domElement:{dataset},
  mainView:{activeCamera:{position:{x:0,y:0,z:40000},projection:{m:[1,0,0,0,0,1]},sceneryJitter:{x:.001,y:0}}},
  frustum:{intersectsSphere:()=>true},
  sceneryVisibility:{add:(mesh,tile)=>selected.push({mesh,tile})}};
 const layer=createTerrainLayer(renderer);
 t.after(()=>{layer.dispose();scene.dispose();engine.dispose();});
 function tile(uv,base=true){
  const surface=terrainSurface([0,0,0,1,0,0,0,0,1],new Float32Array(12).fill(1),[0,0,0],uv,[0,2,1]);
  surface.computeVertexNormals();
  const result=terrainTile(surface,{userData:{},bind:()=>null,dispose(){}});
  result.userData.baseTerrain=base;
  layer.add(result);
  return result;
 }
 const a=tile([0,0,0,1,1,0]),b=tile([0,0,0,1,1,0]),c=tile([1,1,0,1,1,0]);
 tile([0,0,0,1,1,0],false);
 const submit=()=>{selected.length=0;layer.submit({layers:{mask:1}});};
 submit();
 assert.deepEqual(selected.map(r=>r.tile),[a,b,c]);
 assert.ok(a.userData.terrainPadding>=40&&a.userData.terrainPadding<41);
 const buffer=tile=>selected.find(r=>r.tile===tile).mesh.geometry.getVertexBuffer('uv').getBuffer();
 const original=buffer(a);
 assert.ok(original);
 assert.equal(buffer(b),original);
 assert.notEqual(buffer(c),original);
 assert.equal(JSON.parse(dataset.terrainPages).savedBytes,24);
 const uv=a.geometry.attributes.uv;
 uv.array=new Float32Array(6).fill(.3);
 uv.needsUpdate=true;
 submit();
 assert.notEqual(buffer(a),original);
 assert.equal(buffer(b),original);
 layer.remove(a);
 submit();
 assert.equal(buffer(b),original);
 layer.remove(b);
 submit();
 assert.equal(JSON.parse(dataset.terrainPages).bytes,0);
});

test('sparse publication refreshes the entire changed page and feather while preserving sharp neighbours',()=>{
 const prior={x:10,y:40,fade:.035,allDirty:true,missing:['11/41']};
 const next={...prior,allDirty:false,missing:[]};
 const plan=terrainPagePlan(1024,prior,next);
 assert.equal(plan.reused,(1024-2*36)**2-256**2);
 assert.ok(plan.patches.some(r=>r.x===256&&r.y===256&&r.width===256&&r.height===256));
 const move=terrainPagePlan(1024,prior,{...next,x:11,allDirty:true,missing:['13/42']});
 assert.ok(move.patches.some(r=>r.x===512&&r.y===512));
 assert.equal(move.dx,256);
 for(const a of [{missing:null},{missing:undefined},{missing:[]},{fade:.2},{x:30}]){
  assert.equal(terrainPagePlan(1024,{...prior,...a},next),null);
 }
});

for(const flipY of [true,false])test('stationary native imagery repairs honour the upload budget and orientation '+flipY,()=>{
 const n=1024,data=new Uint8Array(n*n),image={width:n,height:n};
 const gpu={usage:3},dataset={};
 const internal={_hardwareTexture:{underlyingResource:gpu},generateMipMaps:true};
 const entry={width:n,height:n,texture:{getInternalTexture:()=>internal}};
 const prior={x:2,y:3,fade:.035,allDirty:true,missing:['3/4']};
 const source={version:1,flipY,image,userData:{terrainAtlas:prior}};
 let mips=0;
 const atlas=createTerrainAtlas({_device:{queue:{
  copyExternalImageToTexture({origin:[x,y],flipY},dst,[w,h]){
   assert.equal(dst.texture,gpu);
   assert.deepEqual(dst.origin,[x,flipY?n-y-h:y]);
   for(let j=y;j<y+h;j++)data.fill(1,j*n+x,j*n+x+w);
  }
 }},generateMipmaps(){mips++;},getRenderingCanvas:()=>({dataset})});
 atlas.record(entry,source);
 source.version++;
 source.userData.terrainAtlas={...prior,allDirty:false,missing:[]};
 const incoming=(n*n-(n-72)**2+256**2)*4;
 assert.equal(atlas.prepareHidden(1,incoming-1),false);
 assert.equal(atlas.prepareHidden(1,incoming),true);
 assert.equal(data.reduce((a,v)=>a+v,0)*4,incoming);
 assert.equal(data[400*n+400],1);
 assert.equal(data[400*n+600],0);
 assert.equal(mips,1);
 const stats=JSON.parse(dataset.terrainAtlas);
 assert.equal(stats.pageUpdates,1);
 assert.equal(stats.shiftCopies,0);
 assert.equal(stats.stagingBytes,0);
 assert.equal(stats.pageReuseBytes,n*n*4-incoming);
 atlas.release(entry);
 atlas.dispose();
 assert.equal(JSON.parse(dataset.terrainAtlas).liveAtlases,0);
});
