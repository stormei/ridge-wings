import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {mirrorTileVisible,reuseFlatCapture} from '../src/rendering/babylon/lake-mirror.js';
import {coastDiscard} from '../src/rendering/babylon/coast.js';
import {riverReflectionWGSL} from '../src/rendering/babylon/river-reflection.js';
import {waterFragment} from '../src/rendering/babylon/water.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {gridIndices} from '../src/scenery/terrain/terrain-grid-indices.js';
import {enableTerrainVisibility} from '../src/scenery/terrain/terrain-visibility.js';

test('submerged terrain is omitted only in the mirror and repacked as the plane moves',()=>{
 const n=96,xyz=new Float32Array((n+1)**2*3);
 for(let i=0;i<xyz.length/3;i++){
  xyz[3*i]=i%(n+1);
  xyz[3*i+1]=xyz[3*i]>64?20:0;
  xyz[3*i+2]=Math.floor(i/(n+1));
 }
 const index=gridIndices(n),g=terrainSurface(xyz,[],[],[],index);
 const tile={geometry:g,world:Matrix.Translation(0,5,0),userData:{}};
 const camera={view:Matrix.Identity(),projection:Matrix.Scaling(.01,.01,.01)};
 enableTerrainVisibility(tile,n,camera,true);
 function count(view){
  tile.onBeforeRender(null,null,view,g,{userData:{}});
  const size=g.drawRange.count;
  tile.onAfterRender();
  assert.equal(g.index.array,index);
  return size;
 }
 assert.equal(count({...camera,mirrorMinY:8}),index.length/3);
 assert.equal(count(camera),index.length);
 assert.equal(count({...camera,mirrorMinY:28}),0);
 assert.equal(count({isCubeCamera:true}),index.length);
 assert.equal(count({...camera,mirrorMinY:7}),index.length);
});

const size={width:832,height:520};
function sample(){
 const previous={world:Matrix.Translation(0,1200,0),time:20,xScale:1,yScale:1.6,shiftX:0,shiftY:0,level:0,river:false};
 const source={world:Matrix.Translation(3,1200,0),projection:Matrix.Scaling(1,1.6,1)};
 // Babylon may use single precision for the projection.
 previous.yScale=source.projection.m[5];
 return {previous,source};
}

test('flat reflection age and travel stay anchored to the actual capture',()=>{
 const {previous,source}=sample();
 const use=(now,level=0,river=false)=>reuseFlatCapture(previous,{level,river},source,now,size);
 assert.ok(use(110));
 assert.ok(use(179));
 assert.ok(!use(180));
 assert.ok(!use(19));
 assert.ok(!use(110,.01));
 assert.ok(!use(110,0,true));
 assert.ok(!reuseFlatCapture(previous,null,source,110,size));
 assert.ok(!reuseFlatCapture(previous,{level:0},source,110,{width:2000,height:1250}));
 previous.river=true;
 assert.ok(!use(110));
 previous.river=false;
 source.world=Matrix.Translation(6.1,1200,0);
 assert.ok(!use(110));
 source.world=Matrix.Translation(7,5000,0);
 previous.world=Matrix.Translation(0,5000,0);
 assert.ok(!use(110));
 assert.equal(previous.time,20);
});

test('low approaches, banking, shifted lenses, zoom and orthographic cameras invalidate reuse',()=>{
 const {previous,source}=sample();
 const use=()=>reuseFlatCapture(previous,{level:0},source,115,size);
 assert.ok(use());
 for(const i of [0,5,8,9]){
  const old=source.projection.m[i];
  source.projection.m[i]+=.001;
  assert.ok(!use());
  source.projection.m[i]=old;
 }
 source.orthographic=true;
 assert.ok(!use());
 source.orthographic=false;
 source.world=Matrix.RotationZ(.02).setTranslation(new Vector3(0,1200,0));
 assert.ok(!use());
 previous.world=source.world=Matrix.Translation(0,449,0);
 assert.ok(!use());
});

test('a shallow view allows more travel than a downward view at the same height',()=>{
 const {previous,source}=sample();
 const use=()=>reuseFlatCapture(previous,{level:0},source,115,size);
 source.world=Matrix.Translation(5,1200,0);
 assert.ok(use());
 previous.world=Matrix.RotationX(-.7).setTranslation(new Vector3(0,1200,0));
 source.world=Matrix.RotationX(-.7).setTranslation(new Vector3(5,1200,0));
 assert.ok(!use());
});

test('mirror box test agrees with all eight corners for oblique planes and translated tiles',()=>{
 const box={min:{x:-7,y:-25,z:6},max:{x:2,y:12,z:29}};
 const geometry={boundingBox:box,userData:{terrainBoundsVersion:3},attributes:{position:{version:3}}};
 for(const x of [-1,0,1])for(const y of [-1,1])for(const z of [-1,0,1]){
  const normal=new Vector3(x,y,z).normalize();
  for(const height of [-.75,0,140])for(const d of [-200,-38,-12,-3,0,75]){
   const corners=[];
   for(const a of [box.min,box.max])for(const b of [box.min,box.max])for(const c of [box.min,box.max]){
    corners.push(Vector3.Dot(normal,new Vector3(a.x,b.y+height,c.z))+d);
   }
   assert.equal(mirrorTileVisible([{normal,d}],geometry,height),Math.max(...corners)>=-1);
  }
 }
 const planes=[{normal:Vector3.Up(),d:-13}];
 assert.ok(mirrorTileVisible(planes,geometry,0));
 assert.ok(!mirrorTileVisible(planes,geometry,-.75));
 geometry.attributes.position.version++;
 assert.ok(mirrorTileVisible(planes,geometry,-.75));
 assert.ok(mirrorTileVisible(planes,{},0));
});

test('terrain and water retain filtered samples when their weights contribute',()=>{
 assert.equal(coastDiscard.match(/mapped=mix/g).length,9);
 assert.ok(coastDiscard.indexOf('if(overviewWeight<1.)')<coastDiscard.indexOf('coastTile0Box'));
 assert.match(coastDiscard,/if\(overviewWeight<1\.\)\{[\s\S]*coastTile8Box/);
 assert.match(riverReflectionWGSL,/if\(visible==0\.\)\{return fallback;\}/);
 assert.match(waterFragment(true,true,true,true),/if\(weight>0\.\)\{\s*reflected=textureSampleLevel/);
});
