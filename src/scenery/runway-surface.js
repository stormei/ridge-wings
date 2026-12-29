import {m79} from './bjorli/field-features.js';
import {applyAsphaltNormal} from './bjorli/m79.js';
import {createRunwayWearTexture} from './bjorli/bjorli-apron-wear.js';
import {calibrateBjorliPavement} from './bjorli/bjorli-pavement.js';
import * as THREE from 'three';

// Local +Z follows the runway heading: west end 07, east end 25 at ENML.
export const MOLDE_RUNWAY_ENDS=[{number:'07',sign:-1},{number:'25',sign:1}];
export function createMoldeRunwayMaterial(width,length,anisotropy=8){
 const asphalt=new THREE.TextureLoader().load('/textures/runway/clean_asphalt_diff_1k.jpg');
 asphalt.colorSpace=THREE.SRGBColorSpace;asphalt.wrapS=asphalt.wrapT=THREE.RepeatWrapping;
 asphalt.repeat.set(width/2.1,length/2.1);asphalt.anisotropy=anisotropy;
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=4096;
 const ctx=canvas.getContext('2d');ctx.scale(canvas.width/width,canvas.height/length);
 ctx.fillStyle='#e0dfd8';
 const rect=(x,z,w,l)=>ctx.fillRect(width/2+x-w/2,length/2+z-l/2,w,l);
 // Paint is sampled in the asphalt shader, not a second near-coplanar surface.
 for(const x of [-width/2+.8,width/2-.8])rect(x,0,.45,length-12);
 for(let z=-length/2+145;z<length/2-120;z+=60)rect(0,z,.9,30);
 for(const {number,sign} of MOLDE_RUNWAY_ENDS){
  for(const side of [-1,1])for(let i=0;i<6;i++)rect(side*(3+i*3),sign*(length/2-22),1.8,30);
  for(const side of [-1,1])rect(side*10,sign*(length/2-300),6,45);
  ctx.save();ctx.translate(width/2,length/2+sign*(length/2-75));
  if(sign<0)ctx.rotate(Math.PI);
  // Tall runway numerals; independent of the platform's proportional fonts.
  ctx.scale(1,2.2);ctx.font='bold 12px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(number,0,0);ctx.restore();
 }
 const paint=new THREE.CanvasTexture(canvas);paint.colorSpace=THREE.SRGBColorSpace;paint.anisotropy=anisotropy;
 const material=new THREE.MeshStandardMaterial({map:asphalt,color:0xb5b5b5,roughness:.96,metalness:0,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-8});
 material.onBeforeCompile=shader=>{
  shader.uniforms.runwayPaint={value:paint};
  shader.vertexShader='varying vec2 vRunwayUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRunwayUV=uv;');
  shader.fragmentShader='uniform sampler2D runwayPaint;varying vec2 vRunwayUV;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float along=min(vRunwayUV.y,1.-vRunwayUV.y);
   float rubber=exp(-pow((abs(vRunwayUV.x-.5)-.07)/.055,2.))*smoothstep(.025,.07,along)*(1.-smoothstep(.16,.28,along));
   diffuseColor.rgb*=1.-rubber*.23;
   vec4 paint=texture2D(runwayPaint,vRunwayUV);
   diffuseColor.rgb=mix(diffuseColor.rgb,paint.rgb,paint.a);`);
 };
 material.customProgramCacheKey=()=> 'molde-runway-asphalt-paint-v1';
 material.addEventListener('dispose',()=>{asphalt.dispose();paint.dispose();});
 return material;
}

// Bjorli retains its existing markings; this material adds metre-scale aggregate.
export function createBjorliRunwayMaterial(width,length,anisotropy=8,loader=new THREE.TextureLoader(),prepared){
 const map=loader.load(m79?'/textures/m79/asphalt.jpg':'/textures/runway/clean_asphalt_diff_1k.jpg');
 map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;
 map.repeat.set(width/3,length/3);map.anisotropy=anisotropy;
 const material=new THREE.MeshStandardMaterial({map,color:0x999b98,roughness:.94,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 if(m79)applyAsphaltNormal(material,loader);
 const wear=createRunwayWearTexture(prepared);
 calibrateBjorliPavement(material,{wear});
 material.addEventListener('dispose',()=>{map.dispose();wear.dispose();});
 return material;
}
