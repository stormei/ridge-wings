import {openings} from './house-detail.js';
import {groundGeometry,GroundMap,GroundPart,groundStyle,floats} from '../airfield/ground.js';
import {BJORLI_BUILDINGS} from './building-sites.js';

// These small linear masks modulate the existing instanced colour and PBR light.
// The shared mip chain averages away seams and battens at altitude.
function map(name,w,h,paint){
 const bytes=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=4*(y*w+x),pixel=paint(x,y);
  if(typeof pixel==='number')bytes[k]=bytes[k+1]=bytes[k+2]=Math.round(255*pixel);
  else bytes.set(pixel,k);
  bytes[k+3]=255;
 }
 const texture=new GroundMap(bytes,w,h,{anisotropy:4});
 texture.name='Bjorli '+name;
 return texture;
}

export function finishSettlement(buildingMaterial,roofMaterial,roofGeometry){
 buildingMaterial.map=map('painted boarding',512,128,(x,y)=>{
  const board=.92+.05*Math.sin((x>>3)*42+y*.012);
  const edge=x%8===0?.54:x%8===1?1.04:1;
  const occlusion=Math.min(1,.52+y*.033,.48+(127-y)*.05);
  return Math.min(1,board*edge*occlusion);
 });
 const p=roofGeometry.attributes.position,uv=[];
 for(let i=0;i<p.count;i++)uv.push(p.getZ(i)+.5,p.getY(i));
 roofGeometry.attributes.uv=floats(uv,2);
 roofMaterial.map=map('seamed roofing',256,128,(x,y)=>{
  const rib=x%8===0?.56:x%8===1?1:.86+.065*Math.sin((x>>3)*3.2);
  return y>123?.97:y>120?.52:y<4?.45:rib;
 });
}

// Expensive facade detail is confined to the village around the airfield.
// Each opening is one outward-facing quad with its own trim in the atlas.
// Keep the two GLB replacements free of duplicate windows and foundations.
export function villageFacades(structures,grounds){
 const positions=[],indices=[],uv=[];
 for(let i=0;i<structures.length;i++){
  const [x,z,w,d,angle]=structures[i];
  if(Math.hypot(x,z)>1550||BJORLI_BUILDINGS.some(b=>Math.hypot(b.mapX-x,b.mapZ-z)<1))continue;
  const {base,eave,finish}=grounds[i];
  function panel(side,u,y,width,height,tile){
   const a=angle+side*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
   const offset=(side%2?w:d)*.5+.035,start=positions.length/3;
   for(const [du,dv] of [[0,0],[1,0],[1,1],[0,1]]){
    const along=u+(du-.5)*width;
    positions.push(x+along*c-offset*s,base+y+height*dv,z+along*s+offset*c);
    uv.push((tile+.02+.96*du)/5,.02+.96*dv);
   }
   indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  for(let side=0;side<4;side++){
   const span=side%2?d:w;
   panel(side,0,-.9,span,1.1,2);
   for(const sign of [-1,1])panel(side,sign*(span-.16)*.5,.2,.16,eave-.2,3);
  }
  openings(structures[i],eave,finish,panel);
 }
 if(!indices.length)return null;
 const geometry=groundGeometry(positions,{uv,indices});
 const texture=map('joinery',320,64,(x,y)=>{
  const u=x%64;
  if(x>=256){
   if(u<3||u>60||y>60)return [32,26,22];
   if(u===31||u===32||y<4||y>56||Math.abs(Math.abs(u-31.5)*1.85-y+3)<2)
    return [122,99,73];
   return u%4?[60,18,10]:[34,10,6];
  }
  if(x>=192)return [183,168,137];
  if(x>=128){
   const value=37+Math.sin(x*37+y*71)*6+Math.sin(x*.54+y*.7)*4;
   return [value+6,value+3,value];
  }
  if(u<5||u>58||y<5||y>58)return [196,181,153];
  if(x>=64&&y<37)return u%8===0?[15,10,6]:[38,24,15];
  if(Math.abs(u-31.5)<1.5||y===40||y===41)return [148,138,116];
  if(u<8||y>54||u===33||y===39)return [9,10,10];
  const sky=y>26+4*Math.sin(u*.28)+2*Math.cos(u*.57)?1:.43;
  return [8+y*.29*sky,12+y*.51*sky,13+y*.8*sky];
 });
 const mesh=new GroundPart(geometry,groundStyle({map:texture,roughness:.72}));
 mesh.name='BJORLI_JOINERY';
 mesh.material.userData.bjorliJoinery=true;
 mesh.receiveShadow=true;
 return mesh;
}
