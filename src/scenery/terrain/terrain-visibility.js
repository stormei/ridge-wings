import {Box3,DynamicDrawUsage,Frustum,Matrix4,Vector3} from 'three';

// Photographic terrain is a regular grid with zero, one or two triangles
// per cell (shoreline mask). Offsets let us copy contiguous spans of each
// original row without changing any triangle or its order.
const BLOCK=32;
function grid(index,n){
 const width=Math.ceil(n/BLOCK),stride=width+1,offsets=new Uint32Array(n*stride);
 let at=0;
 for(let y=0;y<n;y++){
  for(let x=0;x<width;x++){
   offsets[y*stride+x]=at;
   // First indices of the two cell triangles are a and b. The second
   // triangle at the end of a block consequently starts on its boundary.
   const end=y*(n+1)+Math.min(n,(x+1)*BLOCK);
   while(at<index.length){
    const a=index[at];
    if(a>end||a===end&&index[at+1]===a+n+1)break;
    at+=3;
   }
  }
  offsets[y*stride+width]=at;
 }
 return {width,stride,offsets};
}
function bounds(position,n,width){
 const boxes=[];
 for(let y=0;y<n;y+=BLOCK)for(let x=0;x<n;x+=BLOCK){
  const box=new Box3(),v=new Vector3();
  for(let j=y;j<=Math.min(y+BLOCK,n);j++)for(let i=x;i<=Math.min(x+BLOCK,n);i++){
   box.expandByPoint(v.fromBufferAttribute(position,j*(n+1)+i));
  }
  // Leave a guard around block edges for float32 projection rounding.
  boxes.push(box.expandByScalar(2));
 }
 return boxes;
}

export function enableTerrainVisibility(mesh,n,mainCamera){
 const g=mesh.geometry,index=g.index;
 if(n<BLOCK*3||!index?.count||g.attributes.position.count!==(n+1)**2)return;
 const source=index.array,{width,stride,offsets}=grid(source,n);
 const packed=new source.constructor(source.length*2);
 const slots=[0,source.length].map(start=>({start,count:0,visible:new Int8Array(width*width).fill(-1)}));
 const matrix=new Matrix4(),frustum=new Frustum();
 let version=-1,boxes;
 mesh.userData.compactTerrain=true;
 index.setUsage(DynamicDrawUsage);
 mesh.onBeforeRender=(_renderer,_scene,camera,_geometry,material)=>{
  const p=g.attributes.position;
  if(version!==p.version){boxes=bounds(p,n,width);version=p.version;}
  // Each camera has its own projection (including oblique water clipping).
  // Use only the four lateral planes. Near/far can use logarithmic depth.
  const planes=camera.isCubeCamera?0:4;
  if(planes){
   matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
   frustum.setFromProjectionMatrix(matrix);
  }
  const slot=slots[camera===mainCamera?0:1],{visible,start}=slot;
  const {clipMin,clipMax}=material.userData;
  let changed=false;
  for(let i=0;i<boxes.length;i++){
   const {min,max}=boxes[i];
   // Only omit complete blocks inside the fragment shader's existing hole.
   let draw=clipMin&&min.x>clipMin.x&&max.x<clipMax.x&&min.z>clipMin.y&&max.z<clipMax.y?0:1;
   for(let k=0;draw&&k<planes;k++){
    const plane=frustum.planes[k],v=plane.normal;
    if(plane.constant+v.x*(v.x>0?max.x:min.x)+v.y*(v.y>0?max.y:min.y)+v.z*(v.z>0?max.z:min.z)<0)draw=0;
   }
   if(visible[i]!==draw){visible[i]=draw;changed=true;}
  }
  if(changed){
   let cursor=start;
   for(let y=0;y<n;y++){
    const base=Math.floor(y/BLOCK)*width,row=y*stride;
    let x=0;
    while(x<width){
     if(!visible[base+x]){x++;continue;}
     const begin=offsets[row+x];
     while(x<width&&visible[base+x])x++;
     const end=offsets[row+x];
     packed.set(source.subarray(begin,end),cursor);cursor+=end-begin;
    }
   }
   slot.count=cursor-start;
   if(slot.count){index.addUpdateRange(start,slot.count);index.needsUpdate=true;}
  }
  // One fixed-size GPU buffer for both views. Restore the CPU array after
  // every draw so morphing, normal calculation and picking use the full grid.
  index.array=packed;index.count=packed.length;
  g.setDrawRange(start,slot.count);
 };
 mesh.onAfterRender=()=>{
  index.array=source;index.count=source.length;
  g.setDrawRange(0,Infinity);
 };
}
