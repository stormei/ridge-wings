import * as THREE from 'three';
export function smoothCanopyNormals(source){
 // The closed Blender shell carries smooth optical normals and separate rim
 // normals. Rebuilding/averaging these blends the rim into the optical wall.
 if(source.attributes.normal)return source.clone();
 const geometry=source.clone();geometry.computeVertexNormals();const positions=geometry.attributes.position,normals=geometry.attributes.normal,groups=new Map(),precision=100000;
 // FlightGear's canopy duplicates vertices at material/UV boundaries. Average
 // their normals by local position so the optical surface remains continuous
 // without welding vertices or disturbing instrument texture coordinates.
 for(let i=0;i<positions.count;i++){const key=`${Math.round(positions.getX(i)*precision)},${Math.round(positions.getY(i)*precision)},${Math.round(positions.getZ(i)*precision)}`;let group=groups.get(key);if(!group){group={indices:[],normal:new THREE.Vector3()};groups.set(key,group)}group.indices.push(i);group.normal.x+=normals.getX(i);group.normal.y+=normals.getY(i);group.normal.z+=normals.getZ(i)}
 for(const group of groups.values()){group.normal.normalize();for(const index of group.indices)normals.setXYZ(index,group.normal.x,group.normal.y,group.normal.z)}normals.needsUpdate=true;return geometry;
}
export function refineLs8Compass(model,renderer,cockpitCompassGlassMaterial){
 const compass=model.getObjectByName('FGI_COMPASS');if(!compass)return;
 compass.traverse(part=>{
  if(!part.isMesh)return;const name=part.name.toLowerCase();
  if(name.includes('compasscase')){
   // Retain the authored compass.png housing, window mask and lubber line.
   // The earlier replacement material discarded those details and turned the
   // carefully shaped C-2400 case into a featureless dark sphere.
   for(const material of (Array.isArray(part.material)?part.material:[part.material]))if(material){material.side=THREE.FrontSide;material.transparent=false;material.opacity=1;material.depthTest=true;material.depthWrite=true;material.color.set(0xffffff);material.metalness=0;material.roughness=.68;material.envMapIntensity=.2;material.normalMap=null;if(material.map){material.map.minFilter=THREE.LinearMipmapLinearFilter;material.map.magFilter=THREE.LinearFilter;material.map.generateMipmaps=true;material.map.anisotropy=renderer.capabilities.getMaxAnisotropy();material.map.needsUpdate=true}if(material.emissive){material.emissive.set(0x242727);material.emissiveMap=material.map;material.emissiveIntensity=.035}material.needsUpdate=true}
   part.renderOrder=0;
  }else if(name.includes('compassglass')){
   part.material=cockpitCompassGlassMaterial;part.renderOrder=4;
  }else if(name.includes('compassscale')){
   for(const material of (Array.isArray(part.material)?part.material:[part.material]))if(material){material.side=THREE.FrontSide;material.transparent=false;material.opacity=1;material.depthTest=true;material.depthWrite=true;material.color.set(0xffffff);material.metalness=0;material.roughness=.52;material.envMapIntensity=.12;material.emissive.set(0xffffff);material.emissiveMap=material.map;material.emissiveIntensity=.11;if(material.map){material.map.minFilter=THREE.LinearMipmapLinearFilter;material.map.magFilter=THREE.LinearFilter;material.map.generateMipmaps=true;material.map.anisotropy=renderer.capabilities.getMaxAnisotropy();material.map.needsUpdate=true}material.needsUpdate=true}
   part.renderOrder=0;
  }
 });
}
export function createAircraftStructuralSeams(){
const aircraftControlGapMaterial=new THREE.LineBasicMaterial({color:0x26343a,transparent:true,opacity:.38,depthTest:true,depthWrite:false,toneMapped:true});
const aircraftAirbrakeGapMaterial=new THREE.LineBasicMaterial({color:0x354148,transparent:true,opacity:.27,depthTest:true,depthWrite:false,toneMapped:true});
const aircraftCanopySealMaterial=new THREE.LineBasicMaterial({color:0x16252b,transparent:true,opacity:.68,depthTest:true,depthWrite:false,toneMapped:true});
// Narrow structural gaps belong in close-ups, not as dark wire outlines on a
// distant aircraft. The line geometry still follows its parent control surface.
for(const gapMaterial of[aircraftControlGapMaterial,aircraftAirbrakeGapMaterial]){
 gapMaterial.onBeforeCompile=shader=>{
  shader.vertexShader='varying float vGapDistance;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvGapDistance=length(mvPosition.xyz);');
  shader.fragmentShader='varying float vGapDistance;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a*=1.0-smoothstep(35.0,130.0,vGapDistance);\n#include <opaque_fragment>');
 };
 gapMaterial.customProgramCacheKey=()=> 'aircraft-close-gap-v1';
}
function addAircraftStructuralSeams(mesh){
 const identity=`${mesh.name} ${mesh.parent?.name??''}`;
 if(mesh.getObjectByName('AIRCRAFT_STRUCTURAL_SEAMS'))return;
 let material=null,threshold=34;
 if(/airbrake|speedbrake/i.test(identity)){material=aircraftAirbrakeGapMaterial;threshold=28}
 else if(/aileron|elevator|rudder/i.test(identity))material=aircraftControlGapMaterial;
 else if(/glass_front|glass_rear|glass.*surface/i.test(identity)){material=aircraftCanopySealMaterial;threshold=42}
 if(!material)return;
 const geometry=new THREE.EdgesGeometry(mesh.geometry,threshold);
 if(!geometry.getAttribute('position')?.count){geometry.dispose();return}
 const seams=new THREE.LineSegments(geometry,material);seams.name='AIRCRAFT_STRUCTURAL_SEAMS';seams.renderOrder=5;seams.scale.setScalar(material===aircraftControlGapMaterial?1.00065:1.00035);mesh.add(seams);
}
return addAircraftStructuralSeams;
}

