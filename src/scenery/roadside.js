import {groundGeometry,groundStyle,GroundPart} from './airfield/ground.js';
import {grassStrokes} from '../flight/bjorli-sward.js';

// Follow the solved mitres and crossfall, including the raised edge of
// the carriageway. Keep the verge out of bridge spans and side roads.
export function roadsideLayout(tiles,eye,height,excluded){
 const rim=[],stoneUV=[],colour=[],faces=[],grass=[],tints=[],uv=[],cards=[];
 let remaining=420;
 const vertex=(x,y,z,c)=>{
  rim.push(x,y,z);
  stoneUV.push(x*.23,z*.23);
  colour.push(c,c*.95,c*.86);
 };
 for(const {network} of tiles){
  if(!network)continue;
  const p=network.surface.attributes.position;
  for(const {first,n,station,length,width,x,z,deck} of network.lanes){
   if(deck||width<6||Math.abs(x-eye.x)>length+350||Math.abs(z-eye.z)>length+350)continue;
   const step=length/n;
   for(let i=0;i<n;i++){
    const k=first+i*2,cx=p.getX(k),cz=p.getZ(k);
    const distance=(cx-eye.x)**2+(cz-eye.z)**2;
    if(distance>340**2||!remaining)continue;
    remaining--;
    for(let side=0;side<2;side++){
     const a=k+side,b=a+2,s=station+i*step;
     const ax=p.getX(a),az=p.getZ(a),bx=p.getX(b),bz=p.getZ(b);
     const dx=bx-ax,dz=bz-az,inv=(side?1:-1)/(Math.sqrt(dx*dx+dz*dz)||1);
     const nx=-dz*inv,nz=dx*inv;
     const px=ax+dx*.5,pz=az+dz*.5;
     if(excluded(px+nx*2.2,pz+nz*2.2))continue;
     const base=rim.length/3;
     for(const j of [a,b]){
      const x=p.getX(j),z=p.getZ(j),y=p.getY(j);
      const w=.94+.25*Math.sin(.32*x+.57*z);
      const toe=height(x+w*nx,z+w*nz)??y-.28;
      vertex(x,y-.005,z,.234);
      vertex(x+w*nx,toe-.085,z+w*nz,.115);
     }
     faces.push(base,base+1,base+2,base+2,base+1,base+3);
     // Sparse white delineators with a dark reflector band. Chainage
     // places a pair once even when a tile splits the road.
     const offset=Math.ceil(s/50)*50-s;
     if(offset<step){
      const x=ax+dx*offset/step+.89*nx,z=az+dz*offset/step+.89*nz;
      const y=height(x,z);
      if(y!=null&&!excluded(x+nx*1.4,z+nz*1.4)){
       for(const [low,high,c] of [[-.16,.78,1.38],[.78,1.02,.032],[1.02,1.11,1.57]]){
        const start=rim.length/3;
        for(let j=0;j<4;j++){
         const v=j<2?.075:-.075,u=j===1||j===2?.047:-.047;
         for(const t of [low,high])vertex(x+v*nx+u*nz,y+t,z+v*nz-u*nx,c);
         const l=start+j*2,r=start+((j+1)%4)*2;
         faces.push(l,r,l+1,l+1,r,r+1);
        }
       }
      }
     }
     if(distance>215**2)continue;
     let seed=Math.floor(s*2371)+side*9109;
     const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
     const lush=.5+.31*Math.sin(.16*s+side)+.19*Math.sin(.73*s-side);
     for(let j=0;j<step*(.51+2.3*lush);j++){
      const t=random(),w=1.77+3.45*random(),x=ax+dx*t+nx*w,z=az+dz*t+nz*w;
      const y=height(x,z);
      if(y==null||excluded(x,z))continue;
      const h=.45+(.38+.59*random())*lush,dry=random()*.59+.41*(1-lush);
      const angle=random()*6.28;
      for(let blade=0;blade<2;blade++){
       const start=grass.length/3,a=angle+blade*1.57;
       for(const top of [0,1])for(const side of [-1,1]){
        const r=side*(.45+.38*lush),light=top?1.35:.65;
        grass.push(x+Math.cos(a)*r+.13*top,y-.19+top*h,z+Math.sin(a)*r);
        tints.push(light*(.093+.18*dry),light*(.203+.052*dry),light*(.043+.05*dry));
        uv.push((side+1)*.5,top);
       }
       cards.push(start,start+1,start+2,start+2,start+1,start+3);
      }
     }
    }
   }
  }
 }
 return [faces.length?groundGeometry(rim,{colors:colour,uv:stoneUV,indices:faces}):null,
  cards.length?groundGeometry(grass,{colors:tints,uv,indices:cards}):null];
}

export function createRoadside(group,height,excluded,gravel){
 const materials=[groundStyle({vertexColors:true,roughness:.93,side:2,map:gravel}),
  groundStyle({vertexColors:true,unlit:true,side:2,map:grassStrokes(),alphaTest:.38})];
 const parts=[];
 let lastX=Infinity,lastZ=Infinity,revision;
 function clear(){
  for(const part of parts){
   part.removeFromParent();part.onRelease?.();part.geometry.dispose();
  }
  parts.length=0;
 }
 return {
  update(tiles,eye,version){
   if(version===revision&&(eye.x-lastX)**2+(eye.z-lastZ)**2<64**2)return;
   lastX=eye.x;lastZ=eye.z;revision=version;
   clear();
   roadsideLayout(tiles,eye,height,excluded).forEach((geometry,i)=>{
    if(!geometry)return;
    const part=new GroundPart(geometry,materials[i]);
    part.name=i?'Ditch grasses':'Gravel verge and delineators';
    part.receiveShadow=true;group.add(part);parts.push(part);
   });
  },
  dispose(){clear();materials[1].map.dispose();for(const m of materials)m.dispose();}
 };
}
