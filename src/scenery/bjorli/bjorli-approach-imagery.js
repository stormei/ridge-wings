// One runway-aligned 2048 x 384 m footprint on the existing terrain surface.
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {paintMap} from '../airfield/ground.js';
import {BJORLI_RUNWAY as runway} from './bjorli-airfield-layout.js';
import {imageryUrl} from '../swiss-scenery.js';
import {ACTION_AIRFIELD as field} from '../../showcase/showcase-action.js';

const heading=runway.headingDeg*Math.PI/180;
export const runwayAxis=new Vector2(Math.sin(heading),-Math.cos(heading));
const cos=Math.cos(field.lat*Math.PI/180),zoom=18,tiles=2**zoom;
const tileX=(lon)=>(lon+180)/360*tiles;
const tileY=(lat)=>(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*tiles;
const east=x=>(x/tiles*360-180-field.lon)*111320*cos-runway.centerX;
const south=y=>(field.lat-Math.atan(Math.sinh(Math.PI*(1-2*y/tiles)))*180/Math.PI)*111320-runway.centerZ;
const length=2048,width=384;

export function approachTiles(viewX=0,viewZ=0){
 const corners=[];
 for(const a of [-length/2,length/2])for(const b of [-width/2,width/2]){
  corners.push([tileX(field.lon+(runway.centerX+a*runwayAxis.x-b*runwayAxis.y)/(111320*cos)),
   tileY(field.lat-(runway.centerZ+a*runwayAxis.y+b*runwayAxis.x)/111320)]);
 }
 const jobs=[];
 for(let x=Math.floor(Math.min(...corners.map(c=>c[0])));x<=Math.floor(Math.max(...corners.map(c=>c[0])));x++){
  for(let y=Math.floor(Math.min(...corners.map(c=>c[1])));y<=Math.floor(Math.max(...corners.map(c=>c[1])));y++){
   const left=east(x),top=south(y),dx=east(x+1)-left,dz=south(y+1)-top;
   const cx=left+dx/2,cz=top+dz/2;
   if(Math.abs(cx*runwayAxis.x+cz*runwayAxis.y)>length/2+(Math.abs(dx*runwayAxis.x)+Math.abs(dz*runwayAxis.y))/2)continue;
   if(Math.abs(-cx*runwayAxis.y+cz*runwayAxis.x)>width/2+(Math.abs(dx*runwayAxis.y)+Math.abs(dz*runwayAxis.x))/2)continue;
   jobs.push({x,y,left,top,dx,dz,distance:Math.hypot(cx-viewX,cz-viewZ)});
  }
 }
 return jobs.sort((a,b)=>a.distance-b.distance);
}

export function createApproachImagery(renderer,image,signal,paint=paintMap){
 const map={value:null},ready={value:0};let started=false;
 async function load(viewX,viewZ){
  if(started||signal.aborted)return;
  started=true;
  const scale=Math.min(2,renderer.capabilities.maxTextureSize/length);
  const canvas=document.createElement('canvas');canvas.width=length*scale;canvas.height=width*scale;
  const ctx=canvas.getContext('2d'),{x:a,y:b}=runwayAxis;
  ctx.setTransform(scale*a,-scale*b,scale*b,scale*a,canvas.width/2,canvas.height/2);
  const texture=paint(canvas,Math.min(8,renderer.capabilities.getMaxAnisotropy()));
  map.value=texture;
  const jobs=approachTiles(viewX,viewZ);let painted=0;
  async function worker(){
   while(jobs.length&&!signal.aborted){
    const tile=jobs.shift();
    try{
     const bitmap=await image(imageryUrl('bjorli',zoom,tile.x,tile.y)+'?blankTile=false');
     if(!signal.aborted){
      ctx.drawImage(bitmap,tile.left-.15,tile.top-.15,tile.dx+.3,tile.dz+.3);
      if(++painted===1||painted%32===0){texture.needsUpdate=true;ready.value=1;}
     }
     bitmap.close();
    }catch{ /* Transparent cells retain the regional photograph. */ }
   }
  }
  await Promise.all([worker(),worker()]);
  if(!signal.aborted&&painted)texture.needsUpdate=true;
 }
 return {map,ready,load,dispose(){map.value?.dispose();map.value=null;ready.value=0;}};
}

export function applyApproachImagery(shader,patch){
 shader.uniforms.approachImage=patch.map;shader.uniforms.approachReady=patch.ready;
 shader.fragmentShader='uniform sampler2D approachImage;uniform float approachReady;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 vec2 approachDelta=vTerrainWorldPosition.xz-runwayCenter;
 vec2 approachUv=vec2(dot(approachDelta,runwayAxis)/2048.,-dot(approachDelta,vec2(-runwayAxis.y,runwayAxis.x))/384.)+.5;
 vec2 approachEdge=min(approachUv,1.-approachUv)*vec2(2048.,384.);
 if(approachReady>.5&&min(approachEdge.x,approachEdge.y)>0.){
  vec4 localPhoto=texture2D(approachImage,approachUv);
  diffuseColor.rgb=mix(diffuseColor.rgb,localPhoto.rgb,localPhoto.a*smoothstep(0.,24.,min(approachEdge.x,approachEdge.y)));
 }`);
}
