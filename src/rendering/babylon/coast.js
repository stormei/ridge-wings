import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';

// The nine rolling detail tiles share a texture so terrain stays below
// WebGPU's 16 fragment texture limit. Source bytes run north to south.
const tile=2050,side=3*tile;
export const coastNames=['coastOverview',...Array.from({length:9},(_,i)=>'coastTile'+i)];
export const coastDeclarations=`
 var coastOverviewSampler:sampler;var coastOverview:texture_2d<f32>;
 var coastTilesSampler:sampler;var coastTiles:texture_2d<f32>;`;
const lookup=coastNames.slice(1).map((n,i)=>`{
 let b=uniforms.${n}Box;
 if(b.z>0.){
  let uv=(ground-b.xy)/b.zw;
  if(all(abs(uv-.5)<=vec2f(.5))){
   let st=(uv*2048.+1.+vec2f(${i%3*tile}.,${Math.floor(i/3)*tile}.))/6150.;
   let scale=2048./(6150.*b.zw);
   let detail=textureSampleGrad(coastTiles,coastTilesSampler,st,dxSea*scale,dySea*scale).r;
   mapped=mix(detail,mapped,smoothstep(5.,20.,coastFootprint));
  }
 }
}`).join('\n');
export const coastDiscard=`
 let dxSea=dpdx(ground);
 let dySea=dpdy(ground);
 let coastFootprint=max(length(dxSea),length(dySea));
 let coast=uniforms.coastOverviewBox;
 if(coast.z>0.){
  let region=(ground-coast.xy)/coast.zw;
  if(all(abs(region-.5)<=vec2f(.5))){
   let scaleSea=vec2f(1.,-1.)/coast.zw;
   var mapped=textureSampleGrad(coastOverview,coastOverviewSampler,vec2f(region.x,1.-region.y),dxSea*scaleSea,dySea*scaleSea).r;
   ${lookup}
   if(mapped>.5){discard;}
  }
 }`;

export function bindCoast(buffer,coast,texture,scene){
 if(!coast.atlas){
  const atlas=new RawTexture(null,side,side,Constants.TEXTUREFORMAT_RED,scene,false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
  atlas.wrapU=atlas.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  coast.atlas=atlas;
  scene.onDisposeObservable.addOnce(()=>{atlas.dispose();delete coast.atlas;});
 }
 const engine=scene.getEngine();
 for(let i=0;i<coastNames.length;i++){
  const layer=i?coast.slots[i-1]:coast;
  const b=layer.bounds.value,name=coastNames[i];
  buffer.updateFloat4(name+'Box',b.x,b.y,layer.loaded.value?b.z:0,b.w);
  if(i&&layer.loaded.value&&layer.uploaded!==layer.key){
   engine.updateTextureData(coast.atlas.getInternalTexture(),layer.texture.value.image.data,
    ((i-1)%3)*tile,Math.floor((i-1)/3)*tile,tile,tile);
   layer.uploaded=layer.key;
  }
 }
 buffer.setTexture('coastOverview',texture(coast.mask.value));
 buffer.setTexture('coastTiles',coast.atlas);
}
