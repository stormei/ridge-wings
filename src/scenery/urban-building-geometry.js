import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {area as signedArea,triangles,paint,BuildingBatch} from './buildings.js';
import {urbanAppearance,buildingHash} from './urban-appearance.js';

import frontageIds from './waterfront-buildings.json' with {type:'json'};
const waterfront=new Set(frontageIds);

// Preserve every mapped corner. Split triangulated roofs at the ridge instead
// of draping one bounding-box roof over courtyards and adjacent buildings.
export function buildUrbanGeometry(b,site,height,roof,slate,style=null,batch){
 const sx=111320*Math.cos(site.lat*Math.PI/180);
 const p=b.p.map(([lon,lat])=>new Vector2((lon-site.lon)*sx,(site.lat-lat)*111320));
 const origin=p[0],appearance=urbanAppearance(b);let axis=new Vector2(1,0),longest=0,front=0;
 for(let i=0;i<p.length;i++){const d=p[(i+1)%p.length].subtract(p[i]);if(d.length()>longest){front=i;longest=d.length();axis=d.normalize();}}
 if(b.roofAxis)axis.set(...b.roofAxis).normalize();
 const cross=new Vector2(-axis.y,axis.x),local=p.map(v=>{const q=v.subtract(origin);return new Vector2(Vector2.Dot(q,axis),Vector2.Dot(q,cross));});
 const bounds={min:local[0].clone(),max:local[0].clone()};
 for(const v of local){bounds.min.minimizeInPlace(v);bounds.max.maximizeInPlace(v);}
 const span=bounds.max.y-bounds.min.y,middle=(bounds.min.y+bounds.max.y)/2;
 const area=Math.abs(signedArea(local)),coverage=area/Math.max(1,(bounds.max.x-bounds.min.x)*span);
 const pitched=['gabled','hipped','skillion','pyramidal'].includes(b.roof)&&span>2&&span<35&&coverage>(style?.wallType<=4 ? .47 : .62);
 const rise=pitched?Math.min(b.roofHeight??Math.min(style?.wallType===3?5:appearance.utility?2:3.3,span*(style?.pitch??.27)),b.h*.7):0;
 // OSM height is total height when supplied. Estimated h remains eaves height.
 const eaves=Math.max(2,b.h-(b.estimated?0:rise)),base=height-.3;
 const slope=rise/Math.max(span/2,1),planes=!rise?[[0,0,0]]:b.roof==='skillion'?[[0,rise/span,-bounds.min.y*rise/span]]:[[0,slope,-bounds.min.y*slope],[0,-slope,bounds.max.y*slope]];
 if(rise&&['hipped','pyramidal'].includes(b.roof))planes.push([slope,0,-bounds.min.x*slope],[-slope,0,bounds.max.x*slope]);
 const value=(plane,q)=>plane[0]*q.x+plane[1]*q.y+plane[2];
 const roofY=q=>base+eaves+Math.max(0,Math.min(...planes.map(plane=>value(plane,q))));
 const streams=batch??new BuildingBatch();
 const {xyz,rgb,detail,facade,uv}=streams,seed=(buildingHash(b.id)%1009)/1009;
 // Tag ENLB wall bays without changing the UV layout shared with urban buildings.
 const localYard=style&&typeof b.id==='string'&&b.id.startsWith('ENLB-')&&
  Math.max(Math.abs(origin.x),Math.abs(origin.y))<=5000;
 const roofType=slate?1:rise?(roof.r>roof.g*1.25?2:3):4;
 let wallWidth=0;
 function vertex(q,y,color,top,u=0,accessory=false){
  if(style){
   const world=origin.add(axis.scale(q.x)).addInPlace(cross.scale(q.y));
   const bottom=!top&&y===base;
   xyz.push(world.x,bottom?height-2.5:y,world.y);
   color.toArray(rgb,rgb.length);
   // Positive codes are roof finishes, negative ones select wall layouts.
   detail.push(q.x,q.y,accessory?0:top?(rise?style.finish:0):-style.wallType);
   facade.push(u,bottom?-2.5:y-height,wallWidth,eaves-.3);
   uv.push(top?10:roofY(q)-(bottom?height-2.5:y),localYard?seed+2:seed);
   return;
  }
  const world=origin.add(axis.scale(q.x)).addInPlace(cross.scale(q.y));xyz.push(world.x,y,world.y);color.toArray(rgb,rgb.length);detail.push(q.x,q.y,top&&!accessory?roofType+(b.roofColour?5:0):0);facade.push(u/appearance.spacing,(y-base)/(eaves/appearance.floors),top?0:shopfront?4:appearance.utility?2:appearance.industry?3:1,appearance.floors);uv.push(top?10:Math.max(0,roofY(q)-y),seed);}
 function roofTriangle(a,c,d){const points=[a,c,d];if(signedArea(points)>0)points.reverse();for(const q of points)vertex(q,roofY(q),roof,true);}
 const clip=(poly,plane)=>{const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],c=poly[(i+1)%poly.length],av=value(plane,a),cv=value(plane,c),ai=av<=1e-8,ci=cv<=1e-8;if(ai)out.push(a);if(ai!==ci)out.push(Vector2.Lerp(a,c,av/(av-cv)));}return out;};
 for(const tri of triangles(local)){
  const polygon=tri.map(i=>local[i]);
  for(const plane of planes){let part=polygon;for(const other of planes)if(other!==plane)part=clip(part,plane.map((v,k)=>v-other[k]));for(let i=1;i<part.length-1;i++)roofTriangle(part[0],part[i],part[i+1]);}
 }
 const waterfrontUse=waterfront.has(b.id);
 const shopfront=waterfrontUse&&['retail','hotel','commercial','office'].includes(b.kind);
 const clockwise=signedArea(local)<0;
 for(let i=0;i<local.length;i++){
  const a=local[i],c=local[(i+1)%local.length],len=Vector2.Distance(a,c);if(len<.01)continue;
  wallWidth=i===front?-len:len;
  // Project a shallow entry canopy and threshold above the same complete
  // bay as the material's door. Keep barn and garage openings clear.
  if(style&&style.wallType<=2&&i===front&&len>=4&&eaves>=2.85){
   const bays=Math.max(1,Math.round(len/3.15));
   const centre=Vector2.Lerp(a,c,(Math.floor(bays/2)+.5)/bays);
   const along=c.subtract(a).normalize();
   const normal=new Vector2(along.y,-along.x).scale(clockwise?-1:1);
   const board=paint(style.wallType===2?0x745640:0xbeb59e);
   function slab(y,width,depth,fall,thickness,paint,shift=0,start=0){
    const corners=[[-1,0],[1,0],[1,1],[-1,1]].map(([u,v])=>[
     centre.add(along.scale(shift+u*width/2)).addInPlace(normal.scale(start+v*depth)),
     height+y-v*fall]);
    const quad=(a,b,c,d,colour)=>{
     const order=clockwise?[a,c,b,a,d,c]:[a,b,c,a,c,d];
     for(const [q,h] of order)vertex(q,h,colour,true,0,true);
    };
    const lower=corners.map(([q,h])=>[q,h-thickness]);
    quad(...corners,paint);
    quad(...[...lower].reverse(),board);
    for(let k=0;k<3;k++)quad(corners[k],lower[k],lower[k+1],corners[k+1],board);
    if(start)quad(corners[3],lower[3],lower[0],corners[0],board);
   }
   if(b.porch&&len>=7){
    slab(2.53,3.22,1.66,.36,.15,roof);
    slab(.16,3.45,1.82,0,.47,board);
    slab(.015,1.94,.37,0,.34,paint(0x756c60),0,1.82);
    slab(2.2,3.34,.12,0,.18,board,0,1.6);
    for(const side of [-1,1]){
     slab(2.17,.16,.16,0,2.04,board,side*1.38,1.32);
     slab(.99,.1,1.4,0,.13,board,side*1.38);
     slab(.52,.08,1.4,0,.1,board,side*1.38);
     for(let i=1;i<=4;i++)slab(.91,.075,.075,0,.73,board,side*1.38,i*.27);
    }
   }else{
    slab(2.51,1.92,1.12,.28,.13,roof);
    slab(.13,1.72,1.18,0,.46,paint(0x79716a));
   }
  }
  const split=[0,1];for(let m=0;m<planes.length;m++)for(let n=m+1;n<planes.length;n++){const delta=planes[m].map((v,k)=>v-planes[n][k]),av=value(delta,a),cv=value(delta,c);if(av*cv<0)split.push(av/(av-cv));}split.sort((a,b)=>a-b);
  for(let j=0;j<split.length-1;j++){
   const t=split[j],s=split[j+1],q=Vector2.Lerp(a,c,t),r=Vector2.Lerp(a,c,s);
   const verts=[[q,base,t*len],[r,base,s*len],[q,roofY(q),t*len],[r,roofY(r),s*len]];
   for(const indices of clockwise?[[0,1,2],[1,3,2]]:[[0,2,1],[1,2,3]])for(const k of indices){const [v,y,u]=verts[k];vertex(v,y,appearance.wall,false,u);}
   // Stack balcony slabs on the south-facing main frontage. All triangles
   // share the building's existing cell material and terrain elevation.
   const normal=new Vector2(r.y-q.y,q.x-r.x).normalize().scale(clockwise?-1:1);
   if(waterfrontUse&&b.kind==='apartments'&&normal.y>.55&&len>11&&j===0){
     const bays=Math.floor(len/7),floors=Math.min(8,appearance.floors);
     for(let bay=0;bay<bays;bay++){
       const center=(bay+.5)/bays;
       const l=Vector2.Lerp(a,c,center-1.85/len), right=Vector2.Lerp(a,c,center+1.85/len);
       const frontL=l.add(normal.scale(1.15)), frontR=right.add(normal.scale(1.15));
       const trim=appearance.wall.clone().scale(.78);
       const rail=paint(0x788789);
       for(let floor=1;floor<floors;floor++){
         const y=base+floor*eaves/floors;
         const deck=[[l,y],[right,y],[frontR,y],[frontL,y]];
         const front=[[frontL,y-.15],[frontR,y-.15],[frontR,y+.72],[frontL,y+.72]];
         for(const [quad,color] of [[deck,trim],[front,rail]]){
           for(const k of ((quad===deck?!clockwise:clockwise)?[0,1,2,0,2,3]:[0,2,1,0,3,2]))vertex(quad[k][0],quad[k][1],color,true,0,true);
         }
       }
     }
   }
   // A narrow fascia has a real silhouette, rather than another painted stripe.
   // Follow each mapped edge; no guessed balconies or footprint extensions.
   const out=new Vector2(r.y-q.y,q.x-r.x).normalize().scale((clockwise?-1:1)*(style?.overhang??.18));
   const outerQ=q.clone().add(out),outerR=r.clone().add(out),yq=roofY(q),yr=roofY(r);
   const trim=style&&style.wallType<=4?paint(style.wallType===2?0x88735c:0xd7cbb1):appearance.wall.clone().scale(.70);
   const lip=[[q,yq],[r,yr],[outerQ,yq],[outerR,yr],[outerQ,yq-.16],[outerR,yr-.16]];
   for(const indices of [[0,1,2],[1,3,2],[2,3,4],[3,5,4]]){const order=clockwise?[...indices].reverse():indices;for(const k of order)vertex(lip[k][0],lip[k][1],style&&indices[0]<2 ? roof : trim,true,0,true);}
  }
 }
 // One restrained chimney/vent where it safely fits; batched with the building.
 const inside=q=>{let hit=false;for(let i=0,j=local.length-1;i<local.length;j=i++){const a=local[i],c=local[j];if((a.y>q.y)!==(c.y>q.y)&&q.x<(c.x-a.x)*(q.y-a.y)/(c.y-a.y)+a.x)hit=!hit;}return hit;};
 if(!appearance.utility&&area>(style?.wallType===2 ? 32 : 65)){
  const x=bounds.min.x+(bounds.max.x-bounds.min.x)*(.32+seed*.25),z=middle+span*.12,w=rise?.65:1.8,d=rise?.75:1.3;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>new Vector2(x+u*w/2,z+v*d/2));
  if(corners.every(inside)){
   const low=Math.min(...corners.map(roofY))-.15,high=Math.max(...corners.map(roofY))+(rise?.85:.55),colour=paint(rise?0x66635e:0x878b89);
   for(let i=0;i<4;i++){const a=corners[i],c=corners[(i+1)%4];for(const [q,y] of [[a,low],[a,high],[c,low],[c,low],[a,high],[c,high]])vertex(q,y,colour,true,0,true);}
   for(const i of [0,2,1,0,3,2])vertex(corners[i],high,colour.clone().scale(.7),true,0,true);
  }
 }
 return batch?streams:streams.finish();
}
