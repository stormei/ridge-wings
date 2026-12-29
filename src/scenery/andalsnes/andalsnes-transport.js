import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {groundGeometry,GroundPart,groundStyle,linear,smoothstep} from '../airfield/ground.js';
import {buildingBox} from '../building-finish.js';
import {transportRoot,instances,place,publish} from '../transport.js';

const up=new Vector3(0,1,0);
const footways=new Set(['cycleway','footway','path','via_ferrata','steps']);

export function createTownTransport(scene,site,height,data,asset){
 const root=transportRoot('Åndalsnes bridges and Romsdalsgondolen',scene);
 const eastScale=111320*Math.cos(site.lat*Math.PI/180);
 function ground([lon,lat]){
  const x=(lon-site.lon)*eastScale,z=(site.lat-lat)*111320,y=height(x,z);
  return Number.isFinite(y)?new Vector3(x,y,z):null;
 }
 const unit=buildingBox(),metal=groundStyle({roughness:.73});
 const batches=[];
 function beam(a,b,width,thickness,colour){
  const axis=b.subtract(a);
  if(axis.length()<.001)return;
  const forward=axis.normalizeToNew(),right=Vector3.Cross(up,forward);
  if(right.lengthSquared()<1e-8)right.set(1,0,0);else right.normalize();
  const matrix=Matrix.Identity(),vertical=Vector3.Cross(forward,right);
  Matrix.FromXYZAxesToRef(right.scale(width),vertical.scale(thickness),axis,matrix);
  matrix.setTranslation(Vector3.Center(a,b));
  batches.push([matrix,linear(colour)]);
 }
 function lifted(p,y){return p.add(up.scale(y));}
 function bridge(w){
  const p=w.p.map(ground);if(p.some(v=>!v))return false;
  const rail=w.kind==='rail',foot=footways.has(w.kind),wood=w.structure==='boardwalk';
  const width=w.width||(rail?4.3:foot?(w.kind==='cycleway'?3:1.6):Number(w.lanes)===1?4.1:w.kind==='track'?3.3:7);
  const lengths=[0];for(let i=1;i<p.length;i++)lengths.push(lengths[i-1]+Math.hypot(p[i].x-p[i-1].x,p[i].z-p[i-1].z));
  const length=lengths.at(-1);if(length<.2)return true;
  const rise=w.structure==='boardwalk'?.35:Math.min(3.8,length*.034);
  function deck(d){
   let i=1;while(i<p.length-1&&lengths[i]<d)i++;
   const t=(d-lengths[i-1])/Math.max(.001,lengths[i]-lengths[i-1]);
   const v=Vector3.Lerp(p[i-1],p[i],t);
   if(!wood)v.y=Lerp(p[0].y,p.at(-1).y,d/length);
   v.y+=.28+4*rise*(d/length)*(1-d/length);return v;
  }
  const steps=Math.ceil(length/(w.structure==='truss'?5:7));
  const distances=[...new Set([...lengths,...Array.from({length:steps},(_,i)=>i*length/steps)])].sort((a,b)=>a-b);
  const piers=Math.max(1,Math.ceil(length/36));
  for(let i=1;i<piers&&!wood&&w.kind!=='via_ferrata';i++){
   const v=deck(length*i/piers),bottom=height(v.x,v.z);
   if(Number.isFinite(bottom)&&bottom<v.y-.65)beam(lifted(v,bottom-v.y-.5),lifted(v,-.5),width*.64,1.2,0x88877c);
  }
  for(let i=1;i<distances.length;i++){
   const a=deck(distances[i-1]),b=deck(distances[i]);
   const side=new Vector3(b.z-a.z,0,a.x-b.x).normalize();
   const thickness=foot?.2:rail?.65:.8;
   beam(lifted(a,-thickness/2),lifted(b,-thickness/2),width,thickness,wood?0x88785e:rail?0x655d50:foot?0x86837a:0x515558);
   for(const sign of [-1,1]){
    const left=a.add(side.scale(sign*(width/2-.10))),right=b.add(side.scale(sign*(width/2-.10)));
    const h=w.structure==='truss'?4.1:1.08;
    beam(left,lifted(left,h),.11,.11,0x707577);
    beam(lifted(left,h),lifted(right,h),.13,.11,0x84898b);
    if(w.structure==='truss')beam(i%2?left:lifted(left,h),i%2?lifted(right,h):right,.21,.20,0x636c67);
    if(rail)beam(lifted(a,.08).add(side.scale(sign*.7175)),lifted(b,.08).add(side.scale(sign*.7175)),.09,.14,0x999a95);
   }
  }
  return true;
 }
 let cabins=[],cablePoint;
 const coords=[],colours=[];
 const palette=[0x242729,0xaeb2af,0x354e59,0x929897].map(c=>linear(c));
 for(const [a,b,c,finish] of asset.triangles)for(const i of [a,b,c]){
  coords.push(...asset.vertices[i]);palette[finish].toArray(colours,colours.length);
 }
 const cabinGeometry=groundGeometry(coords,{colors:colours});
 const cabinMat=groundStyle({vertexColors:true,roughness:.32,metalness:.24});
 function gondola(){
  const anchors=data.gondola.map(([lon,lat],i)=>data.gondolaGroundMsl
   ?new Vector3((lon-site.lon)*eastScale,data.gondolaGroundMsl[i]-site.elevationM,(site.lat-lat)*111320)
   :ground([lon,lat]));
  if(anchors.some(v=>!v))return false;
  const [bottom,tower,top]=anchors,side=new Vector3(top.z-bottom.z,0,bottom.x-top.x).normalize();
  const spans=[Vector3.Distance(bottom,tower),Vector3.Distance(tower,top)],total=spans[0]+spans[1];
  const base=tower.clone();bottom.y+=8;tower.y+=28;top.y+=8;
  for(const sign of [-1,1])beam(base.add(side.scale(sign*3)),tower.add(side.scale(sign*1.6)),.75,.85,0x747c7c);
  beam(tower.add(side.scale(-5)),tower.add(side.scale(5)),1.1,.85,0x686d6b);
  cablePoint=(distance,lane)=>{
   const segment=distance>spans[0]?1:0,u=(distance-(segment?spans[0]:0))/spans[segment];
   const point=Vector3.Lerp(anchors[segment],anchors[segment+1],u).add(side.scale(lane));
   point.y-=4*u*(1-u)*spans[segment]*.022;return point;
  };
  for(const sign of [-1,1]){
   const lane=sign*3.5;
   for(let seg=0;seg<2;seg++){
    const start=seg?spans[0]:0,count=Math.ceil(spans[seg]/30);
    for(let i=0;i<count;i++)beam(cablePoint(start+i/count*spans[seg],lane),cablePoint(start+(i+1)/count*spans[seg],lane),.095,.095,0x444b4e);
   }
   const car=new GroundPart(cabinGeometry,cabinMat);car.name='Romsdalsgondolen';car.rotation.y=Math.atan2(top.x-bottom.x,top.z-bottom.z);
   root.add(car);cabins.push({car,lane,total});
  }
  return true;
 }
 let disposed=false,pending=data.bridges.slice(),next=0;
 function update(time){
  if(disposed)return;
  if(time>=next&&(pending.length||!cabins.length)){
   next=time+3;pending=pending.filter(w=>!bridge(w));if(!cabins.length)gondola();
   if(batches.length){
    const mesh=instances(root,'Åndalsnes spans and cables',unit,metal,batches.length,true,false);
    batches.forEach(([matrix,colour],i)=>place(mesh,i,matrix,colour));
    publish(mesh,batches.length);
    batches.length=0;
   }
  }
  const phase=((time+115)%960)/480,progress=smoothstep(phase<1?phase:2-phase,.025,.975);
  for(const {car,lane,total} of cabins)car.position.copyFrom(cablePoint(total*(lane<0?progress:1-progress),lane));
 }
 return {update,dispose(){disposed=true;root.dispose();cabins=[];pending=[];}};
}
