import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {FlightMaterial} from './gltf-materials.js';
import {FlightPart} from './flight-part.js';
import {FlightGeometry,FlightStream} from './flight-geometry.js';

export function refreshAircraftNormals(geometry,reuse=false){
 const p=geometry.attributes.position;
 const indices=geometry.index?.array??Uint32Array.from({length:p.count},(_,i)=>i);
 const stream=reuse&&geometry.attributes.normal;
 const normals=stream?.array??new Float32Array(p.count*3);
 VertexData.ComputeNormals(p.array,indices,normals,{useRightHandedSystem:true});
 if(stream)stream.needsUpdate=true;else geometry.setAttribute('normal',new FlightStream(normals,3));
}

export function smoothCanopyNormals(source){
 // The closed Blender shell carries smooth optical normals and separate rim
 // normals. Rebuilding/averaging these blends the rim into the optical wall.
 if(source.attributes.normal)return source.clone();
 const geometry=source.clone();refreshAircraftNormals(geometry);const positions=geometry.attributes.position,normals=geometry.attributes.normal,groups=new Map(),precision=100000;
 // FlightGear's canopy duplicates vertices at material/UV boundaries. Average
 // their normals by local position so the optical surface remains continuous
 // without welding vertices or disturbing instrument texture coordinates.
 for(let i=0;i<positions.count;i++){const key=`${Math.round(positions.getX(i)*precision)},${Math.round(positions.getY(i)*precision)},${Math.round(positions.getZ(i)*precision)}`;let group=groups.get(key);if(!group){group={indices:[],normal:new Vector3()};groups.set(key,group)}group.indices.push(i);group.normal.x+=normals.getX(i);group.normal.y+=normals.getY(i);group.normal.z+=normals.getZ(i)}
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
   for(const material of (Array.isArray(part.material)?part.material:[part.material]))if(material){material.side=Mesh.FRONTSIDE;material.transparent=false;material.opacity=1;material.depthTest=true;material.depthWrite=true;material.color.set(1,1,1);material.metalness=0;material.roughness=.68;material.envMapIntensity=.2;material.normalMap=null;if(material.map){material.map.samplingMode=Texture.TRILINEAR_SAMPLINGMODE;material.map.generateMipmaps=true;material.map.anisotropy=renderer.capabilities.getMaxAnisotropy();material.map.needsUpdate=true}if(material.emissive){material.emissive=Color3.FromHexString('#242727').toLinearSpace(true);material.emissiveMap=material.map;material.emissiveIntensity=.035}material.needsUpdate=true}
   part.renderOrder=0;
  }else if(name.includes('compassglass')){
   part.material=cockpitCompassGlassMaterial;part.renderOrder=4;
  }else if(name.includes('compassscale')){
   for(const material of (Array.isArray(part.material)?part.material:[part.material]))if(material){material.side=Mesh.FRONTSIDE;material.transparent=false;material.opacity=1;material.depthTest=true;material.depthWrite=true;material.color.set(1,1,1);material.metalness=0;material.roughness=.52;material.envMapIntensity=.12;material.emissive.set(1,1,1);material.emissiveMap=material.map;material.emissiveIntensity=.11;if(material.map){material.map.samplingMode=Texture.TRILINEAR_SAMPLINGMODE;material.map.generateMipmaps=true;material.map.anisotropy=renderer.capabilities.getMaxAnisotropy();material.map.needsUpdate=true}material.needsUpdate=true}
   part.renderOrder=0;
  }
 });
}
// Join matching positions across duplicated UV seams. Shared edges only
// appear when the bend between adjacent faces exceeds the part threshold.
function seamGeometry(geometry,threshold){
 const positions=geometry.attributes.position,indices=geometry.index;
 const points=[],edges=new Map(),vertices=[];
 const limit=Math.cos(threshold*Math.PI/180);
 for(let i=0;i<positions.count;i++){
  const point=new Vector3(positions.getX(i),positions.getY(i),positions.getZ(i));
  const key=point.asArray().map(x=>Math.round(x*1e4)).join(',');
  vertices.push({point,key});
 }
 const emit=(a,b)=>points.push(a.x,a.y,a.z,b.x,b.y,b.z);
 for(let i=0;i<(indices?.count??positions.count);i+=3){
  const face=[0,1,2].map(k=>vertices[indices?indices.getX(i+k):i+k]);
  if(new Set(face.map(v=>v.key)).size<3)continue;
  const [a,b,c]=face.map(v=>v.point);
  const normal=Vector3.Cross(b.subtract(a),c.subtract(a)).normalize();
  for(let j=0;j<3;j++){
   const start=face[j],end=face[(j+1)%3],key=start.key+'|'+end.key;
   const reverse=end.key+'|'+start.key,other=edges.get(reverse);
   if(other){
    if(Vector3.Dot(normal,other.normal)<=limit)emit(start.point,end.point);
    edges.delete(reverse);
   }else edges.set(key,{start,end,normal});
  }
 }
 for(const {start,end} of edges.values())emit(start.point,end.point);
 return new FlightGeometry({position:new FlightStream(Float32Array.from(points),3)},null);
}
export function createAircraftStructuralSeams(){
const aircraftControlGapMaterial=new FlightMaterial({unlit:true,color:Color3.FromHexString('#26343a').toLinearSpace(true),transparent:true,opacity:.38,depthTest:true,depthWrite:false,toneMapped:true});
const aircraftAirbrakeGapMaterial=new FlightMaterial({unlit:true,color:Color3.FromHexString('#354148').toLinearSpace(true),transparent:true,opacity:.27,depthTest:true,depthWrite:false,toneMapped:true});
const aircraftCanopySealMaterial=new FlightMaterial({unlit:true,color:Color3.FromHexString('#16252b').toLinearSpace(true),transparent:true,opacity:.68,depthTest:true,depthWrite:false,toneMapped:true});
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
 const geometry=seamGeometry(mesh.geometry,threshold);
 if(!geometry.getAttribute('position')?.count){geometry.dispose();return}
 const seams=new FlightPart(mesh.node.getScene(),'AIRCRAFT_STRUCTURAL_SEAMS',geometry,material);
 seams.isMesh=false;seams.isLine=seams.isLineSegments=true;
 seams.renderOrder=5;seams.scale.setAll(material===aircraftControlGapMaterial?1.00065:1.00035);
 mesh.attach(seams);
}
return addAircraftStructuralSeams;
}

