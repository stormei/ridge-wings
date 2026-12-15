import * as THREE from 'three';

export const MOLDE_COAST_BOUNDS={west:6.87,south:62.55,east:7.53,north:62.81};
export const REGIONAL_COAST_BOUNDS={west:5.11,south:61.55,east:8.79,north:62.99};
export const REGIONAL_COAST_GRID={cols:23,rows:18,lonStep:.16,latStep:.08};
export function regionalTileAt(site,x,z){
 const lon=site.lon+x/(111320*Math.cos(site.lat*Math.PI/180)),lat=site.lat-z/111320;
 return {col:Math.floor((lon-REGIONAL_COAST_BOUNDS.west)/REGIONAL_COAST_GRID.lonStep),row:Math.floor((REGIONAL_COAST_BOUNDS.north-lat)/REGIONAL_COAST_GRID.latStep)};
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
export function createGameplayCoastMask(site){
 const placeholder=new THREE.DataTexture(new Uint8Array([255]),1,1,THREE.RedFormat);placeholder.needsUpdate=true;
 const coast={mask:{value:placeholder},bounds:{value:coastWorldBounds(site,REGIONAL_COAST_BOUNDS)},loaded:{value:0},slots:Array.from({length:9},()=>({texture:{value:placeholder},bounds:{value:new THREE.Vector4()},loaded:{value:0},key:''}))};
 let disposed=false;
 async function loadTexture(url){
  const source=await new THREE.TextureLoader().loadAsync(url);
  if(disposed){source.dispose();return null;}
  const canvas=document.createElement('canvas');canvas.width=source.image.width;canvas.height=source.image.height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source.image,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data,red=new Uint8Array(canvas.width*canvas.height);
  for(let i=0;i<red.length;i++)red[i]=pixels[i*4];
  const texture=new THREE.DataTexture(red,canvas.width,canvas.height,THREE.RedFormat);
  texture.flipY=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  source.dispose();canvas.width=canvas.height=1;return texture;
 }
 let center='';
 coast.update=position=>{
  if(disposed)return;
  const {col,row}=regionalTileAt(site,position.x,position.z),key=`${col}:${row}`;
  if(center===key)return;center=key;
  for(let r=row-1;r<=row+1;r++)for(let c=col-1;c<=col+1;c++){
   const index=((r%3+3)%3)*3+(c%3+3)%3,slot=coast.slots[index],tileKey=`${c}-${r}`;
   if(slot.key===tileKey)continue;slot.key=tileKey;slot.loaded.value=0;
   if(slot.texture.value!==placeholder)slot.texture.value.dispose();slot.texture.value=placeholder;
   if(c<0||c>=REGIONAL_COAST_GRID.cols||r<0||r>=REGIONAL_COAST_GRID.rows)continue;
   loadTexture(`/scenery/molde-longflight/${tileKey}.png`).then(texture=>{
    if(!texture)return;if(disposed||slot.key!==tileKey){texture.dispose();return;}
    const {west,north}=REGIONAL_COAST_BOUNDS,{lonStep,latStep}=REGIONAL_COAST_GRID;
    slot.bounds.value.copy(coastWorldBounds(site,{west:west+c*lonStep,east:west+(c+1)*lonStep,north:north-r*latStep,south:north-(r+1)*latStep}));
    slot.texture.value=texture;slot.loaded.value=1;
   }).catch(error=>{console.warn('Coast tile unavailable; retaining overview',tileKey,error);});
  }
 };
 coast.ready=loadTexture('/scenery/molde-longflight/overview.png').then(texture=>{
  if(!texture)return false;coast.mask.value=texture;coast.loaded.value=1;coast.update({x:0,z:0});return true;
 }).catch(error=>{console.warn('Regional coastline unavailable; retaining terrain shoreline',error);return false;});
 coast.dispose=()=>{disposed=true;for(const texture of new Set([placeholder,coast.mask.value,...coast.slots.map(s=>s.texture.value)]))texture.dispose();};
 return coast;
}
