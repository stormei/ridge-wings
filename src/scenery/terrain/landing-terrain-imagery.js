// Nested photographic coverage for the northwest-facing Bjorli landing shot.
import * as THREE from 'three';
import {imageryUrl} from '../swiss-scenery.js';
import {ridgeAlong,ridgeAcross} from '../../ui/landing/landing-ridge.js';
import {ACTION_AIRFIELD as field} from '../../showcase/showcase-action.js';

export function landingImageryLayout(site,maxTextureSize){
 const eastScale=111320*Math.cos(site.lat*Math.PI/180);
 const heading=field.heading+Math.PI;
 // The overview spans the runway, the camera orbit and the valley beyond.
 // The two finer footprints cover the airfield and the slope below the camera.
 const specs=[[16,16,0,0],[18,16,0,0],[18,16,ridgeAlong,ridgeAcross]];
 return specs.map(([zoom,count,along,across])=>{
  const lat=field.lat+(along*Math.cos(heading)-across*Math.sin(heading))/111320;
  const lon=field.lon+(along*Math.sin(heading)+across*Math.cos(heading))/eastScale;
  return photoLayout(site,maxTextureSize,lat,lon,zoom,count);
 });
}

export function photoLayout(site,maxTextureSize,lat,lon,zoom,count){
  const side=Math.min(count,Math.floor(maxTextureSize/256)),n=2**zoom;
  const x=Math.round((lon+180)/360*n-side/2);
  const y=Math.round((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*n/2-side/2);
  return tilePhotoLayout(site,zoom,x,y,side);
}

export function tilePhotoLayout(site,zoom,x,y,side){
  const eastScale=111320*Math.cos(site.lat*Math.PI/180),n=2**zoom;
  const southAt=row=>(site.lat-Math.atan(Math.sinh(Math.PI*(1-2*row/n)))*180/Math.PI)*111320;
  const west=(x/n*360-180-site.lon)*eastScale,north=southAt(y);
  return {zoom,side,x,y,bounds:new THREE.Vector4(west,north,side/n*360*eastScale,southAt(y+side)-north)};
}

export function summitImageryLayout(site,maxTextureSize,lat,lon){
 // Cover the approach-facing slope first, then resolve the crown at the finest landing zoom.
 return [photoLayout(site,maxTextureSize,lat+.003,lon,17,16),photoLayout(site,maxTextureSize,lat+.0015,lon,18,16)];
}

export function createLandingTerrainImagery(site,renderer,image,signal,layouts){
 const layers=(layouts??landingImageryLayout(site,renderer.capabilities.maxTextureSize)).map(layout=>{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=Math.min(layout.side*256,renderer.capabilities.maxTextureSize);
  const context=canvas.getContext('2d');
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
  return {...layout,context,texture,painted:0};
 });
 const ground=layouts?null:new THREE.TextureLoader().load('/textures/terrain/bjorli/ground-color.jpg');
 if(ground){ground.colorSpace=THREE.SRGBColorSpace;ground.wrapS=ground.wrapT=THREE.RepeatWrapping;
 ground.anisotropy=renderer.capabilities.getMaxAnisotropy();}
 let started=false,finished=false;
 async function load(){
  if(started||signal.aborted)return;
  started=true;
  // At the waterfront ask the imagery service which native detail tile exists.
  // Keep the established overview layers beneath it for patchy coverage.
  for(const layer of layers.filter(l=>l.nativeFocus)){
   const {lat,lon}=layer.nativeFocus;
   for(let zoom=23;zoom>layer.zoom;zoom--){
    const probe=photoLayout(site,renderer.capabilities.maxTextureSize,lat,lon,zoom,layer.side);
    const x=probe.x+Math.floor(probe.side/2),y=probe.y+Math.floor(probe.side/2);
    try{
     const response=await fetch('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tilemap/'+zoom+'/'+y+'/'+x+'/1/1?f=json',{signal:AbortSignal.any([signal,AbortSignal.timeout(1500)])});
     if(!(await response.json()).data?.[0])continue;
     layer.bounds.copy(probe.bounds);Object.assign(layer,{x:probe.x,y:probe.y,zoom});break;
    }catch{break;}
   }
  }
  // Bundled valley mosaics arrive in two requests before the pass.
  await Promise.all(layers.filter(layer=>layer.src).map(async layer=>{
   try{
    const bitmap=await image(layer.src);
    try{
     if(!signal.aborted){
      layer.context.drawImage(bitmap,0,0,layer.context.canvas.width,layer.context.canvas.height);
      layer.painted=layer.side**2;layer.texture.needsUpdate=true;
     }
    }finally{bitmap.close();}
   }catch{ /* Regional imagery remains available. */ }
  }));
  const jobs=[];
  for(const layer of layers){
   if(layer.src)continue;
   for(let j=0;j<layer.side;j++)for(let i=0;i<layer.side;i++){
    const radius=Math.hypot(i+.5-layer.side/2,j+.5-layer.side/2);
    jobs.push({layer,i,j,radius});
   }
  }
  // Fill the centre of every footprint first, keeping missing cells transparent.
  jobs.sort((a,b)=>a.radius-b.radius);
  let cursor=0;
  async function worker(){
   while(cursor<jobs.length&&!signal.aborted){
    const {layer,i,j}=jobs[cursor++];
    try{
     const bitmap=await image(imageryUrl('bjorli',layer.zoom,layer.x+i,layer.y+j)+'?blankTile=false');
     if(!signal.aborted){
      layer.context.drawImage(bitmap,i*256,j*256,256,256);
      if(++layer.painted===1||layer.painted%32===0)layer.texture.needsUpdate=true;
     }
     bitmap.close();
    }catch{ /* The underlying terrain photo supplies unavailable cells. */ }
   }
  }
  await Promise.all(Array.from({length:4},worker));
  finished=true;
  if(!signal.aborted)for(const layer of layers)layer.texture.needsUpdate=true;
 }
 function apply(shader,prefix='landing'){
  let declarations='',samples='';
  layers.forEach((layer,i)=>{
   const map=prefix+'Photo'+i,box=prefix+'Bounds'+i;
   shader.uniforms[map]={value:layer.texture};shader.uniforms[box]={value:layer.bounds};
   declarations+=`uniform sampler2D ${map}; uniform vec4 ${box};\n`;
   samples+=`{
    vec2 uv=(landingGround.xz-${box}.xy)/${box}.zw;
    vec4 photo=texture2D(${map},vec2(uv.x,1.-uv.y));
    vec2 edge=min(uv,1.-uv)*${box}.zw;
    diffuseColor.rgb=mix(diffuseColor.rgb,photo.rgb,photo.a*smoothstep(0.,12.,min(edge.x,edge.y)));
   }\n`;
  });
  if(ground){shader.uniforms.ridgeGround={value:ground};
  declarations+='uniform sampler2D ridgeGround;\n';
  samples+=`{
   float nearRidge=1.-smoothstep(45.,170.,length(vViewPosition));
   vec3 soil=texture2D(ridgeGround,landingGround.xz*.37).rgb;
   float grain=clamp(dot(soil,vec3(.2126,.7152,.0722))/.16,.44,1.9);
   diffuseColor.rgb=mix(diffuseColor.rgb,(diffuseColor.rgb*.78+soil*.22)*grain,nearRidge*.8);
  }`;}
  shader.fragmentShader=declarations+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n'+samples);
 }
 function intersects(west,east,north,south){
  return layers.some(({bounds:b})=>west<b.x+b.z&&east>b.x&&north<b.y+b.w&&south>b.y);
 }
 return {load,apply,intersects,get readyForPreview(){return finished||layers.every(layer=>layer.painted>=layer.side*layer.side*.85);},dispose(){ground?.dispose();for(const layer of layers)layer.texture.dispose();}};
}
