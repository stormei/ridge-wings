import {Constants} from '@babylonjs/core/Engines/constants.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Vector4} from '@babylonjs/core/Maths/math.vector.js';

// RG in each half of the atlas holds the shadow ceiling in airport metres,
// with quarter-metre steps. Filtering the two bytes and then decoding is
// linear. No depth comparison sampler or GPU readback is needed.
const side=512;
const floorM=-8192;
const groundFloor=-648,groundStep=12;

// An opposed pair of skyline rays cancels a constant slope. Use the
// steepest sample on each side to include distant walls across flat valley
// floors. The squared sine approximates cosine-weighted loss of sky light.
function skyLoss(h,i,y,step,invSpacing){
 const a=(h[i+step*3]-y)/3,b=(h[i-step*3]-y)/3;
 const c=(h[i+step*12]-y)/12,d=(h[i-step*12]-y)/12;
 const e=(h[i+step*28]-y)/28,f=(h[i-step*28]-y)/28;
 const rise=Math.max(0,Math.max(a,c,e)+Math.max(b,d,f))*.5*invSpacing;
 return rise*rise/(1+rise*rise);
}

// Store the permanent terrain channels only when a grid is published.
// Blue provides a distant height field for lake reflections. Alpha is a
// two-scale estimate of shelter in hollows. Opposing slopes cancel on a
// plane, so an inclined sun-facing hillside is not darkened by its slope.
export function terrainShelter({segments:s,baseHeights:h,bounds:b},pixels,rowOffset=0,colOffset=0,extended=false){
 const n=s+1,dx=s/(b.maxX-b.minX),dz=s/(b.maxZ-b.minZ);
 const diagonal=1/Math.hypot(1/dx,1/dz);
 for(let z=0;z<=s;z++)for(let x=0;x<=s;x++){
  const i=z*n+x,y=h[i],out=4*((rowOffset+z)*side+x+colOffset);
  pixels[out+2]=Math.min(255,Math.max(0,Math.round((y-groundFloor)/groundStep)));
  const span=Math.min(x,z,s-x,s-z);
  const close=span<2?0:(h[i-2]+h[i+2]-2*y)*dx+(h[i-2*n]+h[i+2*n]-2*y)*dz;
  const wide=span<7?0:(h[i-7]+h[i+7]-2*y)*dx+(h[i-7*n]+h[i+7*n]-2*y)*dz;
  let shelter=Math.min(1,Math.max(0,close*.60+wide*.20));
  if(extended&&span>=28){
   const canopy=(skyLoss(h,i,y,1,dx)+skyLoss(h,i,y,n,dz)+
    skyLoss(h,i,y,n-1,diagonal)+skyLoss(h,i,y,n+1,diagonal))*.25;
   const blend=Math.min(1,(span-27)/8);
   shelter+=blend*(Math.min(1,.78*shelter+1.9*canopy)-shelter);
  }
  pixels[out+3]=Math.round(255*shelter);
 }
}

// Sweep from the sunward edge of a regular east/south grid. The previous
// row holds the highest ray still blocked by any upstream ridge. Follow
// the dominant grid axis and interpolate along the other one. The result
// costs one visit per vertex, independent of the length of the shadow.
export function projectRidges({segments,baseHeights,bounds},sun,pixels,rowOffset=0,colOffset=0,extended=false){
 const {minX,minZ,maxX,maxZ}=bounds;
 const stepX=sun.x*segments/(maxX-minX),stepZ=sun.z*segments/(maxZ-minZ);
 const across=Math.abs(stepX)>Math.abs(stepZ);
 const major=across?stepX:stepZ,minor=across?stepZ:stepX;
 if(sun.y<=0||Math.abs(major)<1e-8)return false;
 const drop=sun.y/Math.abs(major),slide=Math.abs(minor/major);
 // The local and focus blue channels have no reflection consumers.
 // Accumulate solar penumbra radius from the blocking ridge down each ray.
 // Elevation angle α gives a vertical half-width of distance*0.00465*sec²(α).
 const penumbra=extended&&rowOffset>=side;
 const horizontal=Math.hypot(sun.x,sun.z);
 const growth=.00465*(horizontal+sun.y*sun.y/horizontal)/Math.abs(major);
 const shift=minor<0?-1:1;
 const n=segments+1;
 let radius=penumbra?new Float32Array(n):null,spread=penumbra?new Float32Array(n):null;
 let previous=new Float32Array(n).fill(floorM),next=new Float32Array(n);
 for(let i=0;i<n;i++){
  const row=major>0?segments-i:i;
  for(let j=0;j<n;j++){
   const x=across?row:j,z=across?j:row,k=j+shift;
   const h=previous[j];
   // A diagonal ray entering from a side has no upstream terrain yet.
   // Clamping to the last column would repeat an edge peak down the valley.
   const incoming=k<0||k>=n?(slide===0?h:floorM):h+slide*(previous[k]-h);
   const ceiling=incoming-drop;
   // Store the arriving ray before adding this vertex to the occluders.
   // A tree crown or building above the shadow stays in sunlight.
   next[j]=Math.max(ceiling,baseHeights[z*n+x]);
   const code=Math.min(65535,Math.max(0,Math.round((ceiling-floorM)*4)));
   const offset=4*((rowOffset+z)*side+x+colOffset);
   pixels[offset]=code>>>8;
   pixels[offset+1]=code&255;
   if(penumbra){
    const width=growth+(k<0||k>=n?radius[j]:radius[j]+slide*(radius[k]-radius[j]));
    spread[j]=ceiling>baseHeights[z*n+x]?width:0;
    pixels[offset+2]=Math.min(255,Math.round(width*4));
   }
  }
  if(penumbra){const old=radius;radius=spread;spread=old;}
  const old=previous;previous=next;next=old;
 }
 return true;
}

// Spare columns to the right of the 321-wide valley grid. Slot 0
// can hold a zoomed 129-wide patch, the other three fit 113 samples.
const slots=[512,644,770,896],column=352;
export const ridgeUniforms=['ridgeFarGrid','ridgeLocalGrid','ridgeSteps','ridgePatchSteps',...slots.map((_,i)=>'ridgePatch'+i)];
export const ridgeFunctions=(dynamicSun=false)=>`
var ridgeAtlasSampler:sampler;
var ridgeAtlas:texture_2d<f32>;
fn ridgeOcclusion(p:vec3f,grid:vec4f,segments:f32,offset:vec2f,bias:f32)->vec2f{
 let uv=(p.xz-grid.xy)*grid.zw;
 let border=.5-max(abs(uv.x-.5),abs(uv.y-.5));
 if(segments<=0.||border<=0.){return vec2f(0.);}
 let pixel=uv*segments+vec2f(.5)+offset;
 let encoded=textureSampleLevel(ridgeAtlas,ridgeAtlasSampler,pixel/vec2f(${side}.,${side*2}.),0.);
 let ceiling=dot(encoded.rg,vec2f(256.,1.))*(255./4.) + ${floorM}.;
 let edge=smoothstep(0.,.09,border);
 if(uniforms.ridgeSteps.w>.5){
  let radius=select(24.,max(bias,encoded.b*63.75),offset.y>0.);
  // Reduce light leaks at the foot of a ridge. Keep the blocker-distance
  // penumbra and a positive offset for sloping receivers.
  let centre=${dynamicSun?'1.25':'1.8'}*bias;
  let occlusion=smoothstep(centre-radius,centre+radius,ceiling-p.y);
  return vec2f(occlusion,encoded.a)*edge;
 }
 return vec2f(smoothstep(bias,4.*bias,ceiling-p.y),encoded.a)*edge;
}
fn ridgeTransmission(p:vec3f)->vec2f{
 let steps=uniforms.ridgeSteps;
 let farShadow=ridgeOcclusion(p,uniforms.ridgeFarGrid,steps.x,vec2f(0.),10.);
 let valley=ridgeOcclusion(p,uniforms.ridgeLocalGrid,steps.y,vec2f(0.,${side}.),4.);
 var shadowField=max(farShadow,valley);
 if(uniforms.ridgePatchSteps.x>0.){
  ${slots.map((row,i)=>`shadowField=max(shadowField,ridgeOcclusion(p,uniforms.ridgePatch${i},
   uniforms.ridgePatchSteps[${i}],vec2f(${column}.,${row}.),1.));`).join('\n  ')}
 }
 return vec2f(1.)-vec2f(steps.z,mix(.29,.36,steps.w))*shadowField;
}`;

// March along the reflected view, with a soft angular footprint around
// the actual far DEM. This affects the lake only, with no reflected draw.
export const lakeHorizonWGSL=`
fn lakeSkyVisibility(origin:vec3f,ray:vec3f)->f32{
 let grid=uniforms.ridgeFarGrid;
 let segments=uniforms.ridgeSteps.x;
 if(segments<=0.||ray.y>.76){return 1.;}
 var horizon=-1.;
 var distanceM=210.;
 for(var i=0;i<12;i++){
  let uv=(origin.xz+ray.xz*distanceM-grid.xy)*grid.zw;
  let edge=.5-max(abs(uv.x-.5),abs(uv.y-.5));
  if(edge<=0.){break;}
  let pixel=(uv*segments+.5)/vec2f(${side}.,${side*2}.);
  let encoded=textureSampleLevel(ridgeAtlas,ridgeAtlasSampler,pixel,0.).b;
  let height=encoded*${255*groundStep}. + ${groundFloor}.;
  horizon=max(horizon,mix(-.12,(height-origin.y)/distanceM,smoothstep(0.,.04,edge)));
  distanceM*=1.45;
 }
 return smoothstep(horizon-.045,horizon+.045,ray.y);
}`;
// Babylon supplies UBO declarations for PBR, but standalone forest
// materials need the same uniforms declared explicitly.
export const ridgeWGSL=(dynamicSun=false)=>ridgeUniforms.map(name=>`uniform ${name}:vec4f;\n`).join('')+ridgeFunctions(dynamicSun);

export function createRidgeLight(scene,dynamicSun=false){
 const extended=new URLSearchParams(globalThis.location?.search).get('scenery19')!=='0';
 const pixels=new Uint8Array(side*side*8);
 const texture=new RawTexture(pixels,side,side*2,Constants.TEXTUREFORMAT_RGBA,scene,
  false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
 texture.name='Bjorli ridge sunlight';
 texture.wrapU=texture.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
 const canvas=scene.getEngine().getRenderingCanvas();
 const far=new Vector4(),local=new Vector4(),steps=new Vector4();
 const patches=new Vector4();
 const grids=[far,local,steps,patches,...slots.map(()=>new Vector4())];
 const layers=[null,null];
 let dirty=false,lastX,lastY,lastZ,uploads=0;
 function setTerrain(lod){
  const index=lod.name==='far'?0:lod.name==='outer'?1:-1;
  if(index<0||lod.segments>=(index===1?column:side))return;
  // Retain just the immutable published heights and bounds. The morph
  // worker and GPU geometry can replace their arrays independently.
  const {segments,baseHeights,bounds}=lod;
  layers[index]={segments,baseHeights,bounds};
  terrainShelter(layers[index],pixels,index*side,0,extended);
  dirty=true;
 }
 function setFocus(lod,i){
  if(i<0||i>=slots.length)throw RangeError('Invalid ridge slot');
  dirty=true;
  layers[i+2]=null;
  if(!lod||lod.segments>(i===0?128:112))return;
  // Match the stitched mesh, including its feathered perimeter.
  const {segments,bounds}=lod,positions=lod.mesh.geometry.attributes.position.array;
  const baseHeights=new Float32Array((segments+1)**2);
  for(let j=0;j<baseHeights.length;j++)baseHeights[j]=positions[j*3+1];
  layers[i+2]={segments,bounds,baseHeights};
  terrainShelter(layers[i+2],pixels,slots[i],column,extended);
 }
 function update(sun){
  if(!sun||(!dirty&&sun.x===lastX&&sun.y===lastY&&sun.z===lastZ))return;
  lastX=sun.x;lastY=sun.y;lastZ=sun.z;
  dirty=false;
  let changed=false;
  steps.set(0,0,extended?(dynamicSun?1:.93):.88,extended?1:0);
  for(let i=0;i<2;i++){
   const lod=layers[i];
   if(!lod||!projectRidges(lod,sun,pixels,i*side,0,extended))continue;
   const {minX,minZ,maxX,maxZ}=lod.bounds;
   grids[i].set(minX,minZ,1/(maxX-minX),1/(maxZ-minZ));
   if(i===0)steps.x=lod.segments;else steps.y=lod.segments;
   changed=true;
  }
  const counts=[0,0,0,0];
  for(let i=0;i<slots.length;i++){
   const lod=layers[i+2];
   if(!lod||!projectRidges(lod,sun,pixels,slots[i],column,extended))continue;
   const {minX,minZ,maxX,maxZ}=lod.bounds;
   grids[4+i].set(minX,minZ,1/(maxX-minX),1/(maxZ-minZ));
   counts[i]=lod.segments;
   changed=true;
  }
  patches.set(...counts);
  if(changed){
   texture.update(pixels);
   uploads++;
  }
  if(canvas)canvas.dataset.ridgeLight=JSON.stringify({far:steps.x,local:steps.y,patches:counts,uploads,extended});
 }
 function bind(material){
  material.setTexture('ridgeAtlas',texture);
  for(let i=0;i<grids.length;i++)material.setVector4(ridgeUniforms[i],grids[i]);
 }
 function bindUniforms(buffer){
  buffer.setTexture('ridgeAtlas',texture);
  for(let i=0;i<grids.length;i++){
   const v=grids[i];
   buffer.updateFloat4(ridgeUniforms[i],v.x,v.y,v.z,v.w);
  }
 }
 return {setTerrain,setFocus,update,bind,bindUniforms,dispose:()=>texture.dispose()};
}
