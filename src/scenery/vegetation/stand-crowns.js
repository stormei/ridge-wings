import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Closed volumes for the backface-culled middle LOD. All vertices in one
// cluster carry the same U, so per-instance branch motion cannot tear it.
// Horizontal units are crown diameters, vertical units are tree heights.
export function standCrown(kind,form,along,rand,vertex,part,index){
 const spruce=kind===0,pine=kind===1,silver=kind===2,mountain=kind===3;
 const start=rand()*Math.PI*2;
 const turn=form%2?2.39996:-2.39996;
 const lean=(rand()-.5)*.16;
 const profile=.93+.14*rand();
 function volume(j,az,offset,bottom,top,width,depth,equator,drape,sides){
  const k=part.length,c=Math.cos(az),s=Math.sin(az);
  function emit(x,y,z,nx,ny,nz,v){
   const p=along(y);
   p.x+=x*c-z*s+lean*y*y;
   p.z+=z*c+x*s;
   vertex(p,new Vector3(nx*c-nz*s,ny,nz*c+nx*s).normalize(),j,v,2);
  }
  // Place the pendant end farther out on birch. In pine, cupped sprays
  // sit at the ends of upward limbs and overhang their attachment.
  emit(offset+drape,bottom,0,.25,-1,0,0);
  emit(offset*.65,top,0,.17,1,0,1);
  for(let i=0;i<sides;i++){
   const angle=(i+.24*rand())*Math.PI*2/sides;
   const a=Math.cos(angle),b=Math.sin(angle);
   const reach=.75+.39*rand();
   const t=equator+.16*(rand()-.5)-.085*a;
   emit(offset+width*a*reach,bottom+t*(top-bottom),depth*b*reach,
        a,.14+.44*t-.34*(reach-.89),b,t);
   const p=k+2+i,q=k+2+(i+1)%sides;
   index.push(k,p,q,k+1,q,p);
  }
 }
 if(spruce){
  // Alternating sprays drift around the leader rather than making
  // concentric cones. Preserve a single narrow, continuous treetop.
  const tiers=6+form%3;
  for(let j=0;j<tiers;j++){
   const t=j/(tiers-1),az=start+turn*j+.41*rand();
   const bottom=.045+.72*t+.04*rand();
   const top=j===tiers-1?1:Math.min(.956,bottom+.29+.11*rand());
   const r=(.485-.349*t)*profile*(.91+.17*rand());
   // Reallocate the vertices of three broad skirts to four closed
   // sprays. The hanging tier extends beyond the narrow leader and
   // exposes the gap between the two branches in oblique views.
   volume(j,az,r*(.15+.23*rand()),bottom,top,r*.99,r*.89,.235,.018,j%3===2?5:4);
   if(j%3===2){
    const reach=r*1.32;
    volume(tiers+j,az+turn*.39,.61*reach,bottom-.114,bottom+.114,
           reach*.66,reach*.61,.24,.12,3);
   }
  }
  return;
 }
 const count=5+form%4;
 const foot=pine?.355:mountain?.076:silver?.145:.155;
 const split=form>=4;
 for(let j=0;j<count;j++){
  const apex=j===count-1,t=j/(count-1),az=start+turn*j+.58*rand();
  // Grow from short lateral boughs through taller scaffold forks.
  // The highest fork can be eccentric, leaving a notch by the leader.
  const offset=apex?(split?.145:.045):(.185+.11*rand())*(1-.19*t);
  const low=apex?.61:foot+(.17+.06*rand())*t+.08*rand();
  const top=apex?1:split&&j===count-2?.964:(pine?.71:.69)+t*.18+.095*rand();
  const radius=(apex?(pine?.247:.29):pine?.246:.308)*profile;
  volume(j,az,offset,low,top,radius,radius*(.84+.24*rand()),
         pine?.55:silver?.42:.5,silver&&!apex?.119:pine?-.078:.028,apex?6:4);
  // The outward, secondary fork carries a trailing birch plume or
  // ascending pine shoot at the shoulder of the main branch.
  if(j%3===2&&!apex){
   volume(count+j,az+.91,.346,low-(pine?.018:.097),top-.055,
          radius*.69,radius*.64,pine?.73:.44,silver?.14:pine?-.11:.055,4);
  }
 }
}
