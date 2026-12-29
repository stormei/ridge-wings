import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightGeometry,FlightStream} from '../../aircraft/flight-geometry.js';
import {aircraftTransform,trimGeometry,trimPart,TrimBatch} from './trim-geometry.js';

// Weld only the area-weighted normal calculation. Keep every original UV,
// including lightmap seams, and split vertices at the 65-degree crease.
export function smoothDashboardRim(source){
 const p=source.attributes.position,order=source.index?.array??Array.from({length:p.count},(_,i)=>i);
 const buckets=new Map(),faces=[],keys=[];
 const read=i=>new Vector3(p.getX(i),p.getY(i),p.getZ(i));
 for(let i=0;i<order.length;i+=3){
  const a=read(order[i]),b=read(order[i+1]),c=read(order[i+2]);
  const weighted=Vector3.Cross(b.subtract(a),c.subtract(a));
  const face={weighted,unit:weighted.clone().normalize()};faces.push(face);
  for(const point of [a,b,c]){
   const key=point.asArray().map(x=>Math.round(x*1e5)).join(',');
   keys.push(key);
   if(!buckets.has(key))buckets.set(key,new Set());
   buckets.get(key).add(face);
  }
 }
 const normals=[],threshold=Math.cos(65*Math.PI/180),ids=new Map(),vertices=[],indices=[];
 for(let i=0;i<order.length;i++){
  const face=faces[Math.floor(i/3)],sum=new Vector3();
  for(const neighbor of buckets.get(keys[i]))if(neighbor.unit.dot(face.unit)>threshold)sum.addInPlace(neighbor.weighted);
  sum.normalize();
  const key=order[i]+'|'+sum.asArray().map(x=>Math.round(x*1e6)).join(',');
  if(!ids.has(key)){
   ids.set(key,vertices.length);vertices.push(order[i]);normals.push(sum.x,sum.y,sum.z);
  }
  indices.push(ids.get(key));
 }
 const fields={normal:new FlightStream(Float32Array.from(normals),3)};
 for(const [key,stream] of Object.entries(source.attributes)){
  if(key==='normal')continue;
  const {array,itemSize,normalized}=stream,out=new array.constructor(vertices.length*itemSize);
  for(let i=0;i<vertices.length;i++){
   const start=vertices[i]*itemSize;
   out.set(array.subarray(start,start+itemSize),i*itemSize);
  }
  fields[key]=new FlightStream(out,itemSize,normalized);
 }
 const Index=vertices.length>65535?Uint32Array:Uint16Array;
 const indexed=new FlightGeometry(fields,new FlightStream(Index.from(indices),1),{...source.userData});
 indexed.computeBoundingSphere();
 return indexed;
}

// Very shallow acrylic lenses: measured in fractions of a millimetre.
// Concentric tessellation produces curved optical normals without an extra
// render layer or changing the original instrument face/needle positions.
export function createInstrumentLens(radius,z,sag=.00028){
 const positions=[0,0,z+sag],normals=[0,0,1],uvs=[.5,.5],indices=[];
 const segments=64,rings=4;
 for(let ring=1;ring<=rings;ring++)for(let i=0;i<segments;i++){
  const angle=i/segments*Math.PI*2,r=radius*ring/rings,x=Math.cos(angle)*r,y=Math.sin(angle)*r;
  positions.push(x,y,z+sag*(1-r*r/(radius*radius)));
  const normal=new Vector3(2*sag*x/(radius*radius),2*sag*y/(radius*radius),1).normalize();
  normals.push(...normal.asArray());uvs.push(.5+x/(2*radius),.5+y/(2*radius));
 }
 for(let i=0;i<segments;i++)indices.push(0,1+i,1+(i+1)%segments);
 for(let ring=1;ring<rings;ring++)for(let i=0;i<segments;i++){
  const a=1+(ring-1)*segments+i,b=1+(ring-1)*segments+(i+1)%segments,c=a+segments,d=b+segments;
  indices.push(a,c,b,b,c,d);
 }
 const g=trimGeometry(positions,normals,uvs,indices);
 g.computeBoundingSphere();return g;
}

// Revolve the profile around the instrument axis. Every ring has its own
// smooth normal, including the two intermediate rings of each housing bevel.
function shell(profile,outline,caps){
 const positions=[],normals=[],uvs=[],indices=[];
 const count=outline.length;
 for(const [i,[radius,z,nr,nz]] of profile.entries()){
  for(const [j,[x,y,nx,ny]] of outline.entries()){
   positions.push(x+radius*nx,y+radius*ny,z);
   normals.push(nr*nx,nr*ny,nz);
   uvs.push(j/count,i/(profile.length-1));
   if(i){
    const a=(i-1)*count+j,b=(i-1)*count+(j+1)%count;
    indices.push(a,a+count,b,b,a+count,b+count);
   }
  }
 }
 if(caps)for(const [i,sign] of [[0,1],[profile.length-1,-1]]){
  const centre=positions.length/3;
  positions.push(0,0,profile[i][1]);normals.push(0,0,sign);uvs.push(.5,.5);
  for(let j=0;j<count;j++){
   const a=i*count+j,b=i*count+(j+1)%count;
   if(sign>0)indices.push(centre,a,b);else indices.push(centre,b,a);
  }
 }
 return trimGeometry(positions,normals,uvs,indices);
}

export function roundedCockpitHousing(width,height,depth){
 const bevel=.0006,r=.002,w=width/2-bevel,h=height/2-bevel;
 const outline=[];
 for(const [sx,sy] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
  const horizontal=sx===sy;
  for(let i=0;i<=4;i++){
   const t=horizontal?i/4:1-i/4;
   const d=Math.hypot(1-t,t);
   outline.push([sx*(w-r*t*t),sy*(h-r*(1-t)**2),sx*(1-t)/d,sy*t/d]);
  }
 }
 const profile=[];
 for(const sign of [1,-1])for(const i of [0,1,2]){
  const a=(sign===1?i:2-i)*Math.PI/4;
  profile.push([bevel*Math.sin(a),sign*(depth/2-bevel+bevel*Math.cos(a)),Math.sin(a),sign*Math.cos(a)]);
 }
 return shell(profile,outline,true);
}

function bezelLip(inner,outer,z){
 const profile=[[inner,z,-1,0],[inner+.00025,z+.0005,-Math.SQRT1_2,Math.SQRT1_2],
  [outer-.0003,z+.0005,Math.SQRT1_2,Math.SQRT1_2],[outer,z,1,0],[outer,z-.00035,1,0]];
 const outline=Array.from({length:64},(_,i)=>[0,0,Math.cos(i*Math.PI/32),Math.sin(i*Math.PI/32)]);
 return shell(profile,outline,false);
}

export function createCockpitModelDetails(model,{glass,reflection=null}={}){
 const geometryEntries=[],added=[],paintParts=new TrimBatch();
 model.updateMatrixWorld(true);
 const find=name=>model.getObjectByName(name)??model.getObjectByName(name.replaceAll('.',''));
 for(const name of ['panel.1','panel.2']){
  const mesh=find(name);if(mesh?.isMesh)geometryEntries.push({mesh,original:mesh.geometry,finished:smoothDashboardRim(mesh.geometry),rimAo:name==='panel.2'?mesh.material.aoMapIntensity:undefined});
 }
 for(const [name,r,z]of [['FGI_ASI_asi.glass',.03729,.00196],['FGI_ALT_alt.glass',.02437,-.001]]){
  const mesh=find(name);if(!mesh?.isMesh)continue;
  geometryEntries.push({mesh,original:mesh.geometry,finished:createInstrumentLens(r,z)});
 }
 // Reuse the disabled duplicate variometer face as its glass carrier. Its
 // authored atlas is retained for OFF; the printed face underneath stays put.
 const varioGlass=find('FGI_VARIO_vario.face2');
 if(varioGlass?.isMesh&&glass){
  geometryEntries.push({mesh:varioGlass,original:varioGlass.geometry,finished:createInstrumentLens(.0375,.00255,.00022),material:varioGlass.material,visible:varioGlass.visible,order:varioGlass.renderOrder,shadow:varioGlass.userData.foregroundCastsShadow});
 }
 const housing=find('LS8_SoaringComputer_Housing');
 if(housing?.isMesh){housing.geometry.computeBoundingBox();const {min,max}=housing.geometry.boundingBox,size=new Vector3(max.x-min.x,max.y-min.y,max.z-min.z);geometryEntries.push({mesh:housing,original:housing.geometry,finished:roundedCockpitHousing(size.x,size.y,size.z)});}
 for(const [parentName,inner,outer,z]of [['FGI_ALT',.0245,.0281,.002],['FGI_VARIO',.03785,.0391,.0026]]){
  const parent=find(parentName);if(!parent)continue;
  const g=bezelLip(inner,outer,z);paintParts.append(g,aircraftTransform(parent,model));g.dispose();
 }
 if(paintParts.indices.length){
  added.push(trimPart(model,'LS8_Cockpit_BezelLips',paintParts.geometry(),0x252625,
   {roughness:.46,envMap:reflection,envMapIntensity:.4,side:Mesh.DOUBLESIDE}));
 }
 let enabled=null;
 return {
  setEnabled(value){
   if(value===enabled)return;enabled=value;
   for(const e of geometryEntries){e.mesh.geometry=value?e.finished:e.original;if(e.rimAo!==undefined)e.mesh.material.aoMapIntensity=value?.12:e.rimAo;if(e.material){e.mesh.material=value?glass:e.material;e.mesh.visible=value?true:e.visible;e.mesh.renderOrder=value?4:e.order;e.mesh.userData.foregroundCastsShadow=value?false:e.shadow;}}
   for(const mesh of added)mesh.visible=value;
  },
  dispose(){
   for(const e of geometryEntries){e.mesh.geometry=e.original;if(e.rimAo!==undefined)e.mesh.material.aoMapIntensity=e.rimAo;if(e.material){e.mesh.material=e.material;e.mesh.visible=e.visible;e.mesh.renderOrder=e.order;e.mesh.userData.foregroundCastsShadow=e.shadow;}e.finished.dispose();}
   for(const mesh of added){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
  },
 };
}
