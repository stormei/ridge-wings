import * as THREE from 'three';

// All tiles sample the same world-space height field. Fine edges follow the
// neighbour's coarser polyline instead of leaving T-junction cracks.
export function createShowcaseMesh({segments,edges,point,skirtDepth=120,refine=null}){
 const surfaceVertices=(segments+1)**2,perimeterSize=4*segments;
 const vertexCount=surfaceVertices+perimeterSize;
 let positions=new Float32Array(vertexCount*3),uvs=new Float32Array(vertexCount*2);
 const surfaceIndices=6*segments*segments;

 let cursor=0;
 const edgePoint=(t,count,at)=>{
  const step=t*count,k=Math.min(count-1,Math.floor(step)),f=step-k;
  const a=at(k/count),b=at((k+1)/count);
  return a.map((v,i)=>v+(b[i]-v)*f);
 };
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
  const u=i/segments,v=j/segments;
  const p=j===0?edgePoint(u,edges.north,t=>point(t,0)):
   j===segments?edgePoint(u,edges.south,t=>point(t,1)):
   i===0?edgePoint(v,edges.west,t=>point(0,t)):
   i===segments?edgePoint(v,edges.east,t=>point(1,t)):point(u,v);
  const vertex=j*(segments+1)+i;
  positions.set(p,3*vertex);uvs[2*vertex]=u;uvs[2*vertex+1]=1-v;
 }
 const splits=refine?.(segments,positions);
 const extra=splits?.size??0;
 const Index=vertexCount+extra>65535?Uint32Array:Uint16Array;
 const indices=new Index(surfaceIndices+6*(perimeterSize+extra));
 if(extra){
  const expanded=new Float32Array((vertexCount+extra)*3);expanded.set(positions);positions=expanded;
  const expandedUvs=new Float32Array((vertexCount+extra)*2);expandedUvs.set(uvs);uvs=expandedUvs;
 }
 for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){
  const a=j*(segments+1)+i,b=a+1,c=a+segments+1;indices.set([a,c,b,b,c,c+1],cursor);cursor+=6;
 }
 if(extra){
  let tip=vertexCount;
  for(const [triangle,{u,v,height}] of splits){
   const location=point(u,v);location[1]=height;
   positions.set(location,tip*3);uvs.set([u,1-v],tip*2);
   const offset=triangle*3,a=indices[offset],b=indices[offset+1],c=indices[offset+2];
   indices[offset+2]=tip;
   indices.set([b,c,tip,c,a,tip],cursor);cursor+=6;tip++;
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
 geometry.setIndex(new THREE.BufferAttribute(indices,1));
 // The skirt indices are still zero, so only the ground contributes to the normals.
 geometry.computeVertexNormals();
 // Keep skirt normals from pulling the terrain lighting down at every seam.
 const normals=geometry.getAttribute('normal').array;
 const perimeter=[];
 for(let j=0;j<segments;j++)perimeter.push(j*(segments+1));
 for(let i=0;i<segments;i++)perimeter.push(segments*(segments+1)+i);
 for(let j=segments;j>0;j--)perimeter.push(j*(segments+1)+segments);
 for(let i=segments;i>0;i--)perimeter.push(i);
 const bottom=surfaceVertices;
 for(let k=0;k<perimeter.length;k++){
  const top=perimeter[k],base=bottom+k;
  positions.copyWithin(base*3,top*3,top*3+3);positions[base*3+1]-=skirtDepth;
  uvs.copyWithin(base*2,top*2,top*2+2);normals.copyWithin(base*3,top*3,top*3+3);
 }
 for(let k=0;k<perimeter.length;k++){
  const next=(k+1)%perimeter.length,a=perimeter[k],b=perimeter[next],c=bottom+k,d=bottom+next;
  indices.set([a,c,b,b,c,d],cursor);cursor+=6;
 }
 geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));
 if(extra)geometry.userData.summitSplits=splits;
 geometry.computeBoundingSphere();return geometry;
}

// Ground actors and trees on the rendered cell diagonal. Camera requests
// arrive as fractional patch coordinates, without altitude approximations
// from the coarser Terrarium raster or additional GPU readbacks.
export function sampleShowcaseSurface({segments,positions,splits},u,v){
 const px=u*segments,py=v*segments;
 const i=Math.min(segments-1,Math.floor(px)),j=Math.min(segments-1,Math.floor(py));
 const a=j*(segments+1)+i,c=a+segments+1;
 const dx=px-i,dz=py-j,second=dx+dz>1;
 const split=splits?.get(2*(j*segments+i)+Number(second));
 let correction=0;
 if(split){
  const weights=second?[1-dz,1-dx,dx+dz-1]:[1-dx-dz,dz,dx];
  correction=split.error*Math.min(...weights.map((w,k)=>w/split.weights[k]));
 }
 const y=positions.getY(second?c+1:a),b=positions.getY(a+1),d=positions.getY(c);
 return correction+(second?y+(d-y)*(1-dx)+(b-y)*(1-dz):y+(b-y)*dx+(d-y)*dz);
}

// Terrarium pixels are cell centres, not shared border vertices. Interpolate
// across tile boundaries in the global pixel grid, including all four corners.
export function sampleTerrarium(tiles,tx,ty){
 const gx=tx*256-.5,gy=ty*256-.5,ix=Math.floor(gx),iy=Math.floor(gy),fx=gx-ix,fy=gy-iy;
 let fallbackX=Math.floor(tx),fallbackY=Math.floor(ty),fallback=tiles.get(`${fallbackX}/${fallbackY}`);
 if(!fallback)for(const [x,y] of [[fallbackX-1,fallbackY],[fallbackX,fallbackY-1],[fallbackX-1,fallbackY-1]]){
  const candidate=tiles.get(`${x}/${y}`);if(candidate){fallbackX=x;fallbackY=y;fallback=candidate;break;}
 }
 const read=(x,y)=>{
  const bx=Math.floor(x/256),by=Math.floor(y/256),data=tiles.get(`${bx}/${by}`)||fallback;
  if(!data)return 0;
  const px=data===fallback&&!tiles.has(`${bx}/${by}`)?Math.max(0,Math.min(255,x-fallbackX*256)):x-bx*256;
  const py=data===fallback&&!tiles.has(`${bx}/${by}`)?Math.max(0,Math.min(255,y-fallbackY*256)):y-by*256;
  const o=(py*256+px)*4;return data[o]*256+data[o+1]+data[o+2]/256-32768;
 };
 return (read(ix,iy)*(1-fx)+read(ix+1,iy)*fx)*(1-fy)+(read(ix,iy+1)*(1-fx)+read(ix+1,iy+1)*fx)*fy;
}
