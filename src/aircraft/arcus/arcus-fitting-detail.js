import {Constants} from '@babylonjs/core/Engines/constants.js';
import {FlightStream} from '../flight-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';


// One packed atlas on existing parts: no added meshes, material clones or decals.
const eligible=m=>/^Arcus \| (polished white gelcoat|black rubber|satin stainless|hinge reinforced polymer)/.test(m.name)||/^Systems23 \| satin hardware/.test(m.name);
export function createArcusFittingDetail(texture){
 texture.gammaSpace=false;texture.samplingMode=Constants.TEXTURE_TRILINEAR_SAMPLINGMODE;texture.generateMipmaps=true;texture.anisotropy=4;

 return {
  bindMesh(mesh){
   const ms=Array.isArray(mesh.material)?mesh.material:[mesh.material];if(!ms.some(eligible))return;
   const name=mesh.userData.simulator_node_name??mesh.name;
   const role=/CANOPY_SEAL_[LR]/.test(name)?1:/CANOPY_HARDWARE|SYS23_BALLAST_DRAIN|AIRBRAKE_[LR]_(?:FIXED_PIVOT|LINK_)/.test(name)?(ms.some(m=>/polymer/.test(m.name))?1:2):/CANOPY_FRAME_[LR]/.test(name)?3:/WING_SEAM_[LR]_/.test(name)?4:0;
   const p=mesh.geometry.attributes.position,data=new Float32Array(p.count*4);
   mesh.geometry.computeBoundingBox();const box=mesh.geometry.boundingBox,size=box.max.subtract(box.min);const axes=[0,1,2].sort((a,b)=>size["xyz"[b]]-size["xyz"[a]]);
   // Component-local millimetre scale follows hinges and canopy motion exactly.
   for(let i=0;i<p.count;i++){
    const a=p.getComponent(i,axes[0]),b=p.getComponent(i,axes[1]);
    const edge=Math.min(b-box.min["xyz"[axes[1]]],box.max["xyz"[axes[1]]]-b);
    data.set([a/.04,b/.04,role,Math.max(0,edge)],i*4);
   }
   mesh.geometry.setAttribute('arcusFittingData',new FlightStream(data,4));
  },
  apply(material){
   if(!eligible(material))return;
   const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
   material.onBeforeCompile=shader=>{
    previous.call(material,shader);shader.uniforms.uArcusFittingDetail={value:texture};
    shader.vertexShader='attribute vec4 arcusFittingData;varying vec4 vArcusFittingData;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvArcusFittingData=arcusFittingData;');
    shader.fragmentShader='uniform sampler2D uArcusFittingDetail;varying vec4 vArcusFittingData;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     float fittingRole=floor(vArcusFittingData.z+.5);
     vec2 fittingDx=vec2(0.),fittingDy=vec2(0.);
     float fittingWeight=0.,fittingResolved=0.;
     vec4 fittingSample=vec4(.5,.5,roughnessFactor,.5);
     // Role is constant across each draw: broad skin/tyre/interior surfaces
     // skip the texture and derivative work entirely.
     if(fittingRole>.5){
      vec2 fittingUv=vArcusFittingData.xy;
      fittingDx=dFdx(fittingUv);fittingDy=dFdy(fittingUv);
      fittingWeight=(1.-smoothstep(12.,25.,length(vViewPosition)))
       *(1.-smoothstep(.04,.08,max(length(fittingDx),length(fittingDy))));
      vec2 fittingTile=vec2(mod(fittingRole-1.,2.),floor((fittingRole-1.)*.5));
      vec2 fittingAtlasUv=(fittingTile*128.+8.+fract(fittingUv)*112.)/256.;
      if(fittingWeight>.001)fittingSample=textureGrad(uArcusFittingDetail,fittingAtlasUv,fittingDx*(112./256.),fittingDy*(112./256.));
      diffuseColor.rgb*=mix(1.,mix(.96,1.02,fittingSample.a),fittingWeight);
      roughnessFactor=mix(roughnessFactor,fittingSample.b,fittingWeight*.85);
      fittingResolved=(1.-smoothstep(2.,8.,length(vViewPosition)))*(1.-smoothstep(.02,.06,max(length(fittingDx),length(fittingDy))));
      float fittingContact=1.-smoothstep(.0004,.0025,vArcusFittingData.w);
      roughnessFactor=clamp(roughnessFactor+fittingWeight*fittingContact*(fittingRole>1.5&&fittingRole<2.5?-.06:.025),.13,1.);
      diffuseColor.rgb*=1.-fittingWeight*fittingContact*.035;
     }`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     if(fittingRole>.5){
     vec3 fittingPdx=-dFdx(vViewPosition),fittingPdy=-dFdy(vViewPosition);
     vec3 fittingR1=cross(fittingPdy,normal),fittingR2=cross(normal,fittingPdx);
     vec3 fittingT=fittingR1*fittingDx.x+fittingR2*fittingDy.x;
     vec3 fittingB=fittingR1*fittingDx.y+fittingR2*fittingDy.y;
     float fittingScale=inversesqrt(max(max(dot(fittingT,fittingT),dot(fittingB,fittingB)),1e-15));
     normal=normalize(normal+fittingWeight*fittingResolved*fittingScale*(fittingT*(fittingSample.r*2.-1.)+fittingB*(fittingSample.g*2.-1.)));
     }`);
   };
   material.customProgramCacheKey=()=>`${key}-arcus-fitting-assets-v1`;material.needsUpdate=true;
  }
 };
}
