import {pavement83} from './bjorli/m83-pavement.js';
import {m79} from './bjorli/field-features.js';
import {applyAsphaltNormal} from './bjorli/m79.js';
import {createRunwayWearTexture} from './bjorli/bjorli-apron-wear.js';
import {calibrateBjorliPavement} from './bjorli/bjorli-pavement.js';
import {paintMap,groundStyle} from './airfield/ground.js';

// Local +Z follows the runway heading: west end 07, east end 25 at ENML.
export const MOLDE_RUNWAY_ENDS=[{number:'07',sign:-1},{number:'25',sign:1}];
export function moldePaint(width,length){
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
 return canvas;
}

export function createMoldeRunwayMaterial(width,length,anisotropy,loader){
 const map=loader.load('/textures/runway/clean_asphalt_diff_1k.jpg');
 map.colorSpace='srgb';
 map.tile=true;
 map.repeat.set(width/2.1,length/2.1);
 map.anisotropy=anisotropy;
 const paint=paintMap(moldePaint(width,length),anisotropy);
 const material=groundStyle({map,color:0xb5b5b5,roughness:.96,metalness:0,
  polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-8});
 material.userData.moldePaint=paint;
 material.addEventListener('dispose',()=>{map.dispose();paint.dispose();});
 return material;
}

// Bjorli retains its existing markings; this material adds metre-scale aggregate.
export function createBjorliRunwayMaterial(width,length,anisotropy=8,loader,prepared){
 const map=loader.load(m79||pavement83?'/textures/m79/asphalt.jpg':'/textures/runway/clean_asphalt_diff_1k.jpg');
 map.colorSpace='srgb';map.tile=true;
 map.repeat.set(width/3,length/3);map.anisotropy=anisotropy;
 const material=groundStyle({map,color:0x999b98,roughness:.94,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 if(m79||pavement83)applyAsphaltNormal(material,loader);
 const wear=createRunwayWearTexture(prepared);
 calibrateBjorliPavement(material,{wear});
 material.addEventListener('dispose',()=>{map.dispose();wear.dispose();});
 return material;
}
