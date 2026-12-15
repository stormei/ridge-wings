import * as THREE from 'three';

// A 24-mm repeating powder-coat tile. Normal XY, roughness and height use
// non-colour data; the texture is shared and generated only at aircraft load.
export function createArcusAsiPaint(){
 const size=256,noise=new Float32Array(size*size),height=new Float32Array(size*size),data=new Uint8Array(size*size*4);let seed=18521;
 for(let i=0;i<noise.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;noise[i]=seed/4294967296-.5;}
 const index=(x,y)=>((y+size)%size)*size+(x+size)%size;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let fine=0,broad=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)fine+=noise[index(x+i,y+j)];
  for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++)broad+=noise[index(x+i,y+j)];
  height[index(x,y)]=Math.max(0,Math.min(1,.5+fine/9*.95+broad/81*1.4));
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=index(x,y),h=height[i],dx=(height[index(x+1,y)]-height[index(x-1,y)])*.24,dy=(height[index(x,y+1)]-height[index(x,y-1)])*.24,n=Math.hypot(dx,dy,1);
  data[i*4]=Math.round((.5-dx/n*.5)*255);data[i*4+1]=Math.round((.5-dy/n*.5)*255);
  data[i*4+2]=Math.round((.78+(h-.5)*.20)*255);data[i*4+3]=Math.round(h*255);
 }
 const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);t.name='Arcus ASI powder coat · 24mm';t.colorSpace=THREE.NoColorSpace;
 t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
}

export function asiFastenerShader(shader){
 shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  // Fold onto the four authored ASI fastener centres. Other heads in the same
  // batch remain untouched. Different fixed driver angles avoid stamped wear.
  vec2 asiScrewQ=vec2(abs(vAsiLocal.x)-.03608,abs(vAsiLocal.y-.136)-.03608);
  float asiScrewRadius=length(asiScrewQ);
  float asiScrewAA=max(length(fwidth(asiScrewQ)),.000025);
  float asiScrewMask=(1.-smoothstep(.00230,.00255,asiScrewRadius))*(1.-smoothstep(2.83266,2.83292,vAsiLocal.z));
  float asiDriverAngle=.18+step(0.,vAsiLocal.x)*.51+step(.136,vAsiLocal.y)*.37;
  vec2 asiSlotQ=mat2(cos(asiDriverAngle),-sin(asiDriverAngle),sin(asiDriverAngle),cos(asiDriverAngle))*asiScrewQ;
  float asiSlot=(1.-smoothstep(.00017,.00017+asiScrewAA,abs(asiSlotQ.y)))*(1.-smoothstep(.00155,.00155+asiScrewAA,abs(asiSlotQ.x)))*asiScrewMask;
  float asiHeadRim=exp(-pow((asiScrewRadius-.00194)/.00019,2.))*asiScrewMask;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.105,.11),asiSlot*.65);
 `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  float asiMachiningResolved=1.-smoothstep(.00005,.00014,asiScrewAA);
  float asiMachining=sin(asiScrewRadius*28560.)*.022*asiMachiningResolved;
  roughnessFactor=mix(roughnessFactor,.36+asiMachining,asiScrewMask);
  roughnessFactor=mix(roughnessFactor,.57,asiSlot);
  roughnessFactor=mix(roughnessFactor,.30,asiHeadRim*.6);
 `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  vec3 asiScrewDx=dFdx(-vViewPosition),asiScrewDy=dFdy(-vViewPosition);
  vec3 asiScrewR1=cross(asiScrewDy,normal),asiScrewR2=cross(normal,asiScrewDx);
  float asiScrewDet=dot(asiScrewDx,asiScrewR1);
  // Interpreted shallow driver slot and eased rim; not a deep black cutout.
  float asiScrewHeight=-.00012*asiSlot+.000025*asiHeadRim;
  vec3 asiScrewGradient=sign(asiScrewDet)*(asiScrewR1*dFdx(asiScrewHeight)+asiScrewR2*dFdy(asiScrewHeight));
  normal=normalize(max(abs(asiScrewDet),1e-15)*normal-asiScrewGradient);
 `);
}
