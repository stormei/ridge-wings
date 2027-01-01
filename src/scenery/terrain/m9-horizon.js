import {Constants} from '@babylonjs/core/Engines/constants.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {halfWidth,outerRow,rows,horizonGrid} from './m9-skyline.js';

export const horizon9Uniforms=['horizonFar9','horizonLocal9','horizonSize9'].map(name=>({name,size:4,type:'vec4'}));
export const horizon9Varying='\nvarying horizon9: vec2f;\n';
export const horizon9Vertex=`
var horizonAtlas9Sampler:sampler;
var horizonAtlas9:texture_2d<f32>;
fn landscapeVisibility9(point:vec3f,sun:vec3f)->vec2f{
 let gridL=uniforms.horizonLocal9;
 let uvL=(point.xz-gridL.xy)*gridL.zw;
 let inside=uniforms.horizonSize9.y>0. && all(uvL>=vec2f(0.)) && all(uvL<=vec2f(1.));
 let grid=select(uniforms.horizonFar9,gridL,inside);
 let uv=(point.xz-grid.xy)*grid.zw;
 let segments=select(uniforms.horizonSize9.x,uniforms.horizonSize9.y,inside);
 if(segments<=0. || any(uv<vec2f(0.)) || any(uv>vec2f(1.))){return vec2f(1.);}
 let sample9=(uv*segments+vec2f(.5,select(.5,${outerRow}.5,inside)))/vec2f(${halfWidth*2}.,${rows}.);
 let east=textureSampleLevel(horizonAtlas9,horizonAtlas9Sampler,sample9,0.);
 let west=textureSampleLevel(horizonAtlas9,horizonAtlas9Sampler,sample9+vec2f(.5,0.),0.);
 // Integrate the cosine-weighted missing sky on an upward diffuse plane.
 let sky=1.-.125*(dot(east,east)+dot(west,west));
 // Decompose the solar azimuth into the two adjacent ray directions.
 // The diagonal follows the DEM cells, so use the physical grid aspect.
 let direction=sun.xz*grid.zw;
 let diagonal=min(abs(direction.x),abs(direction.y));
 let tilted=sign(direction)*diagonal;
 let cell=1./grid.zw;
 let axes=(direction-tilted)*cell;
 let diag=sign(direction.y)*diagonal*length(cell);
 let southeast=direction.x*direction.y>=0.;
 let weights=vec4f(axes.x,select(0.,diag,southeast),axes.y,select(diag,0.,southeast));
 let peak=dot(max(weights,vec4f(0.)),east)+dot(max(-weights,vec4f(0.)),west);
 let ridge=peak/max(.0001,dot(abs(weights),vec4f(1.)));
 // Widen beyond the solar disk to accommodate DEM angular uncertainty.
 let beam=select(smoothstep(ridge-.017,ridge+.022,sun.y),1.,ridge<.002);
 return vec2f(beam,saturate(sky));
}
`;

const makeWorker=()=>new Worker(new URL('./m9-horizon-worker.js',import.meta.url),{type:'module'});
export function createLandscapeHorizon(scene,workerFactory=makeWorker){
 let worker;
 try{worker=workerFactory();}catch(error){
  console.warn('Terrain horizon worker unavailable',error);
  return null;
 }
 const texture=new RawTexture(new Uint8Array(halfWidth*2*rows*4),halfWidth*2,rows,
  Constants.TEXTUREFORMAT_RGBA,scene,false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE);
 texture.name='M9 terrain horizon';
 texture.wrapU=texture.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
 const canvas=scene.getEngine().getRenderingCanvas();
 let active=[null,null],pending=null,latest=null,disposed=false,updates=0;
 function report(){
  if(canvas)canvas.dataset.m9Horizon=JSON.stringify({ready:active.some(Boolean),updates,
   layers:active.map(layer=>layer&&({segments:layer.segments,bounds:layer.bounds}))});
 }
 function pump(){
  if(disposed||pending||!latest||!worker)return;
  const changes=[];
  for(let i=0;i<2;i++){
   const layer=latest[i],prior=active[i];
   if(layer?.baseHeights!==prior?.baseHeights||layer?.bounds!==prior?.bounds)changes.push([i,layer]);
  }
  if(changes.length){
   pending=latest;
   // Structured clone copies the two DEM snapshots without detaching the
   // CPU terrain used for simulation and rolling mesh publication.
   worker.postMessage(changes);
  }
  latest=null;
 }
 worker.onmessage=({data})=>{
  if(disposed||!pending)return;
  texture.update(data);
  active=pending;pending=null;updates++;
  report();
  pump();
 };
 worker.onerror=event=>{
  console.warn('Retaining last terrain horizon',event.message);
  worker?.terminate();worker=null;pending=latest=null;
 };
 report();
 return {
  update(rings){
   if(disposed||!worker)return;
   latest=[horizonGrid(rings.find(r=>r.name==='far'),false),horizonGrid(rings.find(r=>r.name==='outer'),true)];
   pump();
  },
  bind(buffer){
   buffer.setTexture('horizonAtlas9',texture);
   for(let i=0;i<2;i++){
    const b=active[i]?.bounds,key=horizon9Uniforms[i].name;
    if(b)buffer.updateFloat4(key,b.minX,b.minZ,1/(b.maxX-b.minX),1/(b.maxZ-b.minZ));
    else buffer.updateFloat4(key,0,0,0,0);
   }
   buffer.updateFloat4('horizonSize9',active[0]?.segments??0,active[1]?.segments??0,0,0);
  },
  dispose(){
   if(disposed)return;
   disposed=true;
   worker?.terminate();worker=null;pending=latest=null;active=[null,null];
   texture.dispose();
   if(canvas)delete canvas.dataset.m9Horizon;
  }
 };
}
