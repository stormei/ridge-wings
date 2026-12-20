import * as THREE from 'three';
import {waterRuns} from './bjorli-water-runs.js';
import {isBjorliApronArea} from './bjorli-apron-height.js';
import {BJORLI_RUNWAY as strip} from './bjorli-airfield-layout.js';
import {isMappedVegetationExclusion} from '../vegetation/habitat.js';
import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';
import {refreshGroundVertices} from './bjorli-ground-changes.js';
import {createSceneryRefreshGate} from '../scenery-refresh.js';
import {riverSurface} from '../../rendering/babylon/bjorli-river.js';

const angle=strip.headingDeg*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
function excluded(x,z){
 const u=x-strip.centerX,v=z-strip.centerZ;
 return Math.abs(u*s-v*c)<strip.lengthM/2+12&&Math.abs(u*c+v*s)<strip.widthM/2+30||
  isBjorliApronArea(x,z)||isMappedVegetationExclusion(x,z);
}

// Keep whole covered cells only. A shared corner can carry nonzero alpha
// only when the four surrounding cells are water. Do not bridge dry islands.
export function riverGeometry(){
 const size=800,wet=new Uint8Array(size*size);
 for(let i=0;i<waterRuns.length;i+=3){
  const row=waterRuns[i],z=row*4-1598;
  for(let col=waterRuns[i+1];col<waterRuns[i+2];col++){
   const x=col*4-1598;
   if(!excluded(x,z))wet[row*size+col]=1;
  }
 }
 const points=[],uv=[],indices=[],ids=new Map();
 function vertex(col,row){
  const k=row*(size+1)+col;
  if(ids.has(k))return ids.get(k);
  const x=col*4-1600,z=row*4-1600;
  const id=points.length/3;
  ids.set(k,id);
  points.push(x,0,z);
  let depth=0;
  // A bounded estimate of bank distance measured in four-metre cells.
  outer:for(let radius=1;radius<=4;radius++){
   if(col<radius||row<radius||col+radius>size||row+radius>size)break;
   for(let j=-radius;j<radius;j++){
    const a=(row-radius)*size+col+j,b=(row+radius-1)*size+col+j;
    const l=(row+j)*size+col-radius;
    if(!(wet[a]&&wet[b]&&wet[l]&&wet[l+2*radius-1]))break outer;
   }
   depth++;
  }
  if(depth&&excluded(x,z))depth=0;
  uv.push(depth,Math.max(Math.abs(x),Math.abs(z)));
  return id;
 }
 for(let i=0;i<waterRuns.length;i+=3){
  const row=waterRuns[i];
  for(let col=waterRuns[i+1];col<waterRuns[i+2];col++){
   if(!wet[row*size+col])continue;
   const a=vertex(col,row),b=vertex(col+1,row),d=vertex(col,row+1),e=vertex(col+1,row+1);
   if(uv[2*a]+uv[2*b]+uv[2*d]>0)indices.push(a,d,b);
   if(uv[2*b]+uv[2*d]+uv[2*e]>0)indices.push(b,d,e);
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 return geometry;
}

// Local banks are mapped independently from ELVIS centre lines. Search the
// surrounding 128 m bins across all four tiles, including across the axes.
// A dry gap wider than 48 m is never assigned another stream's direction.
const origins=['-1_-1','-1_0','0_-1','0_0'];
export function channelDirections(geometry,tiles){
 const p=geometry.attributes.position;
 const vectors=new THREE.BufferAttribute(new Float32Array(p.count*2),2);
 for(let k=0;k<p.count;k++){
  const x=p.getX(k),z=p.getZ(k);
  let best=48*48;
  for(let i=Math.floor((x-48)/128);i<=Math.floor((x+48)/128);i++){
   for(let j=Math.floor((z-48)/128);j<=Math.floor((z+48)/128);j++){
    const tile=tiles.get(origins[(i<0?0:2)+(j<0?0:1)]);
    const segments=tile?.channels.get(i+j*65536);
    if(!segments)continue;
    for(const [u,v,dx,dz,inv] of segments){
     const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)*inv));
     const d=(x-u-t*dx)**2+(z-v-t*dz)**2;
     if(d>=best||!(dx||dz))continue;
     best=d;
     const weight=Math.sqrt(inv)*(1-THREE.MathUtils.smoothstep(d,24**2,48**2));
     vectors.setXY(k,dx*weight,dz*weight);
    }
   }
  }
 }
 geometry.setAttribute('flowDirection',vectors);
}

export function createBjorliRiver({root,camera,sunDirection,terrainRings,isReady,sampleHeight,getTerrainRevision,riverTiles}){
 const params=new URLSearchParams(globalThis.location?.search);
 if(!camera||!sunDirection||!terrainRings||params.get('scenery13')==='0'||params.get('scenery12')==='0')return null;
 const state={eye:new THREE.Vector3(),sunDirection,time:0,current:!!riverTiles&&params.get('scenery15')!=='0'};
 let loaded=-1;
 const gate=createSceneryRefreshGate();
 let mesh,disposed=false;
 function height(x,z){
  for(const ring of terrainRings){
   if(!ring.mesh?.visible)continue;
   const y=sampleLodSurfaceHeight(ring,x,z);
   if(Number.isFinite(y))return y;
  }
  return sampleHeight(x,z);
 }
 return {
  update(viewer,time=0){
   if(disposed||!isReady())return;
   camera.getWorldPosition(state.eye);
   const visible=state.eye.lengthSq()<5000**2;
   if(mesh)mesh.visible=visible;
   if(!visible)return;
   state.time=time;
   if(!mesh){
    const material=new THREE.Material();
    // Match the reversed-depth bias of the nearest terrain. Otherwise
    // a sloped terrain fragment can win despite the visual clearance.
    material.polygonOffset=true;
    material.polygonOffsetFactor=-3;
    material.polygonOffsetUnits=-4;
    material.transparent=true;
    material.depthWrite=false;
    material.side=THREE.DoubleSide;
    material.userData.createBabylonMaterial=scene=>riverSurface(scene,state);
    mesh=new THREE.Mesh(riverGeometry(),material);
    mesh.name='Bjorli mapped channels';
    mesh.renderOrder=2;
    root.add(mesh);
   }
   if(state.current){
    let bits=0;
    for(let i=0;i<4;i++)if(riverTiles.has(origins[i]))bits|=1<<i;
    if(loaded!==bits){channelDirections(mesh.geometry,riverTiles);loaded=bits;}
   }
   // Follow the actual visible triangles when the terrain rings change.
   if(gate(getTerrainRevision?.(),1,time)){
    refreshGroundVertices(mesh.geometry,height,.21,true);
   }
  },
  dispose(){
   if(disposed)return;
   disposed=true;
   if(mesh){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();}
  }
 };
}
