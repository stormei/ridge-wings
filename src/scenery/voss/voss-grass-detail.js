import * as THREE from 'three';
// Scanned grass relief over the existing photo. Limited to runway-side turf;
// the photo still supplies all large-scale colour, roads and field boundaries.
export function createVossGrassDetail(airport){
 const loader=new THREE.TextureLoader(),uniforms={vossFieldEnabled:{value:1},vossFieldReady:{value:0},vossFieldRunway:{value:new THREE.Vector4(Math.sin(airport.headingDeg*Math.PI/180),-Math.cos(airport.headingDeg*Math.PI/180),airport.runwayM/2,airport.widthM/2)}};
 let loaded=0;
 for(const [key,file,color] of [['vossFieldColor','grass-color',true],['vossFieldNormal','grass-normal',false],['vossFieldArm','grass-arm',false]]){
  const texture=loader.load(`/scenery/voss-ground-sample/${file}.jpg`,()=>{uniforms.vossFieldReady.value=++loaded===3?1:0;},undefined,error=>console.warn('Voss grass detail unavailable',error));
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;texture.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;uniforms[key]={value:texture};
 }
 return {uniforms};
}
export function addVossGrassDetail(shader,detail){
 Object.assign(shader.uniforms,detail.uniforms);
 shader.fragmentShader=`uniform float vossFieldEnabled,vossFieldReady;uniform vec4 vossFieldRunway;uniform sampler2D vossFieldColor,vossFieldNormal,vossFieldArm;\n${shader.fragmentShader}`;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float vossFieldBlend=0.;vec3 vossFieldN=vec3(0.,0.,1.);vec3 vossFieldPbr=vec3(1.,.95,0.);
 if(vossFieldEnabled>.5&&vossFieldReady>.5){
  float fieldAlong=abs(dot(vTerrainWorldPosition.xz,vossFieldRunway.xy));
  float fieldAcross=abs(dot(vTerrainWorldPosition.xz,vec2(-vossFieldRunway.y,vossFieldRunway.x)));
  float fieldArea=(1.-smoothstep(vossFieldRunway.z+20.,vossFieldRunway.z+150.,fieldAlong))*smoothstep(vossFieldRunway.w+10.,vossFieldRunway.w+23.,fieldAcross)*(1.-smoothstep(180.,240.,fieldAcross));
  float fieldDistance=length(vViewPosition),fieldFootprint=max(length(dFdx(vTerrainWorldPosition)),length(dFdy(vTerrainWorldPosition)));
  float fieldGreen=smoothstep(.001,.025,diffuseColor.g-(diffuseColor.r+diffuseColor.b)*.5);
  float fieldLand=smoothstep(.015,.055,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
  float fieldFlat=smoothstep(.82,.97,abs(normalize(vGroundNormal).y));
  vossFieldBlend=fieldArea*fieldGreen*fieldLand*fieldFlat*(1.-smoothstep(100.,550.,fieldDistance))*(1.-smoothstep(.4,1.8,fieldFootprint));
  if(vossFieldBlend>.001){
   vec2 fieldUv=vTerrainWorldPosition.xz/2.;
   vec3 fieldScan=texture2D(vossFieldColor,fieldUv).rgb;float fieldGrain=clamp(dot(fieldScan,vec3(.2126,.7152,.0722))/.12,.5,1.6);
   diffuseColor.rgb*=mix(1.,fieldGrain,vossFieldBlend*.75);
   vossFieldN=texture2D(vossFieldNormal,fieldUv).rgb*2.-1.;vossFieldPbr=texture2D(vossFieldArm,fieldUv).rgb;
  }
 }
 `);
 shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 vec3 fieldT=normalize((viewMatrix*vec4(1.,0.,0.,0.)).xyz),fieldB=normalize((viewMatrix*vec4(0.,0.,1.,0.)).xyz);
 normal=normalize(normal+(fieldT*vossFieldN.x+fieldB*vossFieldN.y)*vossFieldBlend*.38*(1.-smoothstep(50.,160.,length(vViewPosition))));`);
 shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,vossFieldPbr.g,vossFieldBlend*.7);`);
}
