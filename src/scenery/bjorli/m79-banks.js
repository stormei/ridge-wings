import {swaleCentre} from '../terrain/drainage.js';
import {grassStrokes} from '../../flight/bjorli-sward.js';
import {floats,smoothstep,groundGeometry,groundStyle,GroundPart} from '../airfield/ground.js';
import {airfieldPoint} from './bjorli-apron-height.js';
import {BJORLI_RUNWAY} from './bjorli-airfield-layout.js';

// Mounded banks straddle a drainage swale. The trough never cuts the
// collision surface. The outer skirts tuck below the sampled terrain.
export function* bankLayout(){
 const positions=[],colors=[],indices=[],lift=[];
 let seed=799;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const vertex=(x,z,y,color,k,coverage=1)=>{
  positions.push(x,y,z);
  lift.push(y);
  colors.push(color[0]*k,color[1]*k,color[2]*k,coverage);
 };
 const cards=[],uv=[],tints=[],faces=[],roots=[];
 const grass=[.049,.067,.016],hay=[.076,.068,.023],earth=[.048,.032,.014];
 const profile=[[-3,-.1],[-2,.14],[-1.25,.37],[-.69,.26],[-.31,.09],[.27,.073],[.9,.46],[1.75,.59],[3,.21],[4,-.12]];
 const angle=(180-BJORLI_RUNWAY.headingDeg)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const local=(x,z)=>[BJORLI_RUNWAY.centerX+c*x+s*z,BJORLI_RUNWAY.centerZ-s*x+c*z];
 for(const side of [-1,1]){
  let previous=-1;
  for(let z=-408;z<=408;z++){
   if(z%48===0)yield;
   if(side<0&&z>=252&&z<=402){previous=-1;continue;}
   const centre=swaleCentre(z,side);
   const patch=.46+.34*Math.cos(z*.065+side)+.22*Math.sin(z*.21-side);
   const end=Math.min(408-Math.abs(z),side<0?Math.max(252-z,z-402):408);
   const rise=smoothstep(end,0,14)*(.31+.61*patch+.12*random());
   if(rise<.11){previous=-1;continue;}
   const row=lift.length;
   for(let j=0;j<profile.length;j++){
    const [x,h]=profile[j],bottom=j===4||j===5;
    const [u,v]=local(side*(centre+x*(.82+.4*rise+.12*Math.sin(.19*z))+.15*random()),z);
    const y=h*rise-.058+.062*random();
    const straw=Math.sin(.37*z+side)+Math.sin(.164*z+2*j);
    // The lip feathers into the terrain scan. Leave the underlying
    // meadow visible through thin, dry sections instead of a solid strip.
    const cover=(1-smoothstep(Math.abs(x),.24,2.5))*(.29+.46*rise);
    vertex(u,v,y,bottom?earth:straw>.67?hay:grass,(bottom?.63:.96)+random()*.55,cover);
    // Clumps follow the raised banks, leaving open gaps in the channel.
    if((j===2||j===6||j===7)&&random()<.42+.29*straw){
     const height=.34+random()*.49,spread=.32+.31*random();
     for(let blade=0;blade<3;blade++){
      const turn=blade*2.09+.65*z+.53*random(),k=roots.length;
      const dx=Math.cos(turn),dz=Math.sin(turn),lean=.25+.34*random();
      for(const t of [0,1])for(const sign of [-1,1]){
       const offset=sign*spread*(.59+.41*t);
       const lift=y-.14+t*height;
       const out=.09+t*(lean+.16*sign);
       cards.push(u+dx*offset-dz*out,lift,v+dz*offset+dx*out);
       roots.push(lift);uv.push(.5+.5*sign,t);
       const light=.63+.79*t;
       tints.push((.139+.041*straw)*light,.194*light,.054*light);
      }
      faces.push(k,k+1,k+2,k+2,k+1,k+3);
     }
    }
    if(previous>=0&&j){
     const a=row+j,b=previous+j;
     const face=[a-1,b-1,b,b,a,a-1];
     indices.push(...(side>0?face:face.reverse()));
    }
   }
   previous=row;
   if(rise>.55&&random()<.23){
    const [u,v]=local(side*(centre+.27+random()*.68),z);
    const start=lift.length,r=.13+random()*.39,h=.13+r*.62;
    const color=[.089,.078,.065];
    vertex(u,v,h,color,1);
    for(let k=0;k<7;k++){
     const t=k*Math.PI*2/7,dx=Math.cos(t)*r,dz=Math.sin(t)*r;
     vertex(u+.54*dx,v+.54*dz,h*(.55+.3*random()),color,.65+random()*.38);
     vertex(u+dx,v+dz,-.04,color,.23);
     const a=start+1+2*k,b=start+1+2*((k+1)%7);
     indices.push(start,b,a,a,b,b+1,a,b+1,a+1);
    }
   }
  }
 }
 // Companion grasses and golden flower heads beside the gravel access
 // lane. Use the same club frame and retain the opening at the junction.

 for(let i=0;i<1550;i++){
  if(i%32===0)yield;
  const spur=i%3===0;
  const x=spur?-61+random()*30:-60+random()*110;
  if(!spur&&(Math.abs(x+24)<4||Math.abs(x-14)<3||Math.abs(x+58)<3))continue;
  const side=i%2?1:-1;
  const verge=side*(2.65+random()*2.4);
  // Bend around the western spur from the access road to the hangar.
  const road=spur?(x< -46?-37+(x+46)*17/16:-37+(x+46)*21/16):
    x< -24?-45+(x+24)*.25:x<14?-45+(x+24)*5/38:-40-(x-14)*4/41;
  const {x:u,z:v}=airfieldPoint(x-(spur?.76:.14)*verge,road+(spur?.65:.99)*verge);
  const h=.29+.5*random()*(.66+.34*Math.sin(x));
  // A low layer of fine grass connects the taller, individual stems.
  const spread=.42+.36*Math.sin(x*.47)**2;
  const dry=.5+.42*Math.sin(x*.48+i%2);
  for(let j=0;j<2;j++){
   const a=i*1.61+j*1.57,k=cards.length/3;
   for(const [side,t] of [[-1,0],[1,0],[-1,1],[1,1]]){
    const xx=u+side*Math.cos(a)*spread+.08*t,zz=v+side*Math.sin(a)*spread;
    const y=t?h*.91+.13:-.052;
    cards.push(xx,y,zz);
    roots.push(y);uv.push(.5+.5*side,t);
    tints.push(.105+.12*dry,.189+.051*dry,.042+.038*dry);
   }
   faces.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  for(let j=0;j<6;j++){
   const a=random()*6.28,dx=Math.cos(a),dz=Math.sin(a),k=lift.length;
   vertex(u-.03*dx,v-.03*dz,.01,grass,.32);
   vertex(u+.03*dx,v+.03*dz,.01,grass,.4);
   vertex(u+.21*dz,v-.21*dx,h*(.6+.65*random()),j%4?grass:hay,1.38);
   indices.push(k,k+1,k+2);
  }
  if(i%5===0){
   const n=lift.length;
   vertex(u,v,h+.05,[.98,.61,.05],1);
   // A low layer of fine grass connects the taller, individual stems.
  const spread=.42+.36*Math.sin(x*.47)**2;
  const dry=.5+.42*Math.sin(x*.48+i%2);
  for(let j=0;j<2;j++){
   const a=i*1.61+j*1.57,k=cards.length/3;
   for(const [side,t] of [[-1,0],[1,0],[-1,1],[1,1]]){
    const xx=u+side*Math.cos(a)*spread+.08*t,zz=v+side*Math.sin(a)*spread;
    const y=t?h*.91+.13:-.052;
    cards.push(xx,y,zz);
    roots.push(y);uv.push(.5+.5*side,t);
    tints.push(.105+.12*dry,.189+.051*dry,.042+.038*dry);
   }
   faces.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  for(let j=0;j<6;j++){
    vertex(u+.06*Math.cos(j*1.047),v+.06*Math.sin(j*1.047),h,[.99,.84,.28],1);
    indices.push(n,n+j+1,n+(j+1)%6+1);
   }
  }
 }
 return {positions,colors,indices,lift,cards,uv,tints,faces,roots};
}

export function fieldBanks(sampleHeight,layout){
 if(!layout){
  const rows=bankLayout();
  let next;
  do{next=rows.next();}while(!next.done);
  layout=next.value;
 }
 // Preserve double coordinates until sampling the actual current ring.
 const {positions,colors,indices,lift,cards,uv,tints,faces,roots}=layout;
 function ground(points,heights){
  for(let i=0,j=0;i<points.length;i+=3,j++)
   points[i+1]=sampleHeight(points[i],points[i+2])+heights[j];
 }
 ground(positions,lift);
 ground(cards,roots);
 const g=groundGeometry(positions,{indices});
 g.attributes.color=floats(colors,4);
 g.userData.apronLift=lift;
 const mesh=new GroundPart(g,groundStyle({side:2,vertexColors:true,roughness:1,transparent:true,depthWrite:false}));
 mesh.name='Bjorli drainage banks and access lane';
 const blades=groundGeometry(cards,{colors:tints,uv,indices:faces});
 blades.userData.apronLift=roots;
 mesh.add(new GroundPart(blades,groundStyle({unlit:true,
  map:grassStrokes(),alphaTest:.38,vertexColors:true,side:2
 })));
 mesh.userData.bank=true;
 mesh.receiveShadow=true;
 return mesh;
}
