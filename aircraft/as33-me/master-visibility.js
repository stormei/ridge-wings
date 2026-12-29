import {isFlightPBR} from '../../src/rendering/babylon/flight-surface.js';
import {Matrix,Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Lerp,SmoothStep} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {PixelField} from '../../src/rendering/babylon/pixel-field.js';

class VisibilityMap extends PixelField {
 create(scene){
  const {data,width,height}=this.image;
  const map=new RawTexture(data,width,height,this.format,scene,true,false,
   Constants.TEXTURE_TRILINEAR_SAMPLINGMODE,this.type);
  map.name='AS 33 Me · contact / daylight';
  map.gammaSpace=false;
  map.wrapU=map.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
  map.anisotropicFilteringLevel=4;
  return map;
 }
}

function packed(array){
 return {array,normalized:true,itemSize:4,count:array.length/4,version:0};
}
const smoothstep=(x,a,b)=>SmoothStep(0,1,(x-a)/(b-a));

// The sidecar is tied to the flight GLB vertex order. It never replaces an authored UV
// set, the carbon normal map, or an independently animated display texture.
export function decodeVisibility(bytes){
 const size=new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true);
 const header=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+size)));
 const [w,h]=header.size,end=4+size+w*h*8;
 const moments=header.direction==='xz8snorm';
 const hasBent=header.bent==='xyz-contact8';
 const stride=4+(moments?2:0)+(hasBent?4:0);
 if(header.version!==2||header.format!=='rgba16f+rg16unorm'||bytes.length!==end+header.samples*stride)throw Error('Invalid Me visibility map');
 // JSON can end on an odd address. Also handle Buffers with a byte offset.
 const words=new Uint16Array(new Uint8Array(bytes.subarray(4+size)).buffer);
 const map=new VisibilityMap(words.subarray(0,w*h*4),w,h,Constants.TEXTUREFORMAT_RGBA,Constants.TEXTURETYPE_HALF_FLOAT);
 const directions=moments?new Int8Array(bytes.buffer,bytes.byteOffset+end+header.samples*4,header.samples*2):null;
 // Node Buffers subclass Uint8Array, but Three checks the exact constructor
 // when decoding normalized attributes. Keep the original byte offset.
 const bent=hasBent?new Uint8Array(bytes.buffer,bytes.byteOffset+end+header.samples*(stride-4),header.samples*4):null;
 return {map,header,directions,bent,vertices:words.subarray(w*h*4,w*h*4+header.samples*2)};
}
export async function loadVisibility({cabinReturn=true}={}){
 try{
  const response=await fetch(new URL('./master-visibility.bin',import.meta.url));
  if(!response.ok)throw Error('Cockpit lightmap '+response.status);
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  return {...decodeVisibility(new Uint8Array(await new Response(stream).arrayBuffer())),cabinReturn};
 }catch(error){
  console.warn('AS 33 Me lighting fallback to authored AO',error);
  return null;
 }
}

// The two-bounce bake sees almost no sky between the nested shells under
// the binnacle and side rails. Approximate the broader return from the lit
// seat and sill opening. The falloff is in aircraft metres, in the same
// rest pose as the bake. Double-sided mouldings can face either way.
function cavityReturn(p,n){
 const pedals=smoothstep(p.z,-.96,-.8)*(1-smoothstep(p.y,.39,.61));
 const rails=smoothstep(Math.abs(p.x),.19,.25)*(1-smoothstep(p.y,.47,.615))*smoothstep(p.z,-1.91,-1.65);
 // Treat the near lining and the floor as separate reflectors.
 // The sill strip extends higher than the much darker footwell.
 const sill=smoothstep(Math.abs(p.x),.195,.241)*smoothstep(p.y,.42,.56)*
  (1-smoothstep(p.y,.56,.62))*smoothstep(p.z,-1.74,-1.57);
 const weight=Math.max(pedals,rails,sill);
 if(!weight)return 0;
 const x=-p.x,y=.49-p.y,z=-1.15-p.z;
 const distance2=x*x+y*y+z*z;
 const facing=Math.abs(n.x*x+n.y*y+n.z*z)/Math.sqrt(distance2);
 const rimHeight=.614-p.y;
 const inset=Math.abs(p.x)-.216;
 const aim=Math.abs(n.y*rimHeight-n.x*Math.sign(p.x)*inset)/Math.hypot(rimHeight,inset,.018);
 const fromRim=(.061+.098*aim)/(1+16*(rimHeight*rimHeight+inset*inset));
 const fromFloor=(.07+.09*facing)/(1+2*distance2);
 return weight*Lerp(fromFloor,fromRim,sill);
}

function patch(m,tag,apply){
 const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
 m.onBeforeCompile=function(shader,renderer){compile.call(this,shader,renderer);apply(shader);};
 m.customProgramCacheKey=()=>key+'-me-v1-'+tag;
 m.needsUpdate=true;
}

// Occlusion depends on access to the canopy. Keep direct sunlight and sharp
// metal highlights separate from the broad sky and bounce contribution.
const balance=`
 float nearLight=clamp(meLight.r,0.,1.);
 float skyAccess=smoothstep(.005,.86,meLight.g);
 float bounce=min(.35,meLight.b*1.72);
 float contact=mix(.29,1.,pow(nearLight,1.45));
 vec3 diffuseSky=mix(vec3(.16,.157,.155),vec3(1.02),skyAccess);
 vec3 returned=vec3(bounce)+vec3(.67,0.,-.67)*clamp(meLight.a,-bounce,bounce);
 reflectedLight.indirectDiffuse*=contact*(diffuseSky+returned);
 reflectedLight.indirectSpecular*=contact*mix(.27,1.,skyAccess);
 reflectedLight.directDiffuse*=mix(.76,1.,contact);
 reflectedLight.directSpecular*=mix(.70,1.,nearLight);
`;

// The pointer enamel floats 3.6–4 mm above the dial. The moving hand already
// casts direct shadows. Integrate its soft occlusion of the broad sky in the
// dial plane as well, including when the coaming shades the whole instrument.
function bindPointer(model,mesh,part){
 const name=part==='speed'?'R2 Airspeed hand':'R2 Variometer hand';
 let pointer;
 model.traverse(o=>{if(o.userData.name===name)pointer=o;});
 const pos=pointer.geometry.attributes.position,tip=new Vector2();
 const aspect=Math.hypot(1,.157);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i)*aspect;
  if(x*x+y*y>tip.lengthSquared())tip.set(x,y);
 }
 const origin=new Vector2(pointer.position.x-mesh.position.x,pointer.position.y-mesh.position.y);
 mesh.material.userData.mePointer={origin,tip,rotation:pointer.quaternion};
 return shader=>{
  shader.uniforms.uMePointer={value:pointer.quaternion};
  shader.uniforms.uMeRest={value:tip};
  shader.uniforms.uMeOrigin={value:origin};
  shader.vertexShader='uniform vec2 uMeOrigin; varying vec2 vMeDial;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vMeDial=(position.xy-uMeOrigin)*vec2(1.,1.01225);');
  shader.fragmentShader=`
   uniform vec4 uMePointer;
   uniform vec2 uMeRest;
   varying vec2 vMeDial;
  `+shader.fragmentShader.replace('#include <aomap_fragment>',`
   #include <aomap_fragment>
   float sa=dot(uMePointer.xyz,normalize(vec3(0.,-.157,1.)));
   float c=1.-2.*sa*sa,s=2.*sa*uMePointer.w;
   vec2 tip=mat2(c,s,-s,c)*uMeRest;
   float t=clamp(dot(vMeDial,tip)/dot(tip,tip),-.10,1.);
   vec2 off=vMeDial-tip*t;
   float shade=exp(-dot(off,off)/.0000069)*mix(.62,.31,t);
   reflectedLight.indirectDiffuse*=1.-shade;
   reflectedLight.indirectSpecular*=1.-shade;
   totalEmissiveRadiance*=1.-shade;
  `);
 };
}

export function applyVisibility(model,bake){
 const {map,header,vertices,directions,bent,cabinReturn=true}=bake;
 const [w,h]=header.size,done=new Set();
 model.updateWorldMatrix(true,true);
 const toModel=Matrix.Identity(),normalMatrix=Matrix.Identity(),local=Matrix.Identity();
 const p=new Vector3(),n=new Vector3();
 let planes=0,surfaces=0;
 model.traverse(mesh=>{
  const name=mesh.userData.name;
  if(!mesh.isMesh||!name?.startsWith('R2 '))return;
  const part=name.slice(3),tile=header.planes[part],index=header.vertices[part];
  const mat=mesh.material;
  if(tile){
   const [x,y,,,scale,u,v]=tile;
   const placement=new Vector4(1000*scale/w,1000*scale/h,(x-u*scale)/w,(y-v*scale)/h);
   // One shader across all tiles. The placement lives on the material,
   // never on a global transform or a shared cockpit display.
   const surface=mesh.material=mat.clone();
   surface.onBeforeCompile=mat.onBeforeCompile;
   surface.customProgramCacheKey=mat.customProgramCacheKey;
   const display=surface.unlit||surface.isMeshBasicMaterial;
   // The Babylon material shares the live backlight state after cloning.
   if(mat.userData.meDisplay)surface.userData.meDisplay=mat.userData.meDisplay;
   surface.userData.meVisibility={map,placement};
   patch(surface,display?'lcd':'panel',shader=>{
    shader.uniforms.uMeTile={value:placement};shader.uniforms.uMeAtlas={value:map};
    shader.vertexShader='uniform vec4 uMeTile; varying vec2 vMeTile;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vMeTile=position.xy*uMeTile.xy+uMeTile.zw;
    `);
    shader.fragmentShader='uniform sampler2D uMeAtlas; varying vec2 vMeTile;\n'+shader.fragmentShader;
    const hook=display?'#include <map_fragment>':'#include <aomap_fragment>';
    shader.fragmentShader=shader.fragmentShader.replace(hook,hook+`
     vec4 meLight=texture2D(uMeAtlas,vMeTile);
    `+(display?`
     // A recessed LCD emits light. Only the light guide vignette and the
     // contact with the gasket attenuate it, even on the shaded side.
     diffuseColor.rgb*=mix(.57,1.,smoothstep(.02,.92,meLight.r));
    `:balance));
   });
   if(part==='speed'||part==='mechanical'){
    patch(surface,'pointer',bindPointer(model,mesh,part));
    patch(surface,'meniscus',shader=>{
     // Radial displacement at the dial edge stays below a tenth of a mm.
     shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 axis=vMapUv-.5;
      float rr=dot(axis,axis)*4.;
      diffuseColor*=texture2D(map,vMapUv+axis*(.0028*rr));
     `).replace('#include <aomap_fragment>',`
      float barrel=smoothstep(.59,.99,rr);
      reflectedLight.indirectDiffuse*=1.-.41*barrel;
      reflectedLight.directDiffuse*=1.-.18*barrel;
      totalEmissiveRadiance*=1.-.45*barrel;
      #include <aomap_fragment>
     `);
    });
   }
   planes++;return;
  }
  if(!index||!isFlightPBR(mat))return;
  const [start,count]=index;
  if(count!==mesh.geometry.attributes.position.count||2*(start+count)>vertices.length)return;
  // Keep the baked channel values exact. Add the diffuse transfer factor
  // once at load time so it follows the controls without a per-draw matrix.
  const {position,normal}=mesh.geometry.attributes;
  // Stay in aircraft space, including at distant airfields.
  Matrix.IdentityToRef(toModel);
  for(let part=mesh;part!==model;part=part.parent){
   Matrix.FromArrayToRef(part.matrix.elements,0,local);
   toModel.multiplyToRef(local,toModel);
  }
  toModel.toNormalMatrix(normalMatrix);
  const samples=new Uint16Array(4*count);
  for(let i=0;i<count;i++){
   samples[i*4]=vertices[2*(start+i)];
   samples[i*4+1]=vertices[2*(start+i)+1];
   // Decode the signed moments before interpolation in the vertex shader.
   const j=2*(start+i);
   samples[i*4+3]=(128+(directions?.[j]??0))+256*(128+(directions?.[j+1]??0));
   if(cabinReturn&&normal){
    Vector3.TransformCoordinatesFromFloatsToRef(position.getX(i),position.getY(i),position.getZ(i),toModel,p);
    Vector3.TransformNormalFromFloatsToRef(normal.getX(i),normal.getY(i),normal.getZ(i),normalMatrix,n);
    n.normalize();
    samples[i*4+2]=Math.round(65535*cavityReturn(p,n));
   }
  }
  mesh.geometry.setAttribute('meDaylight',packed(samples));
  // The zero vector with full contact visibility reproduces the old bake.
  const aperture=bent?.subarray(start*4,(start+count)*4)??new Uint8Array(count*4).fill(128);
  if(!bent)for(let i=3;i<aperture.length;i+=4)aperture[i]=255;
  mesh.geometry.setAttribute('meBent',packed(aperture));
  surfaces++;
  if(done.has(mat))return;
  done.add(mat);
  patch(mat,'access',shader=>{
   shader.vertexShader='attribute vec4 meDaylight; varying vec2 vMeDaylight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vMeDaylight=meDaylight.xy;');
   shader.fragmentShader='varying vec2 vMeDaylight;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    // Close contact is already included in the vertex colours for hardware.
    vec4 meLight=vec4(1.,vMeDaylight,0.);
   `+balance);
  });
 });
 return {planes,surfaces};
}
