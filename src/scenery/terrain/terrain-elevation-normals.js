import * as THREE from 'three';

// Match the area covered by each Bjorli ring, independently of the mesh
// that supplies ground contact. z18 is already close to DTM1 resolution.
// z17 bridges the old gap between the two highest-detail slope fields.
const cinematicSlopes={near:512,'airfield-middle':768,middle:768,midrange:512,outer:1024};
export function bjorliSlopeSize(name,cinematic=false){
 if(cinematic)return cinematicSlopes[name]??0;
 return name==='near'||name==='middle'?512:0;
}

// Bake actual elevation slopes, not brightness gradients from aerial photos.
// Work is sliced between frames; no height sampling occurs in the render loop.
export async function createElevationNormals(options){
 return elevationNormalTexture(await elevationNormalPixels(options));
}

// Send only pixels across the worker boundary. Both paths bake the same
// one-texel halo, finite differences and UNORM encoding.
export async function elevationNormalPixels({bounds,sample,size=512,yieldWork=()=>new Promise(resolve=>setTimeout(resolve,0))}){
 const {minX,minZ,maxX,maxZ}=bounds,dx=(maxX-minX)/(size-1),dz=(maxZ-minZ)/(size-1);
 const stride=size+2,heights=new Float32Array(stride*stride);
 for(let j=0;j<stride;j++){
  for(let i=0;i<stride;i++)heights[j*stride+i]=sample(minX+(i-1)*dx,minZ+(j-1)*dz);
  if(yieldWork&&j%16===15)await yieldWork();
 }
 const data=new Uint8Array(size*size*4);
 // A signed shelter proxy in the spare alpha channel. The change in
 // grade across opposite samples is positive in a hollow and zero on
 // a planar hillside. Use the existing halo and each axis' metre scale.
 // Centre code 128 is neutral. Reach full range at a .25 grade change.
 const shelterScale=127/.25,shelterX=shelterScale/dx,shelterZ=shelterScale/dz;
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const k=(j+1)*stride+i+1;
  const x=-(heights[k+1]-heights[k-1])/(2*dx),z=-(heights[k+stride]-heights[k-stride])/(2*dz);
  const length=Math.hypot(x,1,z),o=(j*size+i)*4;
  data[o]=Math.round((x/length*.5+.5)*255);data[o+1]=Math.round((1/length*.5+.5)*255);data[o+2]=Math.round((z/length*.5+.5)*255);
  const centre=2*heights[k];
  const shelter=(heights[k+1]+heights[k-1]-centre)*shelterX+(heights[k+stride]+heights[k-stride]-centre)*shelterZ;
  data[o+3]=128+Math.round(Math.max(-127,Math.min(127,shelter/length)));
 }
 return {data,bounds,size};
}

export function elevationNormalTexture({data,bounds,size}){
 const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
 texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
 return {texture,bounds,size};
}

export function applyElevationNormals(shader,field,enabled={value:1}){
 const b=field.bounds;
 shader.uniforms.terrainElevationNormals={value:field.texture};
 shader.uniforms.terrainReliefEnabled=enabled;
 shader.uniforms.terrainNormalSize={value:field.size};
 shader.uniforms.terrainNormalBounds={value:new THREE.Vector4(b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ)};
 shader.fragmentShader='uniform sampler2D terrainElevationNormals;\nuniform vec4 terrainNormalBounds;\nuniform float terrainNormalSize;\nuniform float terrainReliefEnabled;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
  if(terrainReliefEnabled>.5){
  vec2 elevationUv=(vTerrainWorldPosition.xz-terrainNormalBounds.xy)/terrainNormalBounds.zw;
  // Match texture texel centres, preserving the georeferenced endpoint grid.
  vec2 elevationSampleUv=(clamp(elevationUv,0.,1.)*(terrainNormalSize-1.)+.5)/terrainNormalSize;
  vec3 elevationNormal=normalize(texture2D(terrainElevationNormals,elevationSampleUv).xyz*2.-1.);
  float normalEdge=min(min(elevationUv.x,elevationUv.y),min(1.-elevationUv.x,1.-elevationUv.y));
  float normalWeight=smoothstep(0.,.08,normalEdge);
  normal=normalize(mix(normal,mat3(viewMatrix)*elevationNormal,normalWeight));
  }
  #include <normal_fragment_maps>`);
}
