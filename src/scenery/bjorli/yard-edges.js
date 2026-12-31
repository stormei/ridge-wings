import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {yardPixel} from './yard-map.js';
import {landmarkGeometry} from './landmark-geometry.js';
import {BJORLI_VEGETATION_EXCLUSIONS as survey} from './bjorli-vegetation-exclusions.js';
import kinds from './m24-kinds.json' with {type:'json'};
import {clearCorridors} from './priority-landmarks.js';

// Attach a single mesh to the owning settlement tile. Use the planting
// band for a short run beside the house, leaving all accesses open.
let occupied;
export function yardEdges(data,id,height,span){
 const [ix,iz]=id.split('_').map(Number);
 const g=landmarkGeometry(),ranges=[];
 occupied??=clearCorridors();
 const stones=[0x716c62,0x807d72,0x706d64,0x605d57];
 function open(x,z){
  const p=yardPixel(data,x,z);
  return p&&data[p+3]>0&&data[p+1]>60&&data[p]<21&&!occupied(x,z);
 }
 // Break up long edges with uneven clumps of low willow and grass.
 // The foliage shares the settlement draw, depth pass and height refresh.
 function bank(x,z,y,seed,scale){
  const leaf=[0x435329,0x535f2b,0x647139,0x48552a,0x6d7739];
  const unit=t=>.5+.5*Math.sin(seed*13.71+t*19.39);
  // Small sprays rather than a solid shell. The darker core sits low
  // enough for daylight to show through the outer leaves.
  for(let j=0;j<9;j++){
   const angle=j*2.4+seed,radius=scale*Math.sqrt(j/9);
   const dx=x+radius*Math.cos(angle),dz=z+radius*Math.sin(angle);
   const h=scale*(.61+.46*unit(2*j))*(1-.042*j);
   const foot=new Vector3(dx,y-.13,dz);
   const tip=new Vector3(dx+.19*scale*Math.cos(angle),y+h,dz+.19*scale*Math.sin(angle));
   for(let k=0;k<12;k++){
    const a=angle+2.4*k,c=Math.cos(a),s=Math.sin(a);
    const stem=Vector3.Lerp(foot,tip,.21+.064*k);
    const reach=(.18+.19*unit(31*j+k))*scale;
    const point=(u,v,lift)=>new Vector3(stem.x+c*u-s*v,stem.y+lift,stem.z+s*u+c*v);
    const left=point(reach*.6,-.107*scale,.14*scale);
    const right=point(reach*.6,.091*scale,.19*scale);
    const end=point(reach,0,scale*(.14+.18*unit(7*k+j)));
    const tint=leaf[(j+3*k+seed)%5];
    g.triangle(stem,right,left,k<6?0x2f3e1c:0x405025);
    g.triangle(left,right,end,k<3?0x364621:tint);
   }
  }
 }
 // Planting islands off the station platform and hotel drive. Local
 // coordinates follow the architectural plans. Test each planting centre
 // against the raster because the rail and hotel clearances exclude trees.
 for(const [x,z,a,beds] of [
  [-2271.8,-2624.1,.766,[[16,3,8],[21,6,5],[-31,1,5],[-27,6,3]]],
  [-1511.4,-1903.6,-2.082,[[16,-32,11],[21,-29,10],[-32,-27,4],[-4,-41,6],[29,-31,5]]]
 ]){
  if(Math.floor(x/span)!==ix||Math.floor(z/span)!==iz)continue;
  for(const [u,v,n] of beds)for(let j=0;j<n;j++){
   const seed=100+Math.abs(7*u+v)+j,du=u+(j-n*.5)*1.37,dv=v+.59*Math.sin(seed*5.38);
   const px=x+du*Math.cos(a)-dv*Math.sin(a),pz=z+du*Math.sin(a)+dv*Math.cos(a);
   const p=yardPixel(data,px,pz),h=height(px,pz);
   if(h==null||!p||data[p+3]<30||data[p]>25)continue;
   const start=g.count;
   if(j%4===2)g.boulder(new Vector3(px,h,pz),.49+.12*Math.cos(j),seed,stones[seed%4]);
   else bank(px,pz,h,seed,.79+.39*Math.sin(seed*2.54));
   ranges.push({x:px,z:pz,h,start,end:g.count});
  }
 }
 for(let i=0;i<survey.structures.length;i++){
  const [x,z,w,d,yaw]=survey.structures[i];
  if(Math.floor(x/span)!==ix||Math.floor(z/span)!==iz||Math.min(w,d)<5)continue;
  const farm=['barn','farm','farm_auxiliary','cowshed','stable'].includes(kinds[i]);
  const cabin=kinds[i]==='cabin';
  if(!farm&&i%3===1)continue;
  const a=yaw+(d>w?Math.PI/2:0),c=Math.cos(a),s=Math.sin(a);
  const at=(u,v)=>[x+u*c-v*s,z+u*s+v*c];
  const distance=Math.min(w,d)*.5+(farm?7:5.6)+i%4;
  const side=i%2?1:-1;
  for(const edge of [distance*side,-distance*side]){
   const start=g.count;
   const fence=farm||i%3===2;
   const n=farm?6:fence?3:2,step=farm?2.65:fence?2.18:1.13;
   const offset=(i%7-3)*.085*Math.max(w,d);
   let prior;
   for(let j=0;j<=n;j++){
    const u=offset+(j-.5*n)*step;
    const [px,pz]=at(u,edge+(fence?0:.31*Math.sin(i+j)));
    if(!open(px,pz)){prior=null;continue;}
    const y=height(px,pz);
    if(y==null){prior=null;continue;}
    const point=t=>new Vector3(px,y+t,pz);
    if((i+j)%3===0&&open(px+.62,pz)&&open(px-.62,pz)&&open(px,pz+.62)&&open(px,pz-.62)){
     bank(px,pz,y,i+j,.6+.19*Math.sin(2*i+j));
    }
    if(fence){
     if(prior&&Math.abs(prior.y-y)<.92&&open((px+prior.x)/2,(pz+prior.z)/2)){
      if(!prior.joined)g.box(prior.point(.31),.15,1.65,.15,a,0x695340,0xa79374);
      g.box(point(.31),.15,1.65,.15,a,0x67513e,0xa79374);
      for(const h of [.44,.94])g.beam(prior.point(h),point(h),.086,.124,0x897256);
      prior={x:px,z:pz,y,point,joined:true};
     }else prior={x:px,z:pz,y,point};
    }else{
     const r=(cabin?.39:.29)+.21*(1+Math.sin(i*1.93+j*6.97));
     g.boulder(point(-.04),r,i+j*.83,stones[(i+j)%4]);
    }
   }
   if(g.count>start){
    const [u,v]=at(offset,edge);
    ranges.push({x:u,z:v,h:height(u,v)??0,start,end:g.count});
    break;
   }
  }
 }
 return ranges.length?{geometry:g.finish(),ranges}:null;
}
