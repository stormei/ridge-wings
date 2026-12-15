import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {landmarkMaterial,metricTextureUV} from './landmark-materials.js';
import {removeUpwardCaps} from './landmark-geometry.js';

// Original geometry informed by Aug 2024 Street View and published photographs.
// Dimensions/details are visual approximations; the mapped perimeter stays fixed.
export function buildBrunvoll(building,frame){
 const headquarters=building.id===182591186,p=frame.points;
 const axis=(headquarters?p[7].clone().sub(p[0]):p[36].clone().sub(p[51])).normalize();
 const cross=new THREE.Vector2(-axis.y,axis.x);
 const local=p.map(v=>new THREE.Vector2(v.dot(axis),v.dot(cross)));
 const bounds=new THREE.Box2().setFromPoints(local),lo=bounds.min,hi=bounds.max;
 const root=new THREE.Group();root.name=building.name;
 root.rotation.y=Math.atan2(-axis.y,axis.x);
 const materials=[landmarkMaterial(headquarters?0xdededa:0xaaa79d),
  new THREE.MeshStandardMaterial({color:0x405967,roughness:.23,metalness:.3}),
  landmarkMaterial(0x414548,'metal'),new THREE.MeshStandardMaterial({color:0xa9afb0,roughness:.48,metalness:.4}),
  landmarkMaterial(0xd2d3ce),new THREE.MeshStandardMaterial({color:0x2c5180,roughness:.6}),
  landmarkMaterial(0x70767a,'metal'),landmarkMaterial(0x535b60)];
 const parts=materials.map(()=>[]);
 function add(g,m,x=0,y=0,z=0,yaw=0){g.rotateY(yaw);g.translate(x,y,z);parts[m].push(g);}
 const box=(w,h,d,x,y,z,m=0,yaw=0)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z,yaw);
 function slab(poly,y,h,m){if(poly.length<3)return;const s=new THREE.Shape(poly.map(v=>new THREE.Vector2(v.x,-v.y)));let g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);if(!headquarters&&y===0)g=removeUpwardCaps(g);add(g,m,0,y);}
 function clip(poly,z,above){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],ai=above?a.y>=z:a.y<=z,bi=above?b.y>=z:b.y<=z;if(ai)out.push(a.clone());if(ai!==bi)out.push(a.clone().lerp(b,(z-a.y)/(b.y-a.y)));}return out;}
 function edges(poly,fn){poly.forEach((a,i)=>{const b=poly[(i+1)%poly.length],d=b.clone().sub(a),len=d.length();if(len<3)return;d.divideScalar(len);let n=new THREE.Vector2(-d.y,d.x),q=a.clone().add(b).multiplyScalar(.5);if(n.dot(q)<0)n.negate();fn(a,d,n,len,Math.atan2(-d.y,d.x));});}
 function panes(x,z,w,h,y,yaw=0){
  box(w,h,.12,x,y,z,1,yaw);
  const dx=Math.cos(yaw),dz=-Math.sin(yaw);
  for(let t=-w/2;t<=w/2+.01;t+=1.8)box(.07,h+.08,.18,x+dx*t,y,z+dz*t,3,yaw);
  for(const yy of [-h/2,0,h/2])box(w,.075,.18,x,y+yy,z,3,yaw);
 }
 if(headquarters){
  const front=hi.y,back=lo.y,w=hi.x-lo.x,c=(hi.x+lo.x)/2,depth=hi.y-lo.y;
  slab(local,0,4.2,4);slab(local,4.2,.18,6);
  // Upper wings are recessed around an open south-facing terrace.
  const wing=11.5,upper=7.3,cy=4.5+upper/2;
  for(const x of [lo.x+wing/2,hi.x-wing/2]){
   box(wing,upper,depth,x,cy,(front+back)/2);
   box(wing-.5,.18,depth-.5,x,11.83,(front+back)/2,2);
   panes(x,front+.08,wing-2,5.45,8.05);
   const inner=x<c?x+wing/2+.08:x-wing/2-.08;
   panes(inner,(front+back)/2,depth-3,5.4,8.05,Math.PI/2);
  }
  const rearDepth=depth-22;
  box(w-2*wing,upper,rearDepth,c,cy,back+rearDepth/2);
  box(w-2*wing-.4,.18,rearDepth-.4,c,11.83,back+rearDepth/2,2);
  panes(c,front-21.92,w-2*wing-1,5.4,8.05);
  box(10,6.9,4,c,8.05,front-21,1);
  // Central glazed rotunda set behind the terrace edge, with metal mullions.
  const radius=8.8,rz=front-12;
  add(new THREE.CylinderGeometry(radius,radius,6.9,48),1,c,8.05,rz);
  add(new THREE.CylinderGeometry(radius+.25,radius+.25,.22,48),3,c,11.61,rz);
  add(new THREE.CylinderGeometry(radius-.2,radius-.2,.08,48),2,c,11.76,rz);
  for(let i=0;i<40;i++){const a=i*Math.PI/20;box(.075,6.95,.075,c+Math.cos(a)*(radius+.04),8.05,rz+Math.sin(a)*(radius+.04),3);}
  for(const y of [4.62,8,11.45]){const g=new THREE.TorusGeometry(radius+.05,.045,4,48);g.rotateX(Math.PI/2);add(g,3,c,y,rz);}
  box(w,.5,.5,c,4.3,front+.12,0);
  // Terrace rail and small recessed ground-floor bays.
  for(let x=lo.x+wing;x<hi.x-wing;x+=2.4)box(.06,1.05,.06,x,4.98,front-.25,3);
  box(w-2*wing,.06,.08,c,5.52,front-.25,3);
  for(let x=lo.x+2;x<hi.x-2;x+=4.8){panes(x,front+.06,3.5,2.1,2.3);box(.3,3.8,.5,x+2.05,1.9,front+.1,4);}
  // Rear and outer side openings remain restrained; unobserved details omitted.
  edges(local,(a,d,n,len,yaw)=>{if(n.y>.6)return;for(let t=2;t<len-2;t+=4){const q=a.clone().addScaledVector(d,t).addScaledVector(n,.08);box(2.4,1.8,.1,q.x,2.2,q.y,1,yaw);}});
 }else{
  slab(local,0,10,0);
  const split=lo.y+(hi.y-lo.y)*.46;
  slab(clip(local,split,false),10,.2,2);slab(clip(local,split,true),10,.2,6);
  // Panel divisions, dark clerestory and base window bands on the hall.
  edges(local,(a,d,n,len,yaw)=>{
   for(let t=1.5;t<len-1;t+=5.8){const q=a.clone().addScaledVector(d,t).addScaledVector(n,.09);
    box(.11,8.8,.14,q.x,4.8,q.y,7,yaw);
    box(Math.min(5.3,len-t),.85,.14,q.x,8.65,q.y,1,yaw);
    box(3.3,.85,.14,q.x,1.2,q.y,1,yaw);
   }
   const q=a.clone().addScaledVector(d,len/2).addScaledVector(n,.09);
   for(const y of [3.1,5.8,9.3])box(len,.07,.12,q.x,y,q.y,7,yaw);
  });
  // Rooflights are clipped to the real footprint, leaving clear perimeter lanes.
  const inside=(x,z)=>{let yes=false;for(let i=0,j=local.length-1;i<local.length;j=i++){
   const a=local[i],b=local[j];if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x)yes=!yes;}return yes;};
  for(let x=lo.x+10;x<hi.x-8;x+=14)for(let z=lo.y+12;z<hi.y-8;z+=19){
   if(![-2,2].every(u=>[-2,2].every(v=>inside(x+u,z+v))))continue;
   box(2.5,.22,1.4,x,10.32,z,4);
  }
  // Road-facing lower office strip: pale panels, blue end and square windows.
  const a=local[51],b=local[36],d=b.clone().sub(a).normalize(),yaw=Math.atan2(-d.y,d.x);
  const n=new THREE.Vector2(d.y,-d.x),q=a.clone().lerp(b,.52).addScaledVector(n,.35);
  box(38,5.1,1.2,q.x,2.55,q.y,4,yaw);
  for(let t=-16;t<=16;t+=4){const v=q.clone().addScaledVector(d,t).addScaledVector(n,.68);box(1.55,1.45,.14,v.x,3.5,v.y,1,yaw);box(1.55,1.25,.14,v.x,1.1,v.y,1,yaw);}
  const end=q.clone().addScaledVector(d,-18).addScaledVector(n,.7);box(2.4,5.1,.15,end.x,2.55,end.y,5,yaw);
 }
 parts.forEach((batch,i)=>{if(!batch.length){materials[i].userData.ownedTexture?.dispose();materials[i].dispose();return;}
  const flat=batch.map(g=>g.index?g.toNonIndexed():g),g=mergeGeometries(flat);
  if(materials[i].map)metricTextureUV(g);const mesh=new THREE.Mesh(g,materials[i]);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  new Set([...batch,...flat]).forEach(g=>g.dispose());
 });
 return root;
}
