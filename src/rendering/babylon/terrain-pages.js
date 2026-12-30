import {Buffer,VertexBuffer} from '@babylonjs/core/Buffers/buffer.js';

export const terrainPagesEnabled=()=>new URLSearchParams(globalThis.location?.search).get('terrainpages')!=='0';

function sameLayout(a,b){
 if(a===b)return true;
 const x=new Uint32Array(a.buffer,a.byteOffset,a.length);
 const y=new Uint32Array(b.buffer,b.byteOffset,b.length);
 for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;
 return true;
}

// Only the shader's permanent DEM hole can reject a whole tile. Match
// the fragment test in world XZ with two extra metres on all four sides.
// Terrain tiles have vertical translation only, including horizon skirts.
export function coveredBaseTile(tile){
 const {geometry:g,material}=tile;
 const box=g.boundingBox,{clipMin:a,clipMax:b}=material.userData;
 if(!box||!a||!b||g.userData.terrainBoundsVersion!==g.attributes.position.version)return false;
 return box.min.x>a.x+2&&box.min.z>a.y+2&&box.max.x<b.x-2&&box.max.z<b.y-2;
}

// Geometry owns individual vertex views. The layer owns the immutable
// backing buffers, so a hidden or retired ring cannot destroy a sibling's UVs.
// Streamed grids already reuse the worker's layout arrays by identity.
export function createTerrainPages(renderer){
 const layouts=new Map();
 const stats={resident:0,bytes:0,shared:0,savedBytes:0,candidates:0,covered:0,ringCandidates:0};
 let dirty=true;
 function publish(){
  if(dirty&&renderer.domElement?.dataset)renderer.domElement.dataset.terrainPages=JSON.stringify(stats);
  dirty=false;
 }
 function release(state,kind){
  const slot=state.layout?.[kind];
  if(!slot)return false;
  delete state.layout[kind];
  if(--slot.references===0){
   layouts.delete(slot.key);
   slot.buffer.dispose();
   stats.resident--;stats.bytes-=slot.data.byteLength;
  }else{
   stats.shared--;stats.savedBytes-=slot.data.byteLength;
  }
  dirty=true;
  return true;
 }
 function attach(state,tile,kind,attr){
  if(kind!=='uv'&&kind!=='color')return false;
  const {array,itemSize}=attr;
  if(!(array instanceof Float32Array)||attr.version!==0||
   !(tile.geometry.userData.regularTerrainGrid||(kind==='uv'&&tile.userData.baseTerrain)))return false;
  const key=kind+'/'+itemSize+'/'+array.length;
  const engine=state.geometry.getEngine();
  let slot=layouts.get(key);
  if(!slot){
   slot={key,references:0,data:array,buffer:new Buffer(engine,array,false,itemSize)};
   layouts.set(key,slot);
   stats.resident++;stats.bytes+=array.byteLength;
  }else{
   if(!sameLayout(slot.data,array))return false;
   stats.shared++;stats.savedBytes+=array.byteLength;
  }
  slot.references++;
  (state.layout??={})[kind]=slot;
  state.geometry.setVerticesBuffer(new VertexBuffer(engine,slot.buffer,kind,{size:itemSize,stride:itemSize}));
  dirty=true;
  return true;
 }
 function covered(tile){
  if(!coveredBaseTile(tile))return false;
  if(++stats.covered===1||renderer.frame%60===0)dirty=true;
  return true;
 }
 function select(mesh,tile,bands){
  if(!renderer.sceneryVisibility)return;
  // The horizon shader progressively cancels raster jitter with distance.
  // Bound the full lateral displacement at the far side of this DEM page.
  const me=renderer.mePass?.state;
  const camera=(me?.visible?me.scenery:renderer.mainView)?.activeCamera;
  const jitter=camera?.sceneryJitter;
  let padding=0;
  if(jitter){
   const {center,radius}=tile.worldSphere,eye=camera.position,p=camera.projection.m;
   const distance=Math.hypot(center.x-eye.x,center.y-eye.y,center.z-eye.z)+radius;
   padding=distance*Math.hypot(jitter.x/p[0],jitter.y/p[5]);
   if(!Number.isFinite(padding))return;
  }
  tile.userData.terrainPadding=padding;
  renderer.sceneryVisibility.add(mesh,tile,bands);
  if(bands)stats.ringCandidates++;
  if(++stats.candidates===1||renderer.frame%60===0)dirty=true;
 }
 return {attach,release,covered,select,publish,stats};
}
