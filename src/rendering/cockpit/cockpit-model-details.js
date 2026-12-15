import * as THREE from 'three';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

// Area-weighted normals avoid the tiny bevel triangles overpowering the large
// curved shell faces. Weld only coincident positions, not UV/AO seams. Only
// normals change: instrument apertures and the original rim stay put.
export function smoothDashboardRim(source){
 const smooth=source.index?source.toNonIndexed():source.clone(),p=smooth.attributes.position;
 const buckets=new Map(),faces=[],keys=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
 for(let i=0;i<p.count;i+=3){
  a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);
  const weighted=new THREE.Vector3().subVectors(b,a).cross(new THREE.Vector3().subVectors(c,a));
  const face={weighted,unit:weighted.clone().normalize()};faces.push(face);
  for(let j=0;j<3;j++){
   const v=i+j,key=[p.getX(v),p.getY(v),p.getZ(v)].map(x=>Math.round(x*1e5)).join(',');keys[v]=key;
   if(!buckets.has(key))buckets.set(key,new Set());buckets.get(key).add(face);
  }
 }
 const normals=new Float32Array(p.count*3),threshold=Math.cos(THREE.MathUtils.degToRad(65));
 for(let i=0;i<p.count;i++){
  const face=faces[Math.floor(i/3)],sum=new THREE.Vector3();
  for(const neighbor of buckets.get(keys[i]))if(neighbor.unit.dot(face.unit)>threshold)sum.add(neighbor.weighted);
  sum.normalize().toArray(normals,i*3);
 }
 smooth.setAttribute('normal',new THREE.BufferAttribute(normals,3));
 const indexed=mergeVertices(smooth,1e-6);smooth.dispose();
 indexed.computeBoundingBox();indexed.computeBoundingSphere();return indexed;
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
  const normal=new THREE.Vector3(2*sag*x/(radius*radius),2*sag*y/(radius*radius),1).normalize();
  normals.push(...normal.toArray());uvs.push(.5+x/(2*radius),.5+y/(2*radius));
 }
 for(let i=0;i<segments;i++)indices.push(0,1+i,1+(i+1)%segments);
 for(let ring=1;ring<rings;ring++)for(let i=0;i<segments;i++){
  const a=1+(ring-1)*segments+i,b=1+(ring-1)*segments+(i+1)%segments,c=a+segments,d=b+segments;
  indices.push(a,c,b,b,c,d);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeBoundingSphere();return g;
}

export function roundedCockpitHousing(width,height,depth){
 const bevel=.0006,r=.002,w=width/2-bevel,h=height/2-bevel;
 const shape=new THREE.Shape();shape.moveTo(-w+r,-h);shape.lineTo(w-r,-h);shape.quadraticCurveTo(w,-h,w,-h+r);
 shape.lineTo(w,h-r);shape.quadraticCurveTo(w,h,w-r,h);shape.lineTo(-w+r,h);shape.quadraticCurveTo(-w,h,-w,h-r);
 shape.lineTo(-w,-h+r);shape.quadraticCurveTo(-w,-h,-w+r,-h);
 const g=new THREE.ExtrudeGeometry(shape,{depth:depth-2*bevel,steps:1,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:4});g.translate(0,0,-depth/2+bevel);return g;
}

function bezelLip(inner,outer,z){
 const profile=[new THREE.Vector2(inner,z),new THREE.Vector2(inner+.00025,z+.0005),new THREE.Vector2(outer-.0003,z+.0005),new THREE.Vector2(outer,z),new THREE.Vector2(outer,z-.00035)];
 const g=new THREE.LatheGeometry(profile,64);g.rotateX(Math.PI/2);return g;
}

export function createCockpitModelDetails(model,{glass,reflection=null}={}){
 const geometryEntries=[],added=[],paintParts=[];
 model.updateMatrixWorld(true);const modelInverse=model.matrixWorld.clone().invert();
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
 if(housing?.isMesh){housing.geometry.computeBoundingBox();const size=housing.geometry.boundingBox.getSize(new THREE.Vector3());geometryEntries.push({mesh:housing,original:housing.geometry,finished:roundedCockpitHousing(size.x,size.y,size.z)});}
 for(const [parentName,inner,outer,z]of [['FGI_ALT',.0245,.0281,.002],['FGI_VARIO',.03785,.0391,.0026]]){
  const parent=find(parentName);if(!parent)continue;
  const g=bezelLip(inner,outer,z);g.applyMatrix4(modelInverse.clone().multiply(parent.matrixWorld));paintParts.push(g);
 }
 if(paintParts.length){
  const geometry=mergeGeometries(paintParts);for(const g of paintParts)g.dispose();
  const material=new THREE.MeshStandardMaterial({color:0x252625,roughness:.46,metalness:0,envMap:reflection,envMapIntensity:.4,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);mesh.name='LS8_Cockpit_BezelLips';mesh.receiveShadow=true;mesh.userData.foregroundCastsShadow=true;model.add(mesh);added.push(mesh);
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
   for(const mesh of added){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();}
  },
 };
}
