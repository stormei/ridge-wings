// Offline reduction of normalized foliage samples. Each branch group
// contributes a measured middle volume and a near set of leaf sprays.
// The common partition preserves gaps, leaning leaders and crown shoulders.
import {silhouetteScore} from './botanical-fit.mjs';
import assert from 'node:assert/strict';
import {Vector3 as V} from '@babylonjs/core/Maths/math.vector.js';

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const vec=(x,y,z)=>new V(x,y,z);
const mean=points=>points.reduce((v,p)=>v.addInPlace(p),V.Zero()).scaleInPlace(1/points.length);
const up=vec(0,1,0);

export function transformPoint([x,y,z],kind,variant){
 const angle=variant*2.39996323;
 const c=Math.cos(angle),s=Math.sin(angle);
 // Each form is a different measured tree. Keep its original lean,
 // gaps and trunk alignment. The scrub and hardwood slots are proxies.
 const height=y+y*(1-y)*(kind===3?-.38:kind===4?.16:0);
 return [x*c-z*s,height,x*s+z*c];
}

// Balanced partition along the dominant principal direction in physical
// space. Width is expressed as a fraction of height for tree kind.
function partition(points,count,width){
 if(count===1)return [points];
 const centre=mean(points);
 let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0;
 for(const p of points){
  const x=(p.x-centre.x)*width,y=p.y-centre.y,z=(p.z-centre.z)*width;
  xx+=x*x;xy+=x*y;xz+=x*z;yy+=y*y;yz+=y*z;zz+=z*z;
 }
 let a=xx>=Math.max(yy,zz)?1:0,b=!a&&yy>=zz?1:0,c=1-a-b;
 for(let i=0;i<5;i++){
  const x=xx*a+xy*b+xz*c,y=xy*a+yy*b+yz*c,z=xz*a+yz*b+zz*c;
  const n=Math.hypot(x,y,z)||1;
  a=x/n;b=y/n;c=z/n;
 }
 const axis=vec(a*width,b,c*width);
 points.sort((p,q)=>V.Dot(p,axis)-V.Dot(q,axis));
 const left=Math.floor(count/2),mid=Math.round(points.length*left/count);
 return [...partition(points.slice(0,mid),left,width),...partition(points.slice(mid),count-left,width)];
}

// Extents in shoot UV coordinates. The spine remains at the original
// V endpoints. Every edge is outside the alpha-test support measured at
// mips 0..6, including bilinear sampling and a small threshold margin.
// At subpixel sizes the coarsest broadleaf mips can fill the entire
// card, so its edge inset is deliberately smaller than the visible gap.
export const shootBounds=[
 [[0,.235],[.5,0],[.91,.43],[0,.70],[.5,1],[.91,.76]],
 [[0,0],[.5,0],[1,0],[0,1],[.5,1],[1,.86]],
 [[.04,0],[.5,0],[.90,0],[.04,1],[.5,1],[.90,1]]
];

export function bakeTree(master,kind,level,variant=0){
 assert.ok(level===0||level===1);
 assert.ok(master.points.length>=420&&master.stem.length>=2);
 const convert=p=>V.FromArray(transformPoint(p,kind,variant));
 const broad=kind>=2;
 const points=master.points.map(convert);
 const stem=master.stem.map(convert).sort((a,b)=>a.y-b.y);
 const diameter=[.40,.48,.54,.73,.65][kind];
 const trunk=[.027,.032,.021,.019,.030][kind];
 const position=[],normal=[],uv=[],part=[],index=[];
 const mesh={position,normal,uv,part,index};
 function vertex(p,n,u,v,material){
  position.push(p.x,clamp(p.y,-.035,1.016),p.z);
  const unit=n.normalizeToNew();
  normal.push(unit.x,unit.y,unit.z);
  uv.push(u,v);part.push(material);
 }
 function wood(a,b,ra,rb,sides=3){
  // Work in crown widths. Off-axis limbs otherwise inflate vertically
  // when the vertex shader scales the tree to its field height.
  const axis=b.subtract(a);
  axis.y/=diameter;
  axis.normalize();
  if(!axis.lengthSquared())return;
  const left=axis.cross(Math.abs(axis.y)<.9?up:vec(1,0,0)).normalize();
  const front=axis.cross(left),start=part.length;
  for(let i=0;i<sides;i++){
   const theta=i*2*Math.PI/sides;
   const n=left.scale(Math.cos(theta)).add(front.scale(Math.sin(theta)));
   const radial=vec(n.x,n.y*diameter,n.z);
   vertex(a.add(radial.scale(ra)),n,i/sides,0,0);
   if(rb){
    vertex(b.add(radial.scale(rb)),n,i/sides,1,0);
    const p=start+2*i,q=start+2*((i+1)%sides);
    index.push(p,q,p+1,p+1,q,q+1);
   }else index.push(start+i,start+(i+1)%sides,start+sides);
  }
  if(!rb)vertex(b,axis,.5,1,0);
 }
 const axisAt=y=>{
  let i=1;
  while(i<stem.length-1&&y>stem[i].y)i++;
  const a=stem[i-1],b=stem[i];
  const p=V.Lerp(a,b,clamp((y-a.y)/Math.max(.00001,b.y-a.y),0,1));
  p.y=y;return p;
 };
 // All forks attach to the same interpolated line as the trunk mesh.
 const segments=level===0?11:3;
 const nodes=Array.from({length:segments+1},(_,i)=>axisAt(i?i/segments:-.035));
 const radius=y=>trunk*(.056+.944*(1-y)**1.16);
 for(let i=1;i<nodes.length;i++){
  const a=nodes[i-1],b=nodes[i];
  wood(a,b,radius(a.y),radius(b.y),level===0?6:3);
 }
 function attach(y){
  const i=clamp(Math.floor(y*segments),0,segments-1);
  const a=nodes[i],b=nodes[i+1];
  return V.Lerp(a,b,(y-a.y)/(b.y-a.y));
 }

 // Conifer LOD1. The measured covariance orients a central leader.
 // Two inferred secondary branches receive independent lateral fits.
 // Each has a textured, four-face needle spray, visible from every side.
 function bough(group,id,spread,[widthScale=1,heightScale=1,lengthScale=1,lift=1,turn=1,
   left=1,right=1,fan=1,sweepY=1,archY=1,leanY=1,tiltY=1]=[]){
  const pine=kind===1,p=mean(group);
  const start=attach(clamp(p.y+((pine?-.079:.018)+(leanY-1)*.12),.035,.962));
  const axis=p.subtract(start);
  axis.y=0;
  if(axis.lengthSquared()<1e-8)axis.x=1;
  axis.normalize();
  const side=axis.cross(up);
  let width=0,height=0,reach=0,skew=0,sweep=0;
  for(const q of group){
   const delta=q.subtract(p);
   const radial=V.Dot(delta,axis),lateral=V.Dot(delta,side);
   width+=lateral*lateral;
   height+=delta.y*delta.y;
   reach+=radial*radial;
   skew+=lateral*delta.y;
   sweep+=lateral*radial;
  }
  const w=clamp(widthScale*spread*Math.sqrt(width/group.length),.045,.47);
  const h=clamp(heightScale*spread*.94*Math.sqrt(height/group.length),.025,.22);
  const roll=clamp(w*skew/Math.max(width,1e-7),-.55*h,.55*h)+(tiltY-1)*h*.88;
  const l=Math.max(.11,lengthScale*2.44*Math.sqrt(reach/group.length));
  // An asymmetric whorl follows the measured horizontal covariance.
  // Stagger the wings to break the straight line at the widest section.
  const offset=clamp(w*sweep/Math.max(width,1e-7),-.42*l,.42*l);
  p.y+=(lift-1)*h;
  p.addInPlace(side.scale(w*(turn-1)));
  const tip=p.add(axis.scale(l));
  tip.y+=h*((pine?.54:-.32)+1.8*(sweepY-1));
  const crest=p.subtract(axis.scale(.14*l));
  crest.y+=h;
  const at=part.length;
  // A small closed central leader carries two independently tilted
  // secondary branches. Each diverges laterally from an actual vertex
  // on the parent. Reuse the exact position for both wind anchors.
  const shape=[start,tip,crest];
  for(const sign of [-1,1]){
   const wing=p.add(side.scale(sign*.94*w)).addInPlace(axis.scale(sign*offset));
   wing.y+=sign*roll-.72*h;
   shape.push(wing);
  }
  const leader=p.add(axis.scale(.54*l));
  leader.y+=h*((pine?.84:.30)+1.6*(archY-1));
  shape.push(leader);
  const physical=v=>vec(v.x,clamp(v.y,-.035,1.016)/diameter,v.z);
  const spine=shape.map(physical);
  const normals=shape.map(()=>V.Zero()),faces=[];
  function face(a,b,c){
   const origin=spine[a];
   const n=spine[b].subtract(origin).cross(spine[c].subtract(origin)).normalize();
   // Weight by corner angle. Giving both long slivers equal influence
   // can invert the lighting on the underside after the ridge splits.
   for(const [i,j,k] of [[a,b,c],[b,c,a],[c,a,b]]){
    const ab=spine[j].subtract(spine[i]).normalize(),ac=spine[k].subtract(spine[i]).normalize();
    normals[i].addInPlace(n.scale(Math.acos(clamp(V.Dot(ab,ac),-1,1))));
   }
   faces.push({a,b,c,n});
   index.push(at+a,at+b,at+c);
  }
  // Two ridge stations share one pair of wings. Split the dorsal
  // strip only, preserving the continuous underside with eight faces.
  const outer=[5,3,4];
  for(let j=0;j<3;j++){
   const a=2+j,b=2+(j+1)%3;
   face(0,a,b);
   const c=outer[j],d=outer[(j+1)%3];
   if(b!==d)face(b,a,d);
   if(a!==c)face(a,c,d);
   face(1,d,c);
  }
  normals[0].y*=.48;
  for(let i=2;i<shape.length;i++){
   const outward=shape[i].subtract(start);
   outward.y*=.4;
   normals[i].normalize().addInPlace(outward.normalize().scale(.23));
  }
  // The signed fraction of U maps the two slopes of the needle spray.
  // The shader rounds U to recover the group. Keep V at both joints
  // identical to the corresponding secondary wind anchors.
  const progress=[0,1,.36,.58,.62,.78];
  const acrossUV=[0,0,0,-.25,.25,0];
  shape.forEach((point,j)=>vertex(point,normals[j],id+acrossUV[j],progress[j],2));
  for(const v of normals)v.normalize();
  if(!faces.every(({a,b,c,n})=>V.Dot(n,normals[a].add(normals[b]).addInPlace(normals[c]))>.05))return false;

  for(const sign of [-1,1]){
   const root=shape[sign<0?3:4];
   // Alternate hanging spruce curtains with rising terminal sprays.
   // The fractional tag selects both the atlas frame and the parent
   // shoulder at .58 or .62 for an identical wind deformation.
   const extension=sign<0?left:right;
   const droop=!pine&&((id+variant*2)%3===0)&&sign===(offset>=0?1:-1);
   const end=p.add(side.scale(sign*(droop?1.09:.76)*w*extension)).addInPlace(axis.scale((droop?.35:.62)*l+sign*.82*offset));
   end.y+=sign*roll+(pine?.29:droop?-1.04:-.18)*h;
   const from=physical(root),to=physical(end);
   const along=to.subtract(from).normalize();
   // In the branch's local frame, spread two side shoots toward
   // opposite flanks and arch the centreline above their bases.
   const across=along.cross(up).normalize();
   const rise=across.cross(along).normalize();
   const breadth=.185*fan*Math.hypot(w,l);
   const arch=rise.scale(.23*fan*h/diameter);
   const a=V.Lerp(from,to,.33).addInPlace(across.scale(breadth)).subtractInPlace(arch);
   const b=V.Lerp(from,to,.58).subtractInPlace(across.scale(breadth)).subtractInPlace(arch);
   const points=[from,a,b,to];
   const shootUV=[[.5,0],[0,.33],[1,.58],[.5,1]];
   const base=part.length;
   const centre=mean(points);
   for(let j=0;j<4;j++){
    const v=points[j];
    const n=v.subtract(centre).normalize().addInPlace(along.scale(.22));
    vertex(vec(v.x,v.y*diameter,v.z),n,...shootUV[j],sign<0?3:3.046875);
   }
   for(const [i,j,k] of [[0,1,2],[3,2,1],[0,3,1],[0,2,3]]){
    const n=points[j].subtract(points[i]).cross(points[k].subtract(points[i]));
    if(V.Dot(n,points[i].subtract(centre))>0)index.push(base+i,base+j,base+k);
    else index.push(base+i,base+k,base+j);
   }
  }
  return true;
 }

 function hull(group,id,spread){
  const p=mean(group);
  let xx=0,zz=0,xz=0,yy=0,xy=0,zy=0;
  for(const q of group){
   const v=q.subtract(p);
   xx+=v.x*v.x;zz+=v.z*v.z;xz+=v.x*v.z;yy+=v.y*v.y;
   xy+=v.x*v.y;zy+=v.z*v.y;
  }
  const theta=.5*Math.atan2(2*xz,xx-zz);
  const c=Math.cos(theta),s=Math.sin(theta);
  const at=part.length;
  // Project the foliage covariance onto the principal horizontal axes.
  // Extend the four tips beyond the measured RMS to fill the taper.
  const reach=v=>Math.max(.028,spread*Math.sqrt(Math.max(0,v)/group.length));
  const w=reach(c*c*xx+s*s*zz+2*c*s*xz),d=reach(xx*s*s+zz*c*c-2*c*s*xz);
  const h=Math.min(.24,reach(yy));
  // Birch laterals rise along an oblique axis. Follow the least-squares
  // centreline within the sampled tuft, bounding the lean on flat groups.
  const lean=h/Math.max(yy,1e-8);
  const dx=clamp(lean*xy,-w*.75,w*.75),dz=clamp(lean*zy,-w*.75,w*.75);
  vertex(vec(p.x-dx,Math.max(.018,p.y-h),p.z-dz),vec(0,-1,0),id,0,2);
  vertex(vec(p.x+dx,p.y+h,p.z+dz),up,id,1,2);
  for(const [x,z] of [[1,0],[0,1],[-1,0],[0,-1]]){
   const n=vec(x*c-z*s,.16,x*s+z*c);
   vertex(vec(p.x+w*x*c-d*z*s,p.y,p.z+w*x*s+d*z*c),n,id,.5,2);
  }
  for(let i=0;i<4;i++){
   const a=at+2+i,b=at+2+(i+1)%4;
   index.push(at,a,b,at+1,b,a);
  }
 }

 let serial=0;
 function spray(a,b,width,turn){
  // Work in physical crown widths so ascending birch shoots do not
  // expand vertically into the neighbouring branch's gap.
  const axis=b.subtract(a);
  if(broad)axis.y/=diameter;
  axis.normalize();
  if(!axis.lengthSquared())return;
  const flat=axis.cross(Math.abs(axis.y)<.94?up:vec(1,0,0)).normalize();
  const lateral=flat.scale(Math.cos(turn)).add(axis.cross(flat).scale(Math.sin(turn)));
  const face=axis.cross(lateral);
  if(face.y<0)face.scaleInPlace(-1);
  // Each card has one stable texture frame across instances and LODs.
  // Carry its selector in the existing fractional material tag. No new
  // vertices, triangles, shader inputs or texture samples are needed.
  const start=part.length;
  const frame=broad?2:Number(((serial*47+variant*19)%100)>=54);
  const channel=1+(broad?serial%3:frame)*.046875;
  serial++;
  // Preserve the original tapered fold and light normals at trimmed UVs.
  for(const [u,v] of shootBounds[frame]){
   const x=2*u-1;
   const side=lateral.scale(width*x*(.525-.14*v));
   const fold=face.scale(-width*Math.abs(x)*(.12+.09*v));
   if(broad){side.y*=diameter;fold.y*=diameter;}
   const p=V.Lerp(a,b,v).addInPlace(side).addInPlace(fold);
   const n=face.add(lateral.scale(.67*x)).addInPlace(axis.scale(.48));
   vertex(p,n,u,v,channel);
  }
  index.push(start,start+1,start+3,start+1,start+4,start+3,
             start+1,start+2,start+4,start+2,start+5,start+4);
 }

 if(level===1&&!broad){
  const score=silhouetteScore(points);
  const base=Object.fromEntries(Object.entries(mesh).map(([k,v])=>[k,v.length]));
  let best;
  // Reserve extra tiers for dense spruce. Pine has wider natural gaps.
  for(const count of (kind===0?[10,11,12,13]:[10,11])){
   const groups=partition(points.slice(),count,diameter);
   for(const spread of [2.24,2.44,2.64,2.84]){
    for(const key in mesh)mesh[key].length=base[key];
    if(!groups.every((group,id)=>bough(group,id,spread)))continue;
    const fit=score(mesh);
    // Discourage extra lobes and oversized cross sections. Sparse pine
    // crowns incur the stronger penalty for filling the spaces between tiers.
    const cost=fit.error+count*.007+spread*(kind===1?.043:.022);
    if(!best||cost<best.cost)best={cost,groups,spread,fit};
   }
  }
  // Fit the leader position, arch, twist and stem attachment for each
  // group. The attachment slides along the measured stem centreline.
  assert.ok(best,'No valid branch layout');
  const scales=best.groups.map(()=>Array(12).fill(1));
  function rebuild(){
   for(const key in mesh)mesh[key].length=base[key];
   return best.groups.every((group,id)=>bough(group,id,best.spread,scales[id]));
  }
  // Penalize excess surface area, a proxy for projected fragment count.
  // Evaluate in physical crown-width units, including oblique views.
  function surface(){
   let sum=0;
   for(let i=base.index;i<index.length;i+=3){
    const [a,b,c]=index.slice(i,i+3).map(j=>j*3);
    const ux=position[b]-position[a],uy=(position[b+1]-position[a+1])/diameter,uz=position[b+2]-position[a+2];
    const vx=position[c]-position[a],vy=(position[c+1]-position[a+1])/diameter,vz=position[c+2]-position[a+2];
    sum+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
   }
   return sum;
  }
  rebuild();
  const reference=surface();
  // Twelve off-axis projections cover low approaches, along with views
  // from above and below the shoulder. These are training samples.
  const sideFit=silhouetteScore(points,Array.from({length:12},(_,i)=>{
   const a=(i+.25)*Math.PI/6;
   return [Math.cos(a),Math.sin(a),[-.04,.14,.35,.075][i%4]];
  }));
  // Retain the previous 3% allowance for overlap at the joints.
  const lossFor=fit=>fit.error+.17*Math.abs(fit.area/best.fit.area-.97)
   +.235*surface()/reference+1.55*sideFit(mesh).error;
  let loss=lossFor(best.fit);
  for(const pass of [0,1])for(const scale of scales)for(let axis=0;axis<scale.length;axis++){
   let choice=scale[axis];
   for(const trial of pass?[.68,.84,1,1.16,1.30]:[.78,1.22,.90,1.10]){
    scale[axis]=trial;
    if(!rebuild())continue;
    const error=lossFor(score(mesh));
    if(error<loss){loss=error;choice=trial;}
   }
   scale[axis]=choice;
  }
  assert.ok(rebuild(),'Invalid bough fit');
  return mesh;
 }
 if(level===1){
  // Select a cheaper partition only if it matches the measured crown
  // at least as closely as the original fourteen lobes at six angles.
  const score=silhouetteScore(points);
  const base=Object.fromEntries(Object.entries(mesh).map(([k,v])=>[k,v.length]));
  let best,reference;
  for(const count of [14,8,9,10,11,12,13]){
   const groups=partition(points.slice(),count,diameter);
   // Fit the porous birch canopy with a smaller covariance envelope.
   // The near sprays no longer fill every gap between these groups.
   for(const spread of [2.24,2.12,2.36]){
    for(const key in mesh)mesh[key].length=base[key];
    groups.forEach((group,id)=>hull(group,id,spread));
    const fit=score(mesh);
    reference??=fit;
    if(fit.error>reference.error||Math.abs(fit.area/reference.area-1)>.055)continue;
    if(!best||count<best.count||count===best.count&&fit.error<best.error){
     best={count,error:fit.error,geometry:structuredClone(mesh)};
    }
   }
   if(count<14&&best.count===count)break;
  }
  return best.geometry;
 }
 for(const group of partition(points,14,diameter)){
  const centre=mean(group);
  const start=attach(clamp(centre.y-(kind===0?.005:kind===1?.079:.128),.035,.962));
  const elbow=V.Lerp(start,centre,.54);
  elbow.y+=kind===0?-.018:.017;
  // Keep the upper forks thinner than the leader they leave.
  const limb=trunk*(.41-.24*centre.y);
  wood(start,elbow,limb,limb*.56);
  for(const tuft of partition(group,5,diameter)){
   const mid=mean(tuft),fork=V.Lerp(elbow,mid,broad?.53:.67);
   wood(elbow,fork,limb*.59,0);
   const leafGroups=partition(tuft,broad?9:7,diameter);
   const reach=Math.sqrt(tuft.reduce((sum,p)=>{
    const d=p.subtract(mid);
    return sum+d.x*d.x+d.y*d.y/(diameter*diameter)+d.z*d.z;
   },0)/tuft.length);
   for(const leaves of leafGroups){
    const tip=mean(leaves);
    const end=V.Lerp(mid,tip,broad?1.66:1.57);
    end.y=clamp(end.y,.018,1.01);
    // Small tuft interiors give way to wider hanging fans at exposed tips.
    // Keep all nine sprays anchored to their original fork.
    let width=clamp(reach*1.83,.108,.29);
    if(broad){
     const pendant=clamp(Math.hypot(tip.x-mid.x,tip.z-mid.z)/Math.max(.001,reach),0,1);
     end.y=Math.max(.018,end.y-.48*pendant*reach*diameter);
     width=clamp(reach*(1.54+.31*pendant),.08,.23);
    }
    const turn=.95*Math.sin(serial*2.39996323+variant);
    spray(fork,end,width,turn);
   }
  }
 }
 return mesh;
}
