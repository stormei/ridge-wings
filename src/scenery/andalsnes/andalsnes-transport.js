import * as T from 'three';

const up=new T.Vector3(0,1,0);
const footways=new Set(['cycleway','footway','path','via_ferrata','steps']);

export function createTownTransport(scene,site,height,data,asset){
 const root=new T.Group();root.name='Åndalsnes bridges and Romsdalsgondolen';scene.add(root);
 const eastScale=111320*Math.cos(site.lat*Math.PI/180);
 function ground([lon,lat]){
  const x=(lon-site.lon)*eastScale,z=(site.lat-lat)*111320,y=height(x,z);
  return Number.isFinite(y)?new T.Vector3(x,y,z):null;
 }
 const unit=new T.BoxGeometry(),metal=new T.MeshStandardMaterial({roughness:.73});
 const batches=[],axis=new T.Vector3(),quaternion=new T.Quaternion(),scale=new T.Vector3();
 function beam(a,b,width,thickness,colour){
  axis.subVectors(b,a);
  const length=axis.length();if(length<.001)return;
  const forward=axis.normalize(),right=new T.Vector3().crossVectors(up,forward);
  if(right.lengthSq()<1e-8)right.set(1,0,0);else right.normalize();
  quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,new T.Vector3().crossVectors(forward,right),forward));
  batches.push([new T.Matrix4().compose(a.clone().lerp(b,.5),quaternion,scale.set(width,thickness,length)),colour]);
 }
 function lifted(p,y){return p.clone().addScaledVector(up,y);}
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
   const v=p[i-1].clone().lerp(p[i],t);
   if(!wood)v.y=T.MathUtils.lerp(p[0].y,p.at(-1).y,d/length);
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
   const side=new T.Vector3(b.z-a.z,0,a.x-b.x).normalize();
   const thickness=foot?.2:rail?.65:.8;
   beam(lifted(a,-thickness/2),lifted(b,-thickness/2),width,thickness,wood?0x88785e:rail?0x655d50:foot?0x86837a:0x515558);
   for(const sign of [-1,1]){
    const left=a.clone().addScaledVector(side,sign*(width/2-.10)),right=b.clone().addScaledVector(side,sign*(width/2-.10));
    const h=w.structure==='truss'?4.1:1.08;
    beam(left,lifted(left,h),.11,.11,0x707577);
    beam(lifted(left,h),lifted(right,h),.13,.11,0x84898b);
    if(w.structure==='truss')beam(i%2?left:lifted(left,h),i%2?lifted(right,h):right,.21,.20,0x636c67);
    if(rail)beam(lifted(a,.08).addScaledVector(side,sign*.7175),lifted(b,.08).addScaledVector(side,sign*.7175),.09,.14,0x999a95);
   }
  }
  return true;
 }
 let cabins=[],cablePoint;
 const cabinGeometry=new T.BufferGeometry(),coords=[],colours=[];
 const palette=[0x242729,0xaeb2af,0x354e59,0x929897].map(c=>new T.Color(c));
 for(const [a,b,c,finish] of asset.triangles)for(const i of [a,b,c]){
  coords.push(...asset.vertices[i]);colours.push(...palette[finish].toArray());
 }
 cabinGeometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
 cabinGeometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));cabinGeometry.computeVertexNormals();
 const cabinMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.24});
 function gondola(){
  const anchors=data.gondola.map(([lon,lat],i)=>data.gondolaGroundMsl
   ?new T.Vector3((lon-site.lon)*eastScale,data.gondolaGroundMsl[i]-site.elevationM,(site.lat-lat)*111320)
   :ground([lon,lat]));
  if(anchors.some(v=>!v))return false;
  const [bottom,tower,top]=anchors,side=new T.Vector3(top.z-bottom.z,0,bottom.x-top.x).normalize();
  const spans=[bottom.distanceTo(tower),tower.distanceTo(top)],total=spans[0]+spans[1];
  const base=tower.clone();bottom.y+=8;tower.y+=28;top.y+=8;
  for(const sign of [-1,1])beam(base.clone().addScaledVector(side,sign*3),tower.clone().addScaledVector(side,sign*1.6),.75,.85,0x747c7c);
  beam(tower.clone().addScaledVector(side,-5),tower.clone().addScaledVector(side,5),1.1,.85,0x686d6b);
  cablePoint=(distance,lane)=>{
   const segment=distance>spans[0]?1:0,u=(distance-(segment?spans[0]:0))/spans[segment];
   const point=anchors[segment].clone().lerp(anchors[segment+1],u).addScaledVector(side,lane);
   point.y-=4*u*(1-u)*spans[segment]*.022;return point;
  };
  for(const sign of [-1,1]){
   const lane=sign*3.5;
   for(let seg=0;seg<2;seg++){
    const start=seg?spans[0]:0,count=Math.ceil(spans[seg]/30);
    for(let i=0;i<count;i++)beam(cablePoint(start+i/count*spans[seg],lane),cablePoint(start+(i+1)/count*spans[seg],lane),.095,.095,0x444b4e);
   }
   const car=new T.Mesh(cabinGeometry,cabinMat);car.rotation.y=Math.atan2(top.x-bottom.x,top.z-bottom.z);
   root.add(car);cabins.push({car,lane,total});
  }
  return true;
 }
 let pending=data.bridges.slice(),next=0;
 function update(time){
  if(time>=next&&(pending.length||!cabins.length)){
   next=time+3;pending=pending.filter(w=>!bridge(w));if(!cabins.length)gondola();
   if(batches.length){
    const mesh=new T.InstancedMesh(unit,metal,batches.length);
    batches.forEach(([matrix,colour],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(colour));});
    root.add(mesh);batches.length=0;
   }
  }
  const phase=((time+115)%960)/480,progress=T.MathUtils.smoothstep(phase<1?phase:2-phase,.025,.975);
  for(const {car,lane,total} of cabins)car.position.copy(cablePoint(total*(lane<0?progress:1-progress),lane));
 }
 return {update,dispose(){root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});scene.remove(root);unit.dispose();metal.dispose();cabinGeometry.dispose();cabinMat.dispose();}};
}
