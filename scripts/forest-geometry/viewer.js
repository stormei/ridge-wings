// Inspection only. Both builds use identical orthographic scale and neutral lighting.
import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {decodeBotanical} from '../../src/scenery/vegetation/botanical-models.js';

const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas');
async function pack(name){
 const response=await fetch('./'+name+'.bin');
 if(!response.ok)throw Error('Missing '+name+' tree models');
 const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
 return decodeBotanical(new Uint8Array(bytes));
}
async function start(){
 const models=await Promise.all(['old','new'].map(pack));
 const engine=new Engine(canvas,true,{alpha:true},true);
 const scene=new Scene(engine);
 scene.clearColor=new Color4(0,0,0,0);
 const camera=new FreeCamera('comparison',new Vector3(0,.5,-4),scene);
 camera.mode=FreeCamera.ORTHOGRAPHIC_CAMERA;
 // Keep both silhouettes at identical scale. The legacy primary
 // mesh has no photographic UVs. Keep it solid for shape inspection.
 const material=new ShaderMaterial('foliage',scene,{
  vertexSource:`
   attribute vec3 position,normal;
   attribute vec2 uv;
   attribute vec4 color;
   uniform mat4 worldViewProjection,world;
   varying vec3 n;
   varying vec2 st,localUV;
   varying vec4 tint;
   void main(){
    n=mat3(world)*normal;
    tint=color;
    localUV=uv;
    st=(color.w>3.25?color.w>3.52:color.w>3.02)?
      vec2(.82-.32*(.78*(uv.x-.5)+.11-.13*uv.y),.798-.346*(.105+.805*uv.y)):
      vec2(.81+.36*(.83*(uv.x-.5)+.01+.05*uv.y),.395-.39*(.12+.70*uv.y));
    gl_Position=worldViewProjection*vec4(position,1.);
   }`,
  fragmentSource:`
   precision highp float;
   uniform sampler2D photo,mask;
   uniform float textured;
   varying vec3 n;
   varying vec2 st,localUV;
   varying vec4 tint;
   void main(){
    vec3 base=tint.rgb;
    if(tint.w>2.5&&textured>0.){
     float coverage=texture2D(mask,st).r;
     float spine=(1.-smoothstep(.012,.064,abs(localUV.x-.5)))*(1.-smoothstep(.28,.8,localUV.y));
     float cut=.23;
     if(tint.w>3.25){
      float x=localUV.x-.5,wing=abs(x);
      float arc=localUV.y*(1.-localUV.y)*(tint.w>3.52?.18:-.18);
      float leader=(1.-smoothstep(.009,.044,abs(x-arc)/(1.-.55*localUV.y)))*(1.-smoothstep(.70,.98,localUV.y));
      float side=abs(localUV.y-wing*(x>0.?1.24:1.16)-.95*wing*(.5-wing));
      float rib=(1.-smoothstep(.006,.025,side))*(1.-smoothstep(.43,.55,wing));
      spine=max(leader,rib);
      cut=.155;
     }
     if(max(coverage,spine)<cut)discard;
     base=mix(base,texture2D(photo,st).rgb,.72*smoothstep(.12,.55,coverage));
     base=mix(base,vec3(.34,.29,.21),spine*(1.-coverage));
    }
    float light=dot(normalize(n),normalize(vec3(-.6,1.,-.45)));
    gl_FragColor=vec4(base*(.8+.38*light),1.);
   }`
 },{attributes:['position','normal','color','uv'],uniforms:['worldViewProjection','world','textured'],samplers:['photo','mask']});
 for(const [name,file] of [['photo','fir-detail'],['mask','fir-relief']]){
  material.setTexture(name,new Texture('/textures/m79/'+file+'.jpg',scene,false,false,Texture.TRILINEAR_SAMPLINGMODE));
 }
 material.backFaceCulling=false;
 let trees=[],scale=1;
 // The bake emits each leader followed by its attached shoots. Keep
 // the original triangle order and never alter the underlying pack.
 function groups(mesh){
  const {part,uv}=mesh.attributes,indices=mesh.index.array;
  const groups=[];
  let current;
  for(let i=0;i<indices.length;i+=3){
   const v=indices[i],tag=part.getX(v);
   if(tag===2)current=groups[Math.round(uv.getX(v))]??=[];
   if(tag>=2)current.push(indices[i],indices[i+1],indices[i+2]);
  }
  return groups;
 }
 function draw(){
  const aspect=engine.getRenderWidth()/engine.getRenderHeight();
  const half=scale*Math.max(.61,.94/aspect)/Number($('zoom').value);
  camera.orthoLeft=-half*aspect;camera.orthoRight=half*aspect;
  camera.orthoBottom=-half;camera.orthoTop=half;
  material.wireframe=$('wire').checked;
  material.setFloat('textured',$('needles').checked&&!material.wireframe?1:0);
  trees.forEach((tree,i)=>{
   tree.position.x=(i-.5)*half*aspect;
   tree.rotation.y=Number($('angle').value)*Math.PI/180;
  });
  scene.render();
 }
 function rebuild(){
  trees.forEach(t=>t.dispose());
  const kind=Number($('species').value),form=Number($('form').value);
  const pair=models.map(get=>get(kind,1,form)),branches=pair.map(groups);
  const selector=$('branch'),count=Math.min(...branches.map(list=>list.length));
  const selected=Number(selector.value);
  selector.length=1;
  for(let i=0;i<count;i++)selector.add(new Option('Bough '+(i+1),i));
  selector.value=String(selected<count?selected:-1);
  const id=Number(selector.value),width=kind?.48:.4;
  scale=id<0?1:0;
  trees=pair.map((mesh,i)=>{
   const a=mesh.attributes;
   const data=new VertexData();
   data.positions=a.position.array;
   data.normals=a.normal.array;
   data.indices=id<0?mesh.index.array:branches[i][id];
   if(id>=0){
    const points=[...new Set(data.indices)].map(v=>Vector3.FromArray(data.positions,v*3));
    const centre=points.reduce((sum,p)=>sum.addInPlace(p),Vector3.Zero()).scaleInPlace(1/points.length);
    data.positions=data.positions.slice();
    for(const v of new Set(data.indices)){
     const delta=Vector3.FromArray(data.positions,v*3).subtract(centre);
     scale=Math.max(scale,2*Math.hypot(delta.x*width,delta.y,delta.z*width));
     delta.y+=.5;
     delta.toArray(data.positions,v*3);
    }
   }
   data.uvs=a.uv.array.slice();
   const primary=a.part.array.some((tag,v)=>tag===2&&!Number.isInteger(a.uv.getX(v)));
   data.colors=Array.from(a.part.array).flatMap((tag,v)=>{
    if(primary&&tag===2){
     const u=a.uv.getX(v),id=Math.round(u);
     data.uvs[2*v]=.5+2*(u-id);
     tag=3.5+(id%2)*.046875;
    }
    return tag?[.29,.47,.31,tag]:[.38,.25,.14,0];
   });
   const tree=new Mesh('tree'+i,scene);
   data.applyToMesh(tree);
   tree.material=material;
   tree.scaling.set(width,1,width);
   return tree;
  });
  $('status').textContent=trees.map((t,i)=>(i?'Revised  ':'Previous  ')+t.getTotalIndices()/3+' triangles').join('   ·   ')+(id<0?'':' · Same group number. The two fits may place it differently.');
  draw();
  scene.executeWhenReady(draw);
 }
 for(const id of ['species','form','branch'])$(id).onchange=rebuild;
 for(const id of ['wire','needles','angle','zoom'])$(id).oninput=()=>{draw();scene.executeWhenReady(draw);};
 let startX,base;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);startX=e.clientX;base=Number($('angle').value);};
 canvas.onpointermove=e=>{
  if(!canvas.hasPointerCapture(e.pointerId))return;
  $('angle').value=((base+(e.clientX-startX)*.6)%360+360)%360;
  draw();
 };
 window.addEventListener('resize',()=>{engine.resize();draw();});
 rebuild();
}
start().catch(e=>{$('status').textContent=e.message;console.error(e);});
