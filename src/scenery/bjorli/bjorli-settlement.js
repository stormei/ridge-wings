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
  const {base,eave}=grounds[i];
  const floors=Math.max(1,Math.min(3,Math.round(eave/2.85))),level=eave/floors;
  if(level<1.7)continue;
  for(let side=0;side<4;side++){
   const a=angle+side*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
   const span=side%2?d:w,depth=side%2?w:d;
   const panel=(u,y,width,height,tile)=>{
    const start=positions.length/3;
    for(const [du,dv] of [[0,0],[1,0],[1,1],[0,1]]){
     const along=u+(du-.5)*width,offset=depth*.5+.035;
     positions.push(x+along*c-offset*s,base+y+height*dv,z+along*s+offset*c);
     uv.push((tile+.02+.96*du)/4,.02+.96*dv);
    }
    indices.push(start,start+1,start+2,start,start+2,start+3);
   };
   panel(0,-.9,span,1.1,2);
   for(const sign of [-1,1])panel(sign*(span-.16)*.5,.2,.16,eave-.2,3);
   const bays=Math.max(1,Math.min(8,Math.floor(span/2.8))),spacing=span/bays;
   for(let floor=0;floor<floors;floor++)for(let bay=0;bay<bays;bay++){
    const door=side===(w>=d?0:1)&&floor===0&&bay===Math.floor(bays/2);
    const bottom=door?.2:level*(floor+.28);
    panel(spacing*(bay+.5-bays*.5),bottom,Math.min(spacing*.54,door?1.18:1.55),
      door?Math.min(2.18,level-.28):Math.min(1.52,level*.54),door?1:0);
   }
  }
 }
 if(!indices.length)return null;
 const geometry=groundGeometry(positions,{uv,indices});
 const texture=map('joinery',256,64,(x,y)=>{
  const u=x%64;
  if(x>=192)return [183,168,137];
  if(x>=128)return [42,39,34];
  if(u<6||u>57||y<6||y>57)return [196,181,153];
  if(x>=64&&y<37)return [31,24,17];
  if(Math.abs(u-31.5)<1.5||y===40||y===41)return [148,138,116];
  return [8+y*.21,14+y*.32,17+y*.46];
 });
 const mesh=new GroundPart(geometry,groundStyle({map:texture,roughness:.72}));
 mesh.name='BJORLI_JOINERY';
 mesh.receiveShadow=true;
 return mesh;
}
