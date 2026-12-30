import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// ENLB already uses 16 fragment textures. A single RG8 terrain texture
// serves the original lake mask, moving shelf and both coastal resolutions.
// Rows 0..1250 hold the lake with the 1024² shelf beside it. Each 2050²
// block below pairs two independent scalar fields, one per channel.
const tile=2050,overviewWidth=2560,overviewHeight=2048;
export const coastNames=['coastOverview',...Array.from({length:9},(_,i)=>'coastTile'+i)];
export function coastLayout(lake){
 const {width=0,height=0}=lake?.texture.image??{};
 const top=Math.max(height,lake?.detail?1024:0);
 return {width:Math.max(width+1024,tile+overviewWidth),height:top+3*tile,top};
}
export const coastDeclarations='var lakeMaskSampler:sampler;var lakeMask:texture_2d<f32>;';
const lookup=coastNames.slice(1).map((n,i)=>`{
 let b=uniforms.${n}Box;
 if(b.z>0.){
  let uv=(ground-b.xy)/b.zw;
  if(all(abs(uv-.5)<=vec2f(.5))){
   let st=(uv*2048.+1.+vec2f(${Math.floor(i/2)%2*tile}.,rowStart+${Math.floor(i/4)*tile}.))/maskSize;
   let detail=textureSampleLevel(lakeMask,lakeMaskSampler,st,0.).${i%2?'g':'r'};
   mapped=mix(detail,mapped,overviewWeight);
  }
 }
}`).join('\n');
export const coastDiscard=`
 let coastFootprint=max(length(dpdx(ground)),length(dpdy(ground)));
 let coast=uniforms.coastOverviewBox;
 let maskSize=vec2f(textureDimensions(lakeMask));
 let rowStart=maskSize.y-6150.;
 if(coast.z>0.){
  let region=(ground-coast.xy)/coast.zw;
  if(all(abs(region-.5)<=vec2f(.5))){
   let pixels=clamp(region*vec2f(2560.,2048.),vec2f(.5),vec2f(2559.5,2047.5));
   let stSea=(pixels+vec2f(2050.,rowStart+4100.))/maskSize;
   var mapped=textureSampleLevel(lakeMask,lakeMaskSampler,stSea,0.).r;
   let overviewWeight=smoothstep(5.,20.,coastFootprint);
   if(overviewWeight<1.){
    ${lookup}
   }
   if(mapped>.5){discard;}
  }
 }`;

export function bindCoast(buffer,coast,lake,scene){
 const engine=scene.getEngine();
 if(!coast.atlas){
  const layout=coastLayout(coast.lake??lake);
  const atlas=new RawTexture(null,layout.width,layout.height,Constants.TEXTUREFORMAT_RG,scene,false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  atlas.wrapU=atlas.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  coast.atlas=atlas;
  coast.layout=layout;
  coast.staging=new Uint8Array(overviewWidth*overviewHeight*2);
  scene.onDisposeObservable.addOnce(()=>{atlas.dispose();delete coast.atlas;delete coast.staging;});
 }
 const atlas=coast.atlas.getInternalTexture(),top=coast.layout.top;
 if(lake){
  const {data,width,height}=lake.texture.image;
  if(coast.lakeVersion!==lake.texture.version){
   engine.updateTextureData(atlas,data,0,0,width,height);
   coast.lakeVersion=lake.texture.version;
  }
  if(lake.detail?.bytes&&coast.shelf!==lake.detail.bytes){
   coast.shelf=lake.detail.bytes;
   engine.updateTextureData(atlas,coast.shelf,width,0,1024,1024);
  }
  buffer.updateFloat4('lakePixels',width,height,0,0);
 }
 for(let i=0;i<coastNames.length;i++){
  const layer=i?coast.slots[i-1]:coast;
  const b=layer.bounds.value,name=coastNames[i];
  buffer.updateFloat4(name+'Box',b.x,b.y,layer.loaded.value?b.z:0,b.w);
 }
 if(coast.uploaded!==coast.revision){
  const bytes=coast.staging;
  if(coast.loaded.value&&!coast.overviewUploaded){
   const data=coast.mask.value.image.data;
   for(let i=0;i<data.length;i++)bytes[2*i]=data[i];
   engine.updateTextureData(atlas,bytes.subarray(0,2*data.length),tile,top+2*tile,overviewWidth,overviewHeight);
   coast.overviewUploaded=true;
  }
  for(let j=0;j<9;j+=2){
   const a=coast.slots[j],b=coast.slots[j+1];
   if(!(a.loaded.value&&a.uploaded!==a.key||b?.loaded.value&&b.uploaded!==b.key))continue;
   for(let k=0;k<2;k++){
    const layer=coast.slots[j+k];
    if(!layer?.loaded.value)continue;
    const data=layer.texture.value.image.data;
    for(let i=0;i<data.length;i++)bytes[2*i+k]=data[i];
    layer.uploaded=layer.key;
   }
   engine.updateTextureData(atlas,bytes.subarray(0,2*tile*tile),j/2%2*tile,top+Math.floor(j/4)*tile,tile,tile);
  }
  coast.uploaded=coast.revision;
 }
 buffer.setTexture('lakeMask',coast.atlas);
}
