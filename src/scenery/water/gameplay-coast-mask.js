import * as THREE from 'three';
import {createCoastMaskReader} from './coast-mask-reader.js';

export const MOLDE_COAST_BOUNDS={west:6.87,south:62.55,east:7.53,north:62.81};
export const REGIONAL_COAST_BOUNDS={west:5.11,south:61.55,east:8.79,north:62.99};
export const REGIONAL_COAST_GRID={cols:23,rows:18,lonStep:.16,latStep:.08};
export const BJORLI_COAST_BOUNDS={west:5.11,south:61.15,east:10.55,north:63.39};
export function regionalTileAt(site,x,z,bounds=REGIONAL_COAST_BOUNDS){
 const lon=site.lon+x/(111320*Math.cos(site.lat*Math.PI/180)),lat=site.lat-z/111320;
 return {col:Math.floor((lon-bounds.west)/REGIONAL_COAST_GRID.lonStep),row:Math.floor((bounds.north-lat)/REGIONAL_COAST_GRID.latStep)};
}
export function coastWorldBounds(site,b=MOLDE_COAST_BOUNDS){
 const scale=111320*Math.cos(site.lat*Math.PI/180);
 return new THREE.Vector4((b.west-site.lon)*scale,(site.lat-b.north)*111320,(b.east-b.west)*scale,(b.north-b.south)*111320);
}
export function withinCoastBounds(bounds,x,z){return x>=bounds.x&&z>=bounds.y&&x<=bounds.x+bounds.z&&z<=bounds.y+bounds.w;}
// Render-only clearance for coastal DEM samples rounded to sea level.
// Sea fragments are removed by the coastline shader, so lifting these vertices
// cannot create islands in mapped water. Include the distant mesh's -0.75 m
// offset and leave clearance above the sea plane's +0.04 m offset.
export function coastalRenderHeight(height,originElevation){
 return Math.max(height,1.5-originElevation);
}
// Both terrain and water use these exact world coordinates. Never clamp an
// out-of-coverage sample to the raster edge and invent a coastline beyond it.
export const coastMaskGLSL=`
uniform sampler2D coastMask;
uniform vec4 coastBounds;
uniform float coastReady;
${Array.from({length:9},(_,i)=>`uniform sampler2D coastDetail${i};uniform vec4 coastDetailBounds${i};uniform float coastDetailReady${i};`).join('\n')}
float mappedSea(vec2 world){
 vec2 dx=dFdx(world),dy=dFdy(world);
 vec2 uv=(world-coastBounds.xy)/coastBounds.zw;
 if(coastReady<.5||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return -1.;
 ${Array.from({length:9},(_,i)=>`if(coastDetailReady${i}>.5){
  vec2 tileUv=(world-coastDetailBounds${i}.xy)/coastDetailBounds${i}.zw;
  if(all(greaterThanEqual(tileUv,vec2(0.)))&&all(lessThanEqual(tileUv,vec2(1.)))){
   tileUv=(tileUv*2048.+1.)/2050.;
   vec2 scale=vec2(1.,-1.)/coastDetailBounds${i}.zw*(2048./2050.);
   return textureGrad(coastDetail${i},vec2(tileUv.x,1.-tileUv.y),dx*scale,dy*scale).r;
  }
 }`).join('\n')}
 return textureGrad(coastMask,vec2(uv.x,1.-uv.y),dx/coastBounds.zw*vec2(1.,-1.),dy/coastBounds.zw*vec2(1.,-1.)).r;
}`;
export function attachCoastUniforms(shader,coast){
 shader.uniforms.coastMask=coast.mask;shader.uniforms.coastBounds=coast.bounds;shader.uniforms.coastReady=coast.loaded;
 for(let i=0;i<9;i++){
  const slot=coast.slots?.[i];
  shader.uniforms[`coastDetail${i}`]=slot?.texture??coast.mask;
  shader.uniforms[`coastDetailBounds${i}`]=slot?.bounds??coast.bounds;
  shader.uniforms[`coastDetailReady${i}`]=slot?.loaded??{value:0};
 }
 shader.fragmentShader=coastMaskGLSL+shader.fragmentShader;
}
export function applyCoastTerrainMask(shader,coast){
 attachCoastUniforms(shader,coast);
 // Preserve fractional coverage through Three's alpha-to-coverage stage.
 // A hard discard at 0.5 bypasses MSAA and sparkles as the coast crosses pixels.
 shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
 float coastSea=mappedSea(vTerrainWorldPosition.xz);
 if(coastSea>=0.){
  // Tile/fallback branches can produce a large quad derivative. Never let
  // that turn fully mapped sea into translucent terrain along tile borders.
  float coastWidth=clamp(fwidth(coastSea),.015,.25);
  diffuseColor.a*=1.-smoothstep(.5-coastWidth,.5+coastWidth,coastSea);
 }
 #include <alphatest_fragment>`);
}
// Match the GPU's half-texel convention including the 1 px tile gutter.
function coverage(image,b,x,z,gutter){
 const {data,width,height}=image;
 const u=Math.max(0,Math.min(width-1,(x-b.x)/b.z*(width-2*gutter)+gutter-.5));
 const v=Math.max(0,Math.min(height-1,(z-b.y)/b.w*(height-2*gutter)+gutter-.5));
 const i=Math.floor(u),j=Math.floor(v),r=Math.min(i+1,width-1);
 const row=y=>data[y*width+i]*(1-(u-i))+data[y*width+r]*(u-i);
 return row(j)*(1-(v-j))+row(Math.min(j+1,height-1))*(v-j);
}
export function sampleCoast(coast,x,z){
 const b=coast.bounds.value;
 if(!coast.loaded.value||!withinCoastBounds(b,x,z))return false;
 for(const slot of coast.slots){
  if(slot.loaded.value&&withinCoastBounds(slot.bounds.value,x,z))
   return coverage(slot.texture.value.image,slot.bounds.value,x,z,1)>127.5;
 }
 return coverage(coast.mask.value.image,b,x,z,0)>127.5;
}
export function createGameplayCoastMask(site,expanded=false){
 const bounds=expanded?BJORLI_COAST_BOUNDS:REGIONAL_COAST_BOUNDS;
 const base=expanded?'/scenery/m26/coast/':'/scenery/molde-longflight/';
 const cols=Math.round((bounds.east-bounds.west)/REGIONAL_COAST_GRID.lonStep);
 const rows=Math.round((bounds.north-bounds.south)/REGIONAL_COAST_GRID.latStep);
 let uniform=expanded?null:{};
 const placeholder=new THREE.DataTexture(new Uint8Array([255]),1,1,THREE.RedFormat);placeholder.needsUpdate=true;
 const coast={mask:{value:placeholder},bounds:{value:coastWorldBounds(site,bounds)},loaded:{value:0},slots:Array.from({length:9},()=>({texture:{value:placeholder},bounds:{value:new THREE.Vector4()},loaded:{value:0},key:''}))};
 let disposed=false;
 const reader=createCoastMaskReader(async url=>{
  const source=await new THREE.TextureLoader().loadAsync(url);
  const canvas=document.createElement('canvas');
  try{
   if(disposed)return null;
   const {width,height}=source.image;
   canvas.width=width;canvas.height=height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(source.image,0,0);
   const pixels=ctx.getImageData(0,0,width,height).data,red=new Uint8Array(width*height);
   for(let i=0;i<red.length;i++)red[i]=pixels[i*4];
   return {red,width,height};
  }finally{source.dispose();canvas.width=canvas.height=1;}
 });
 async function loadTexture(url){
  const mask=await reader.read(url);
  if(disposed||!mask)return null;
  const texture=new THREE.DataTexture(mask.red,mask.width,mask.height,THREE.RedFormat);
  texture.flipY=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
 }
 let center='',active=0,overviewRetry=Infinity,retryAt=Infinity,overviewPending=false;
 coast.revision=0;
 coast.isSea=(x,z)=>sampleCoast(coast,x,z);
 const queue=[];
 function pump(){
  while(!disposed&&active<3&&queue.length){
   const {slot,c,r}=queue.shift(),key=slot.key;
   const token=slot.token={};
   active++;
   loadTexture(base+key+'.png').then(texture=>{
    if(!texture)return;
    if(disposed||slot.token!==token){texture.dispose();return;}
    const {west,north}=bounds,{lonStep,latStep}=REGIONAL_COAST_GRID;
    slot.bounds.value.copy(coastWorldBounds(site,{west:west+c*lonStep,east:west+(c+1)*lonStep,north:north-r*latStep,south:north-(r+1)*latStep}));
    slot.texture.value=texture;slot.loaded.value=1;coast.revision++;
   }).catch(error=>{
    if(disposed||slot.token!==token)return;
    retryAt=Math.min(retryAt,slot.retry=Date.now()+15000);
    console.warn('Coast tile unavailable, retaining overview',key,error);
   }).finally(()=>{active--;if(slot.token===token)slot.token=null;pump();});
  }
 }
 async function overview(){
  overviewPending=true;overviewRetry=Infinity;
  try{
   if(!uniform){
    const r=await fetch(base+'manifest.json');
    if(!r.ok)throw Error('Coast index HTTP '+r.status);
    uniform=(await r.json()).uniform;
    if(disposed)return false;
    center='';
   }
   const texture=await loadTexture(base+'overview.png');
   if(!texture)return false;
   coast.mask.value=texture;coast.loaded.value=1;coast.revision++;
   if(!center)coast.update(lastPosition);
   return true;
  }catch(error){
   if(!disposed){
    overviewRetry=Date.now()+15000;
    console.warn('Regional coastline unavailable, retaining terrain shoreline',error);
   }
   return false;
  }finally{overviewPending=false;}
 }
 let lastPosition={x:0,z:0};
 coast.update=position=>{
  lastPosition=position;
  if(disposed)return;
  const {col,row}=regionalTileAt(site,position.x,position.z,bounds),key=`${col}:${row}`;
  const now=Date.now();
  if(center===key&&now<Math.min(retryAt,overviewRetry))return;
  if(!overviewPending&&!coast.loaded.value&&now>=overviewRetry)coast.ready=overview();
  if(!uniform)return;
  center=key;queue.length=0;retryAt=Infinity;
  for(let r=row-1;r<=row+1;r++)for(let c=col-1;c<=col+1;c++){
   const index=((r%3+3)%3)*3+(c%3+3)%3,slot=coast.slots[index],tileKey=`${c}-${r}`;
   if(slot.key!==tileKey){
    slot.key=tileKey;slot.token=null;slot.retry=0;slot.uploaded=null;
    if(slot.loaded.value){
     slot.loaded.value=0;slot.texture.value.dispose();slot.texture.value=placeholder;coast.revision++;
    }
   }
   if(c<0||c>=cols||r<0||r>=rows||Object.hasOwn(uniform,tileKey)||slot.loaded.value||slot.token)continue;
   if(slot.retry>now){retryAt=Math.min(retryAt,slot.retry);continue;}
   queue.push({slot,c,r});
  }
  queue.sort((a,b)=>Math.hypot(a.c-col,a.r-row)-Math.hypot(b.c-col,b.r-row));
  pump();
 };
 coast.ready=overview();
 coast.dispose=()=>{
  if(disposed)return;
  disposed=true;queue.length=0;reader.dispose();
  for(const texture of new Set([placeholder,coast.mask.value,...coast.slots.map(s=>s.texture.value)]))texture.dispose();
  coast.loaded.value=0;
  for(const slot of coast.slots){slot.loaded.value=0;slot.texture.value=placeholder;}
  coast.mask.value=placeholder;
 };
 return coast;
}
