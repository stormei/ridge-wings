import {applyTrollveggenCliffs} from '../scenery/trollveggen/trollveggen-cliff-material.js';
import {summitSamples,summitRefinements} from '../scenery/trollveggen/trollveggen-peaks.js';
import {trollDtmArea,trollRim} from '../scenery/trollveggen/trollveggen-pass.js';
import {loadArea,sampleDtmAreas,loadAndalsnesDtm,sampleAndalsnesDtm} from '../scenery/andalsnes/andalsnes-dtm.js';
import * as THREE from 'three';
import {createLandingTerrainImagery,photoLayout,tilePhotoLayout} from '../scenery/terrain/landing-terrain-imagery.js';
import {imageryUrl} from '../scenery/swiss-scenery.js';
import {loadBjorliDtm10,sampleBjorliDtm10} from '../scenery/bjorli/bjorli-dtm10.js';
import {createShowcaseMesh,sampleTerrarium,sampleShowcaseSurface} from './showcase-mesh.js';
import {piperScenicGeo} from './showcase-piper-route.js';
import {loadMoldeDtm,sampleMoldeDtm,moldeTileDistance,skalaTileDistance} from '../scenery/molde/molde-terrain-detail.js';
import {applyShowcaseCloudShadows} from './showcase-cloud-shadows.js';
import {bjorliCreditRoute,creditFlightPose} from './showcase-credits.js';
import {ACTION_AIRFIELD} from './showcase-action.js';

import {addTerrainSurfaceDetail} from '../scenery/terrain/terrain-surface-detail.js';
import {bjorliGroundTextures} from '../scenery/bjorli/bjorli-ground-material.js';
import {BJORLI_RUNWAY as runway} from '../scenery/bjorli/bjorli-airfield-layout.js';
import {createApproachImagery,applyApproachImagery,runwayAxis} from '../scenery/bjorli/bjorli-approach-imagery.js';

// The standalone cinematic renderer owns the texture objects it passes
// directly to WebGL uniforms. Flight uses the Babylon scenery loader.
const imageLoader=new THREE.TextureLoader();
const cinematicMaps={
 showcase:true,
 load(url,ready){
  const texture=imageLoader.load(url,ready);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  return texture;
 },
 paint(canvas,anisotropy){
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=anisotropy;
  return texture;
 },
 makeMask(bytes,size){
  const texture=new THREE.DataTexture(bytes,size,size);
  texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
  return texture;
 }
};

export const SHOWCASE_SITE={lat:62.30,lon:8.10,elevationM:0,utcOffsetHours:2};
export const showcaseMotionTime=seconds=>seconds/3;
export const tileLongitude=(x,z)=>x/2**z*360-180;
export const tileLatitude=(y,z)=>Math.atan(Math.sinh(Math.PI*(1-2*y/2**z)))*180/Math.PI;
export function ridgeTileDistance(west,east,south,north){
 let distance=Infinity;
 for(let d=-700;d<=1800;d+=100){
  const x=-4600+Math.sin(2.15)*d,z=-4200-Math.cos(2.15)*d;
  const lon=SHOWCASE_SITE.lon+x/(111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180));
  const lat=SHOWCASE_SITE.lat-z/111320;
  distance=Math.min(distance,Math.hypot(Math.max(west-lon,0,lon-east)*111320*Math.cos(lat*Math.PI/180),Math.max(south-lat,0,lat-north)*111320));
 }
 return distance;
}
function bjorliCreditTileDistance(west,east,south,north){
 const route=bjorliCreditRoute(()=>0,SHOWCASE_SITE);let distance=Infinity;
 for(let t=0;t<=130;t+=10){
  const p=creditFlightPose(route,t).position,lon=SHOWCASE_SITE.lon+p.x/(111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180)),lat=SHOWCASE_SITE.lat-p.z/111320;
  distance=Math.min(distance,Math.hypot(Math.max(west-lon,0,lon-east)*111320*Math.cos(lat*Math.PI/180),Math.max(south-lat,0,lat-north)*111320));
 }
 return distance;
}
function terrainFinish(shader){
 // A gentle photographic highlight shoulder, not a road overlay. Preserve
 // hue and dark forest detail while reducing bright baked-in road contrast.
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float terrainHighlight=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
 diffuseColor.rgb*=1.-.16*smoothstep(.28,.85,terrainHighlight);
 `);
}
// Distance to the Piper's elevated Romsdalen river corridor.
export function piperTileDistance(west,east,south,north){
 let distance=Infinity;
 for(let t=0;t<=100;t+=5){
  const {lat,lon}=piperScenicGeo(t);
  const dx=Math.max(west-lon,0,lon-east)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),dz=Math.max(south-lat,0,lat-north)*111320;
  distance=Math.min(distance,Math.hypot(dx,dz));
 }
 return distance;
}
export function showcasePath(time){
 const phase=time/160;
 // Start northwest of the balloon flight and look back up Romsdalen.
 // The evening sun is behind the camera, revealing the lit fabric faces.
 return {x:-4500+3000*Math.cos(phase)+4200*Math.sin(phase),z:-5000+2500*Math.cos(phase)+5000*Math.sin(phase),y:2250+80*Math.cos(phase)};
}
export function showcaseHeading(sunDirection,time=0){
 // Frame the valley back toward Bjorli, independently of the lighting direction.
 // A small, slow pan preserves the panorama without chasing the actors.
 return 2.15+.035*Math.sin(time/95);
}

// Match the shader's UV convention for both north-up OSM and the
// south-up elevation mask. Reuse its single-channel data without copying.
export function showcaseWaterMask(mask,bounds){
 const {data,width,height}=mask.image;
 return (x,z)=>{
  const u=(x-bounds.x)/bounds.z,v=(z-bounds.y)/bounds.w;
  if(u<0||v<0||u>=1||v>=1)return false;
  const row=Math.floor(v*height);
  return data[(mask.flipY?row:height-1-row)*width+Math.floor(u*width)]>0;
 };
}

// A bounded scenic region, not the game's moving physics/terrain clipmap.
// Reuses Bjorli's Kartverket patch, with Mapzen heights across Romsdalen.
export function createShowcaseTerrain(scene,renderer,onProgress,{site=SHOWCASE_SITE,radius=6,detailLimit=12,landingFinish=false,actionAirfield=false,urbanFlyby=false,romsdalenFilm=false}={}){
 const group=new THREE.Group();group.name='Bjorli / Romsdalen showcase terrain';scene.add(group);
 const abort=new AbortController(),heightTiles=new Map(),detailCandidates=[];let disposed=false,complete=0,failed=0;
 const isMolde=Math.abs(site.lat-62.72)<.01&&Math.abs(site.lon-7.16)<.01;
 const shadeTime={value:0};
 const finish=(shader,highDetail=false,photographicSnow=false)=>{terrainFinish(shader);if(landingFinish){
  // Broken spring snow follows elevation and slope. Photographic rock and
  // vegetation remain visible between patches and across the valley floor.
  shader.vertexShader='varying vec3 landingGround;varying float landingSlope;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   landingGround=position;landingSlope=normal.y;`);
  shader.fragmentShader='varying vec3 landingGround;varying float landingSlope;\n'+shader.fragmentShader;
  if(photographicSnow){
   shader.uniforms.plateauPhotoSnow=valleyPassActive;
   shader.fragmentShader='uniform float plateauPhotoSnow;\n'+shader.fragmentShader;
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float snowLine=1440.+95.*sin(landingGround.x*.0021+landingGround.z*.0013)
    +65.*sin(landingGround.z*.0047)+30.*sin(landingGround.x*.018-landingGround.z*.012);
   float snow=smoothstep(snowLine,snowLine+110.,landingGround.y)*smoothstep(.60,.91,landingSlope);
   ${photographicSnow?`
   // The streamed crest photo already resolves melt channels and exposed rock.
   // Use its snow as the surface colour once the film reaches Bruraskaret.
   snow*=1.-plateauPhotoSnow;
   `:''}
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.83,.87),snow*.87);
   `);
  if(highDetail)landingImagery.apply(shader);
 }if(isMolde||landingFinish)applyShowcaseCloudShadows(shader,shadeTime);};
 const localHeights=(isMolde?loadMoldeDtm():loadBjorliDtm10()).catch(error=>console.warn('Local heights unavailable; using Mapzen',error));
 const z=11,n=2**z,center={x:Math.floor((site.lon+180)/360*n),y:Math.floor((1-Math.asinh(Math.tan(site.lat*Math.PI/180))/Math.PI)/2*n)};
 const tasks=[];for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++)tasks.push({x:center.x+x,y:center.y+y,ring:Math.max(Math.abs(x),Math.abs(y))});tasks.sort((a,b)=>a.ring-b.ring);
 const horizon=[];
 if(landingFinish&&radius>2){
  const bearing=ACTION_AIRFIELD.heading+Math.PI;
  for(let dy=-10;dy<=10;dy++)for(let dx=-10;dx<=10;dx++){
   const ring=Math.max(Math.abs(dx),Math.abs(dy));
   const forward=dx*Math.sin(bearing)-dy*Math.cos(bearing);
   if(ring>radius&&forward>Math.hypot(dx,dy)*.26)horizon.push({x:center.x+dx,y:center.y+dy,ring});
  }
  horizon.sort((a,b)=>a.ring-b.ring);
 }
 let openingTilesPending=tasks.filter(tile=>tile.ring<=2).length;
 const total=tasks.length+horizon.length;
 // The harbour and flight line lie inside this single zoom-11 terrain tile.
 const harbourTile=(x,y)=>urbanFlyby&&(x===1067||x===1068)&&y===564;
 const townHeights=urbanFlyby?loadAndalsnesDtm():null;
 const trollTile=(x,y)=>romsdalenFilm&&y===565&&(x===1067||x===1068);
 const valleyGrid={west:7.709,east:7.835,south:62.480,north:62.536,width:840,height:800};
 const valleyGrids=[valleyGrid];
 async function loadValley(){
  const response=await fetch('/terrain/trollveggen/valley-dtm.u16',{signal:abort.signal});
  if(!response.ok)throw Error('Valley elevations HTTP '+response.status);
  const bytes=new DataView(await response.arrayBuffer()),count=valleyGrid.width*valleyGrid.height;
  if(bytes.byteLength!==2*count)throw Error('Unexpected valley raster dimensions');
  const data=new DataView(new ArrayBuffer(count*4));
  for(let i=0;i<count;i++)data.setFloat32(4*i,bytes.getUint16(2*i,true)*.1,true);
  Object.assign(valleyGrid,{data,little:true});
 }
 const valleyReady=romsdalenFilm?loadValley().catch(error=>{if(!disposed)console.warn('Valley elevation fallback',error);}):null;
 const trollGrids=romsdalenFilm?[{...trollDtmArea}]:[];
 const crestTexture=romsdalenFilm?new THREE.Texture():null;
 const crestReady={value:0};
 const summitCells=new Map();
 async function loadCrest(){
  const grid=trollGrids[0],raster=await image('/terrain/trollveggen/crest-dtm.png');
  try{
   if(disposed)return;
   if(raster.width!==grid.width||raster.height!==grid.height)throw Error('Unexpected crest raster dimensions');
   const canvas=document.createElement('canvas');canvas.width=grid.width;canvas.height=grid.height;
   const ctx=canvas.getContext('2d');ctx.drawImage(raster,0,0);
   const bytes=ctx.getImageData(0,0,grid.width,grid.height).data;
   const heights=new Float32Array(grid.width*grid.height);
   for(let i=0;i<heights.length;i++)heights[i]=((bytes[4*i]<<8)+bytes[4*i+1])*.1;
   grid.data=new DataView(heights.buffer);grid.little=new Uint8Array(new Uint16Array([1]).buffer)[0]===1;
   for(const {tx,ty,height} of summitSamples(grid,z)){
    const cellX=Math.floor(tx*16),cellY=Math.floor(ty*16),key=cellX+','+cellY;
    if(!summitCells.has(key))summitCells.set(key,[]);
    summitCells.get(key).push({u:tx*16-cellX,v:ty*16-cellY,height});
   }
   crestTexture.image=canvas;crestTexture.generateMipmaps=false;
   crestTexture.minFilter=THREE.LinearFilter;crestTexture.needsUpdate=true;crestReady.value=1;
  }finally{raster.close();}
 }
 const trollHeights=romsdalenFilm?loadCrest().catch(()=>disposed?null:loadArea(trollGrids[0]))
  .catch(error=>console.warn('Trollveggen terrain fallback',error)):null;
 const resolution=(x,y)=>{
  if(harbourTile(x,y))return 512;
  const ring=Math.max(Math.abs(x-center.x),Math.abs(y-center.y));
  if(actionAirfield&&tileLongitude(x,z)<=ACTION_AIRFIELD.lon&&tileLongitude(x+1,z)>=ACTION_AIRFIELD.lon&&tileLatitude(y,z)>=ACTION_AIRFIELD.lat&&tileLatitude(y+1,z)<=ACTION_AIRFIELD.lat)return 512;
  if(!isMolde)return ring<=1?128:ring<=3?64:32;
  if(skalaTileDistance(tileLongitude(x,z),tileLongitude(x+1,z),tileLatitude(y+1,z),tileLatitude(y,z))<700)return 256;
  const routeDistance=moldeTileDistance(tileLongitude(x,z),tileLongitude(x+1,z),tileLatitude(y+1,z),tileLatitude(y,z));
  return ring<=1?(routeDistance<1500?512:256):ring<=2?128:ring<=3?64:32;
 };
 const cos=Math.cos(SHOWCASE_SITE.lat*Math.PI/180);
 async function image(url){const response=await fetch(url,{signal:abort.signal});if(!response.ok)throw new Error(`Scenery image ${response.status}`);return createImageBitmap(await response.blob());}
 const originX=(ACTION_AIRFIELD.lon-SHOWCASE_SITE.lon)*111320*cos;
 const originZ=(SHOWCASE_SITE.lat-ACTION_AIRFIELD.lat)*111320;
 const localScale=Math.cos(ACTION_AIRFIELD.lat*Math.PI/180)/cos;
 const patch=isMolde?null:createApproachImagery(renderer,image,abort.signal,cinematicMaps.paint);
 const photos=(site,layouts)=>createLandingTerrainImagery(site,renderer,image,abort.signal,layouts,cinematicMaps);
 const landingImagery=landingFinish?photos(site):null;
 const harbourImagery=urbanFlyby?photos(SHOWCASE_SITE,
  [[62.550,7.695,16,16],[62.564,7.695,18,16],[62.567,7.689,19,12],[62.568,7.689,20,10]].map(([lat,lon,zoom,count])=>{
   const layout=photoLayout(SHOWCASE_SITE,renderer.capabilities.maxTextureSize,lat,lon,zoom,count);
   if(zoom===20)layout.nativeFocus={lat,lon};
   return layout;
  })):null;
 const trollImagery=romsdalenFilm?photos(SHOWCASE_SITE,
  [[16,12],[17,14],[18,16]].map(([zoom,count])=>{
   const layout=photoLayout(SHOWCASE_SITE,renderer.capabilities.maxTextureSize,trollRim.lat,trollRim.lon,zoom,count);
   return layout;
  })):null;
 const valleyImagery=romsdalenFilm?photos(SHOWCASE_SITE,
  [[15,17085,9035,'valley-wide'],[16,34174,18078,'valley-floor']].map(([zoom,x,y,name])=>({
   ...tilePhotoLayout(SHOWCASE_SITE,zoom,x,y,12),src:'/terrain/trollveggen/'+name+'.jpg'
  }))):null;
 if(valleyImagery)void valleyImagery.load();
 const crestSun=romsdalenFilm?new THREE.TextureLoader().load('/terrain/trollveggen/crest-sun.png'):null;
 const valleyPassActive={value:0};
 const rockReady={value:0};
 const cliffRock=trollImagery?new THREE.TextureLoader().load('/terrain/trollveggen/cliff-surface.png',()=>{rockReady.value=1;}):null;
 if(cliffRock){
  cliffRock.wrapS=cliffRock.wrapT=THREE.RepeatWrapping;
  cliffRock.colorSpace=THREE.NoColorSpace;
  cliffRock.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  void trollImagery.load();
 }
 if(harbourImagery)void harbourImagery.load();
 const fieldMaterials=[],landingSurfaces=new Map();
 // Each z11 tile contains at most 16×16 patches. Keep references to the
 // rendered attributes so vegetation can use the actual triangle heights.
 const surfaceKey=(x,y,col,row)=>(y*n+x)*256+row*16+col;
 let waterMask=null;

 let nearField=false,runwayTileReady=false;
 function configureFieldMaterial(material){
  material.onBeforeCompile=nearField?airfieldFinish:shader=>finish(shader,material.userData.landingDetail);
  material.customProgramCacheKey=()=> 'bjorli-field-'+landingFinish+'-'+nearField+'-'+material.userData.landingDetail;
  material.needsUpdate=true;
 }
 function airfieldFinish(shader){
  finish(shader,landingFinish);
  // Mesh positions are in the showcase frame even when the preview moves its parent.
  shader.vertexShader='varying vec3 vTerrainWorldPosition;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vTerrainWorldPosition=vec3((position.x-${originX})*${localScale},position.y-${ACTION_AIRFIELD.elevation.toFixed(1)},position.z-${originZ});`);
  shader.fragmentShader='varying vec3 vTerrainWorldPosition;uniform vec2 runwayCenter,runwayAxis;const float terrainPhotoOnly=0.;\n'+shader.fragmentShader;
  shader.uniforms.runwayAxis={value:runwayAxis};shader.uniforms.runwayCenter={value:new THREE.Vector2(runway.centerX,runway.centerZ)};
  // The elevated overview uses aerial detail. Reserve close-ground scan
  // samplers for the low-altitude airfield views on 16-sampler GPUs.
  if(!landingFinish)addTerrainSurfaceDetail(shader,{scannedGround:bjorliGroundTextures(cinematicMaps)});
  applyApproachImagery(shader,patch);
 }
 async function elevation(tx,ty){const bitmap=await image(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`);if(disposed){bitmap.close();return;}const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();heightTiles.set(`${tx}/${ty}`,ctx.getImageData(0,0,256,256).data);}
 function height(lat,lon){
  const tx=(lon+180)/360*n,ty=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n;
  let h=sampleTerrarium(heightTiles,tx,ty);
  if(isMolde)return sampleMoldeDtm(lat,lon,h);
  const east=(lon-8.245278)*111320*Math.cos(62.235*Math.PI/180),south=(62.235-lat)*111320,local=sampleBjorliDtm10(east,south);
  if(local!==null){const blend=THREE.MathUtils.smoothstep(8000-Math.max(Math.abs(east),Math.abs(south)),0,700);h=THREE.MathUtils.lerp(h,local,blend);}
  if(actionAirfield){
   const a=ACTION_AIRFIELD,along=east*Math.sin(a.heading)-south*Math.cos(a.heading),across=east*Math.cos(a.heading)+south*Math.sin(a.heading);
   const weight=(1-THREE.MathUtils.smoothstep(Math.abs(across),22,90))*(1-THREE.MathUtils.smoothstep(Math.abs(along),460,560));
   h=THREE.MathUtils.lerp(h,a.elevation,weight);
  }
  if(romsdalenFilm){
   const margin=Math.min((lon-valleyGrid.west)*111320*cos,(valleyGrid.east-lon)*111320*cos,
    (lat-valleyGrid.south)*111320,(valleyGrid.north-lat)*111320);
   if(margin>0)h=THREE.MathUtils.lerp(h,sampleDtmAreas(valleyGrids,lat,lon,h),THREE.MathUtils.smoothstep(margin,0,100));
   h=sampleDtmAreas(trollGrids,lat,lon,h);
  }
  return urbanFlyby?sampleAndalsnesDtm(lat,lon,h):h;
 }
 async function photo(tx,ty,detail=1){
  const side=2**detail,canvas=document.createElement('canvas');canvas.width=canvas.height=256*side;const ctx=canvas.getContext('2d');
  // Sequential within each tile keeps total request concurrency at four.
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){const bitmap=await image(imageryUrl('bjorli',z+detail,tx*side+i,ty*side+j));ctx.drawImage(bitmap,i*256,j*256,256,256);bitmap.close();}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());return texture;
 }
 async function tile({x,y,ring}){
  const north=tileLatitude(y,z),south=tileLatitude(y+1,z),west=tileLongitude(x,z),east=tileLongitude(x+1,z);
  if(disposed||!heightTiles.has(`${x}/${y}`))return;
  let map=null;try{map=await photo(x,y,harbourTile(x,y)||ring<=1?2:ring<=3?1:0);}catch(error){if(disposed)return;failed++;console.warn('Showcase imagery unavailable',error);}
  if(disposed){map?.dispose();return;}
  if(harbourTile(x,y))await townHeights;
  if(romsdalenFilm&&east>=valleyGrid.west&&west<=valleyGrid.east&&north>=valleyGrid.south&&south<=valleyGrid.north)await valleyReady;
  if(trollTile(x,y))await trollHeights;
  if(disposed){map?.dispose();return;}
  const point=(u,v)=>{
   const lat=tileLatitude(y+v,z),lon=tileLongitude(x+u,z);
   return [(lon-SHOWCASE_SITE.lon)*111320*cos,height(lat,lon),(SHOWCASE_SITE.lat-lat)*111320];
  };
  const material=new THREE.MeshStandardMaterial({map,color:map?0xffffff:0x69745b,roughness:1,metalness:0,emissive:0x333333,emissiveMap:map,emissiveIntensity:.12});
  const local=!isMolde&&west<ACTION_AIRFIELD.lon+.032&&east>ACTION_AIRFIELD.lon-.032&&north>ACTION_AIRFIELD.lat-.015&&south<ACTION_AIRFIELD.lat+.015;
  material.userData.landingDetail=landingImagery?.intersects((west-SHOWCASE_SITE.lon)*111320*cos,(east-SHOWCASE_SITE.lon)*111320*cos,(SHOWCASE_SITE.lat-north)*111320,(SHOWCASE_SITE.lat-south)*111320)??false;
  material.onBeforeCompile=shader=>finish(shader,material.userData.landingDetail);
  material.customProgramCacheKey=()=> 'showcase-terrain-highlight-v3-'+isMolde+'-'+landingFinish+'-'+material.userData.landingDetail;
  if(harbourTile(x,y)){
   material.onBeforeCompile=shader=>{finish(shader);harbourImagery.apply(shader);};
   material.customProgramCacheKey=()=> 'andalsnes-harbour-photo-v1';
   void harbourImagery.load();
  }
  if(trollTile(x,y)){
   material.onBeforeCompile=shader=>{
    finish(shader,false,true);trollImagery.apply(shader);
    const area=trollDtmArea,spanX=(area.east-area.west)*111320*cos,spanZ=(area.north-area.south)*111320;
    shader.uniforms.crestDtm={value:crestTexture};
    shader.uniforms.crestReady=crestReady;
    shader.uniforms.crestSun={value:crestSun};
    shader.uniforms.valleyPassActive=valleyPassActive;
    shader.uniforms.crestBounds={value:new THREE.Vector4((area.west-SHOWCASE_SITE.lon)*111320*cos,(SHOWCASE_SITE.lat-area.south)*111320,spanX,spanZ)};
    shader.fragmentShader=`uniform sampler2D crestDtm,crestSun;uniform float crestReady,valleyPassActive;uniform vec4 crestBounds;
     float crestHeight(vec2 uv){return dot(texture2D(crestDtm,uv).rg,vec2(6528.,25.5));}
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
     vec2 crestUv=(landingGround.xz-crestBounds.xy)/vec2(crestBounds.z,-crestBounds.w);
     vec2 stepUV=1./vec2(textureSize(crestDtm,0));
     vec2 margin=min(crestUv,1.-crestUv)*crestBounds.zw;
     float weight=crestReady*smoothstep(3.,16.,min(margin.x,margin.y))*(1.-smoothstep(1400.,2400.,length(vViewPosition)));
     if(weight>0.){
      vec2 stepM=stepUV*crestBounds.zw;
      float eastRise=(crestHeight(crestUv+vec2(stepUV.x,0.))-crestHeight(crestUv-vec2(stepUV.x,0.)))/(2.*stepM.x);
      float northRise=(crestHeight(crestUv+vec2(0.,stepUV.y))-crestHeight(crestUv-vec2(0.,stepUV.y)))/(2.*stepM.y);
      vec3 surveyedNormal=normalize(mat3(viewMatrix)*vec3(-eastRise,1.,northRise));
      normal=normalize(mix(normal,surveyedNormal,weight*.72));
     }
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
     float blockedSky=texture2D(crestDtm,crestUv).b;
     reflectedLight.indirectDiffuse*=1.-.52*blockedSky*weight;
     // Preserve the darkest photographic shadows and the sky-lit fill.
     float photographedLight=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
     float sunBlock=texture2D(crestSun,crestUv).r*smoothstep(3.,30.,min(margin.x,margin.y));
     reflectedLight.directDiffuse*=1.-.52*sunBlock*valleyPassActive*smoothstep(.018,.14,photographedLight);
    `);
   };
   material.customProgramCacheKey=()=> 'trollveggen-rock-photo';
  }
  if(valleyImagery?.intersects((west-SHOWCASE_SITE.lon)*111320*cos,(east-SHOWCASE_SITE.lon)*111320*cos,
    (SHOWCASE_SITE.lat-north)*111320,(SHOWCASE_SITE.lat-south)*111320)){
   const previousFinish=material.onBeforeCompile,previousKey=material.customProgramCacheKey();
   material.onBeforeCompile=shader=>{
    previousFinish(shader);valleyImagery.apply(shader,'valley');
    applyTrollveggenCliffs(shader,cliffRock,rockReady,valleyPassActive,trollTile(x,y));
   };
   material.customProgramCacheKey=()=>previousKey+'-valley';
  }
  if(local){fieldMaterials.push(material);configureFieldMaterial(material);}
  // Subdivide locally so harbour piers, shorelines and the Nesaksla ridge
  // can use metre-scale elevations without tessellating the whole valley.
  const divisions=trollTile(x,y)?16:harbourTile(x,y)?8:1;
  function density(col,row){
   if(divisions===1)return resolution(x,y);
   const lon=tileLongitude(x+(col+.5)/divisions,z),lat=tileLatitude(y+(row+.5)/divisions,z);
   const valleySegments=romsdalenFilm&&valleyGrid.data&&lon>valleyGrid.west-.005&&lon<valleyGrid.east+.005&&
    lat>valleyGrid.south-.003&&lat<valleyGrid.north+.003?1024/divisions:0;
   if(trollTile(x,y)){
    const distance=Math.hypot((lon-trollRim.lon)*111320*cos,(lat-trollRim.lat)*111320);
    return Math.max(valleySegments,distance<640&&crestReady.value?512:distance<1100?256:distance<2200?128:distance<3600?32:8);
   }
   if(Math.abs(lon-7.690)<.012&&Math.abs(lat-62.567)<.005)return 512;
   if(Math.abs(lon-7.70)<.032&&Math.abs(lat-62.555)<.019)return 256;
   if(lon>=7.61&&lon<=7.76&&lat>=62.512&&lat<=62.59)return 128;
   return Math.max(32,valleySegments);
  }
  for(let row=0;row<divisions;row++)for(let col=0;col<divisions;col++){
   const segments=density(col,row);
   // Across the two crest tiles the next subcell uses the same density rule.
   const adjacent=(c,r,dx,dy)=>(c>=0&&r>=0&&c<divisions&&r<divisions)||(trollTile(x,y)&&trollTile(x+dx,y+dy))?density(c,r):
    Math.max(1,resolution(x+dx,y+dy)/divisions);
   const samples=trollTile(x,y)?summitCells.get((x*16+col)+','+(y*16+row)):null;
   const geometry=createShowcaseMesh({segments,refine:samples?(n,points)=>summitRefinements(samples,n,points):null,edges:{
    north:Math.min(segments,adjacent(col,row-1,0,-1)),south:Math.min(segments,adjacent(col,row+1,0,1)),
    west:Math.min(segments,adjacent(col-1,row,-1,0)),east:Math.min(segments,adjacent(col+1,row,1,0))},
    point:(u,v)=>point((col+u)/divisions,(row+v)/divisions)});
   if(divisions>1){
    const uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(col+uv.getX(i))/divisions,1-(row+1-uv.getY(i))/divisions);
   }
   const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh);
   const landing=divisions>1||(romsdalenFilm&&x>=1067&&x<=1069&&y>=564&&y<=566)||(landingFinish&&ring<=2)||(isMolde&&skalaTileDistance(west,east,south,north)<700);
   landingSurfaces.set(surfaceKey(x,y,col,row),{landing,material,positions:geometry.attributes.position,segments,splits:geometry.userData.summitSplits});
   if(divisions>1&&col===divisions-1){await new Promise(resolve=>setTimeout(resolve,0));if(disposed)return;}
  }
  if(map&&west<=ACTION_AIRFIELD.lon&&east>=ACTION_AIRFIELD.lon&&south<=ACTION_AIRFIELD.lat&&north>=ACTION_AIRFIELD.lat){
   runwayTileReady=true;
   void landingImagery?.load();
  }
  if(ring<=3){const eastM=((west+east)/2-SHOWCASE_SITE.lon)*111320*cos,southM=(SHOWCASE_SITE.lat-(north+south)/2)*111320;let distance=Infinity;for(let t=0;t<700;t+=10){const p=showcasePath(t);distance=Math.min(distance,Math.hypot(p.x-eastM,p.z-southM));}detailCandidates.push({x,y,material,distance,valleyDistance:ridgeTileDistance(west,east,south,north)});}
 }
 async function worker(queue){while(queue.length&&!disposed){const next=queue.shift();try{await tile(next);}catch(error){if(!disposed){failed++;console.warn('Showcase terrain unavailable',error);}}finally{if(next.ring<=2)openingTilesPending--;complete++;if(!disposed)onProgress({complete,total,failed});}}}
 // Sample neighbouring heights before building each region. Stream the
 // extra horizon only after the original scene has finished loading.
 async function loadRegion(queue){
  const heights=queue.slice();
  async function heightWorker(){while(heights.length&&!disposed){const {x,y}=heights.shift();try{await elevation(x,y);}catch(error){if(!disposed){failed++;console.warn('Showcase elevation unavailable',error);}}}}
  await Promise.all([localHeights,...Array.from({length:4},heightWorker)]);
  await Promise.all(Array.from({length:4},()=>worker(queue)));
 }
 // Start the photographic face during terrain streaming so the first pass can use it.
 const baseReady=loadRegion(tasks);
 const horizonReady=baseReady.then(()=>horizon.length?loadRegion(horizon):undefined);
 const detailReady=baseReady.then(async()=>{
  if(disposed)return;
  // Both the original ridge shot and the cloud-credit valley need sharp imagery.
  // At most four 4096px atlases (real z15 imagery); others stay at 2048px.
  if(landingFinish)for(const t of detailCandidates){
   const west=tileLongitude(t.x,z),east=tileLongitude(t.x+1,z),south=tileLatitude(t.y+1,z),north=tileLatitude(t.y,z);
   t.valleyDistance=bjorliCreditTileDistance(west,east,south,north);
   if(trollTile(t.x,t.y))t.valleyDistance=0;
   t.distance=Math.hypot(((west+east)/2-ACTION_AIRFIELD.lon)*111320*cos,(ACTION_AIRFIELD.lat-(north+south)/2)*111320);
  }
  else if(isMolde)for(const t of detailCandidates){const bounds=[tileLongitude(t.x,z),tileLongitude(t.x+1,z),tileLatitude(t.y+1,z),tileLatitude(t.y,z)];t.distance=t.valleyDistance=Math.min(moldeTileDistance(...bounds),skalaTileDistance(...bounds));}
  else for(const t of detailCandidates)t.valleyDistance=Math.min(t.valleyDistance,piperTileDistance(tileLongitude(t.x,z),tileLongitude(t.x+1,z),tileLatitude(t.y+1,z),tileLatitude(t.y,z)),bjorliCreditTileDistance(tileLongitude(t.x,z),tileLongitude(t.x+1,z),tileLatitude(t.y+1,z),tileLatitude(t.y,z)));
  const valley=detailCandidates.filter(t=>t.valleyDistance<3000).sort((a,b)=>a.valleyDistance-b.valleyDistance).slice(0,Math.min(landingFinish?0:4,detailLimit));
  const queue=[...valley,...detailCandidates.filter(t=>!valley.includes(t)).sort((a,b)=>Math.min(a.distance,a.valleyDistance)-Math.min(b.distance,b.valleyDistance)).slice(0,detailLimit-valley.length)],detailTotal=queue.length;let detailed=0;
  const detailWorker=async()=>{while(queue.length&&!disposed){const candidate=queue.shift(),{x,y,material}=candidate;try{const map=await photo(x,y,valley.includes(candidate)?4:3);if(disposed){map.dispose();return;}const previous=material.map;material.map=material.emissiveMap=map;material.needsUpdate=true;previous?.dispose();}catch(error){if(!disposed){failed++;console.warn('Showcase detail upgrade unavailable; retaining base imagery',error);}}finally{detailed++;if(!disposed)onProgress({complete,total,failed,detailed,detailTotal});}}};
  onProgress({complete,total,failed,detailed,detailTotal});await Promise.all(Array.from({length:4},detailWorker));
 });
 const ready=Promise.all([detailReady,horizonReady]);
 // Four adjacent photographs cover at least half a tile (~4.5 km) in all
 // directions. Keep the material reference so streamed upgrades take effect
 // without replanting. The planner uses its own airfield origin and scale.
 function updateVegetationColour(colour,x,zSouth,offsetX=0,offsetZ=0,scale=1){
  const tx=Math.floor((SHOWCASE_SITE.lon+x/(111320*cos)+180)/360*n-.5);
  const ty=Math.floor((1-Math.asinh(Math.tan((SHOWCASE_SITE.lat-zSouth/111320)*Math.PI/180))/Math.PI)*n/2-.5);
  for(let k=0;k<4;k++){
   const i=tx+(k&1),j=ty+(k>>1);
   const map=landingSurfaces.get(surfaceKey(i,j,0,0))?.material.map??null;
   if(map===colour.mapAt(k))continue;
   const west=(tileLongitude(i,z)-SHOWCASE_SITE.lon)*111320*cos;
   const north=(SHOWCASE_SITE.lat-tileLatitude(j,z))*111320;
   const width=360/n*111320*cos,depth=(tileLatitude(j,z)-tileLatitude(j+1,z))*111320;
   colour.set(k,map,(west-offsetX)*scale,north-offsetZ,width*scale,depth);
  }
 }
 // Only the neighbourhood around the camera can affect visible trees. A
 // distant horizon tile finishing shouldn't restart vegetation generation.
 function vegetationRevision(x,zSouth){
  const tx=Math.floor((SHOWCASE_SITE.lon+x/(111320*cos)+180)/360*n);
  const ty=Math.floor((1-Math.asinh(Math.tan((SHOWCASE_SITE.lat-zSouth/111320)*Math.PI/180))/Math.PI)*n/2);
  let signature=Number(!!waterMask);
  for(let i=tx-1;i<=tx+1;i++)for(let j=ty-1;j<=ty+1;j++){
   const last=trollTile(i,j)?15:harbourTile(i,j)?7:0;
   signature=2*signature+Number(landingSurfaces.has(surfaceKey(i,j,last,last)));
  }
  return signature;
 }
 function surfaceHeightAt(x,zSouth,allSurfaces=false){
  const lon=SHOWCASE_SITE.lon+x/(111320*cos),lat=SHOWCASE_SITE.lat-zSouth/111320;
  const tx=(lon+180)/360*n,ty=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*n/2;
  const col=Math.floor(tx),row=Math.floor(ty),divisions=trollTile(col,row)?16:harbourTile(col,row)?8:1;
  const px=(tx-col)*divisions,py=(ty-row)*divisions,subX=Math.floor(px),subY=Math.floor(py);
  const tile=landingSurfaces.get(surfaceKey(col,row,subX,subY));
  if(!tile||(!allSurfaces&&!tile.landing))return null;
  return sampleShowcaseSurface(tile,px-subX,py-subY);
 }
 return {ready,baseReady,surfaceHeightAt,vegetationRevision,updateVegetationColour,
  vegetationHeightAt:(x,z)=>surfaceHeightAt(x,z,true),
  isSea:(x,z)=>waterMask?.(x,z)??false,
  get openingTerrainReady(){return openingTilesPending===0;},get harbourPhotoReady(){return harbourImagery?.readyForPreview??true;},get runwayTileReady(){return runwayTileReady;},get hasTerrain(){return group.children.length>0;},update(seconds,view,valleyPass=false){
  valleyPassActive.value=Number(valleyPass);
  shadeTime.value=seconds;
  if(!patch||!view)return;
  const x=(view.x-originX)*localScale,z=view.z-originZ;
  const distance=Math.hypot(x,z,view.y-ACTION_AIRFIELD.elevation);
  // Hysteresis avoids switching materials on every frame at the boundary.
  const active=distance<(nearField?4200:3500);
  if(active!==nearField){nearField=active;fieldMaterials.forEach(configureFieldMaterial);}
  if(active)void patch.load(x,z);
 },setVisible(visible){group.visible=visible;},excludeWater(mask,bounds){
  waterMask=showcaseWaterMask(mask,bounds);
  group.traverse(mesh=>{if(!mesh.isMesh)return;
   mesh.material.onBeforeCompile=shader=>{
    finish(shader);
    shader.uniforms.fjordTerrainMask={value:mask};shader.uniforms.fjordTerrainBounds={value:bounds};
    shader.vertexShader='varying vec3 fjordTerrainWorld;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfjordTerrainWorld=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='uniform sampler2D fjordTerrainMask;uniform vec4 fjordTerrainBounds;varying vec3 fjordTerrainWorld;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
     vec2 waterUv=vec2((fjordTerrainWorld.x-fjordTerrainBounds.x)/fjordTerrainBounds.z,1.-(fjordTerrainWorld.z-fjordTerrainBounds.y)/fjordTerrainBounds.w);
     if(all(greaterThanEqual(waterUv,vec2(0.)))&&all(lessThanEqual(waterUv,vec2(1.)))&&texture2D(fjordTerrainMask,waterUv).r>=.9999)discard;
    `);
   };
   mesh.material.customProgramCacheKey=()=> 'showcase-terrain-masked-water-v5-'+isMolde;mesh.material.needsUpdate=true;
  });
 },heightAt(x,z){return height(SHOWCASE_SITE.lat-z/111320,SHOWCASE_SITE.lon+x/(111320*cos));},dispose(){disposed=true;abort.abort();crestTexture?.dispose();crestSun?.dispose();cliffRock?.dispose();valleyImagery?.dispose();trollImagery?.dispose();harbourImagery?.dispose();landingImagery?.dispose();patch?.dispose();heightTiles.clear();landingSurfaces.clear();group.removeFromParent();group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();});}};
}
