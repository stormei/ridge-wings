import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {paintMap} from '../airfield/ground.js';
import {imageryUrl} from '../swiss-scenery.js';

// Render the same north-up aerial imagery on upper roof surfaces during the flyby.
// Geometry uses the simulator's east/south axes. Texture coordinates use north as +V.
export function createRoofLayers(){
 const layers=Array.from({length:2},()=>({map:{value:null},rect:{value:new Vector4()},enabled:{value:0}}));
 function set(index,texture,bounds){
  const layer=layers[index];layer.enabled.value=texture&&bounds?1:0;layer.map.value=texture??null;
  if(bounds)layer.rect.value.set(bounds.minX,bounds.minZ,1/(bounds.maxX-bounds.minX),1/(bounds.maxZ-bounds.minZ));
 }
 function bind(shader,authored=false){
  layers.forEach((layer,i)=>{
   shader.uniforms['moldeRoofMap'+i]=layer.map;shader.uniforms['moldeRoofRect'+i]=layer.rect;shader.uniforms['moldeRoofEnabled'+i]=layer.enabled;
  });
  shader.vertexShader='varying vec2 vMoldeRoofPosition; varying float vMoldeUpper;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vMoldeRoofPosition=(modelMatrix*vec4(position,1.)).xz; vMoldeUpper=normalize(mat3(modelMatrix)*normal).y;');
  shader.fragmentShader='varying vec2 vMoldeRoofPosition; varying float vMoldeUpper;\n'+layers.map((_,i)=>'uniform sampler2D moldeRoofMap'+i+'; uniform vec4 moldeRoofRect'+i+'; uniform float moldeRoofEnabled'+i+';').join('\n')+'\n'+shader.fragmentShader;
  const project=layers.map((_,i)=>`if(moldeRoofEnabled${i}>0.5){
    vec2 uv=(vMoldeRoofPosition-moldeRoofRect${i}.xy)*moldeRoofRect${i}.zw;
    if(all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))){
      vec4 aerial=texture2D(moldeRoofMap${i},vec2(uv.x,1.-uv.y));
      float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,aerial.rgb,smoothstep(.01,.065,edge)*aerial.a);
    }
  }`).join('\n');
  const condition=authored?'vMoldeUpper>.62':'vRoofDetail.z>.5 && vRoofDetail.z<5.';
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if('+condition+'){'+project+'}');
 }
 return {set,bind,layers};
}

// The standalone viewer and showcase have no moving gameplay terrain atlas.
// Fetch only the 4 × 4 tile neighbourhood currently viewed over Molde.
export function createRoofMosaic(site,layers){
 const zoom=16,n=2**zoom,sx=111320*Math.cos(site.lat*Math.PI/180);
 const lon=x=>x/n*360-180,lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
 let current='',busy=false,controller=null,texture=null,retry=0,disposed=false;
 async function load(col,row,key){
  busy=true;controller=new AbortController();const abort=controller;
  const timer=setTimeout(()=>abort.abort(),14000);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');let index=0,loaded=0;
  async function worker(){while(index<16&&!abort.signal.aborted){const i=index++,x=i%4,y=Math.floor(i/4);
   try{
    const res=await fetch(imageryUrl('molde',zoom,col+x,row+y)+'?blankTile=false',{signal:abort.signal});
    if(!res.ok||res.headers.get('blank-tile')==='true')continue;
    const bitmap=await createImageBitmap(await res.blob());ctx.drawImage(bitmap,x*256,y*256,256,256);bitmap.close();loaded++;
   }catch{/* Transparent tiles retain existing roof materials. */}
  }}
  try{
   await Promise.all([worker(),worker(),worker(),worker()]);
   if(disposed)return;
   if(loaded){
    const next=paintMap(canvas,4);
    layers.set(0,next,{minX:(lon(col)-site.lon)*sx,maxX:(lon(col+4)-site.lon)*sx,minZ:(site.lat-lat(row))*111320,maxZ:(site.lat-lat(row+4))*111320});
    texture?.dispose();texture=next;
   }
   current=loaded===16?key:'';retry=performance.now()+(loaded===16?0:30000);
  }finally{clearTimeout(timer);busy=false;}
 }
 return {update(camera){
  if(disposed||busy||!camera||performance.now()<retry)return;
  const longitude=site.lon+camera.x/sx,latitude=site.lat-camera.z/111320;
  if(longitude<7.02||longitude>7.34||latitude<62.70||latitude>62.79)return;
  const x=Math.floor((longitude+180)/360*n),y=Math.floor((1-Math.asinh(Math.tan(latitude*Math.PI/180))/Math.PI)*n/2);
  const col=Math.floor(x/2)*2-1,row=Math.floor(y/2)*2-1,key=col+','+row;
  if(key!==current)void load(col,row,key);
 },dispose(){disposed=true;controller?.abort();layers.set(0,null);texture?.dispose();}};
}

export function projectLandmarkRoofs(model,layers){
 if(!layers)return;
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  for(const material of [].concat(mesh.material)){
   // Preserve glass, vegetation, grass pitches and blue stadium seats.
   const c=material.color;
   if(material.userData.moldeRoofPhoto||!c||material.roughness<.45||c.g>c.r*1.35||c.b>c.r*1.5)continue;
   const previous=material.onBeforeCompile,previousKey=material.customProgramCacheKey();
   material.onBeforeCompile=function(shader,renderer){previous.call(this,shader,renderer);layers.bind(shader,true);};
   material.customProgramCacheKey=()=>previousKey+'-molde-landmark-roof-1';
   material.userData.moldeRoofPhoto=true;material.needsUpdate=true;
  }
 });
}
