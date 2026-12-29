import {readPoint} from '../arcus/arcus-geometry.js';
import {FlightPart} from '../flight-part.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {refreshAircraftNormals} from '../aircraft-mesh-details.js';
import {FlightMaterial} from '../gltf-materials.js';
import {FlightStream,FlightGeometry} from '../flight-geometry.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Clamp,Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';


import {createYawStringResponse} from '../../flight/yaw-string-dynamics.js';
export {createYawStringResponse} from '../../flight/yaw-string-dynamics.js';

export function createArcusYawStrings(model){
 model.updateWorldMatrix(true,true);
 let glass;model.traverse(o=>{if(o.isMesh&&(o.userData.simulator_node_name??o.name)==='GLASS')glass=o;});
 if(!glass)throw Error('Arcus canopy surface missing for yaw strings');
 // The export also batches two rigid demonstration strings together. Hide
 // only that exact source batch, not canopy latches or other red hardware.
 const originals=[];
 model.traverse(o=>{if(o.isMesh&&(o.userData.simulator_node_name??o.name)==='BATCH | CANOPY_HINGE | Arcus | safety red')originals.push({mesh:o,visible:o.visible});});
 // Sample the actual closed canopy once. No raycasts or geometry allocations
 // in flight. Each string remains a child of the moving canopy glass.
 const world=glass.node.getWorldMatrix(),scene=glass.node.getScene();
 const ray=new Ray(new Vector3(),Vector3.Down());
 const p=glass.geometry.attributes.position,ix=glass.geometry.index;
 const points=Array.from({length:p.count},(_,i)=>Vector3.TransformCoordinates(readPoint(p,i,new Vector3()),world));
 const height=(x,z)=>{
  ray.origin.set(x,3,z);let distance=Infinity;
  for(let j=0;j<(ix?.count??p.count);j+=3){
   const hit=ray.intersectsTriangle(points[ix?ix.getX(j):j],points[ix?ix.getX(j+1):j+1],points[ix?ix.getX(j+2):j+2]);
   if(hit&&hit.distance>=0)distance=Math.min(distance,hit.distance);
  }
  if(!Number.isFinite(distance))throw Error('Arcus yaw string outside measured canopy');
  return 3-distance;
 };
 const inverse=world.clone().invert(),parts=[];
 const material=new FlightMaterial({color:Color3.FromHexString('#bd392b').toLinearSpace(true),roughness:.92,metalness:0,side:Mesh.DOUBLESIDE});
 const tapeMaterial=new FlightMaterial({color:Color3.FromHexString('#e2d9c1').toLinearSpace(true),roughness:.76,side:Mesh.DOUBLESIDE});
 const group=new FlightPart(scene,'Yaw strings');group.name='ARCUS_AIRFLOW_YAW_STRINGS';glass.attach(group);
 const segments=8,length=.18,width=.0018,point=new Vector3();
 try{
  // Mount positions are runtime visual choices, measured on the canopy;
  // both seats get their own visible, physically attached indicator.
  for(const rootZ of [2.35,1.25]){
   const samples=[];
   for(let i=0;i<=segments;i++){
    const z=rootZ-length*i/segments,y=height(0,z),left=height(-.14,z),right=height(.14,z);
    samples.push({z,y,a:(right-left)/.28,b:(left+right-2*y)/(.14*.14*2)});
   }
   const positions=new Float32Array((segments+1)*6),indices=[];
   for(let i=0;i<segments;i++){const n=i*2;indices.push(n,n+1,n+2,n+1,n+3,n+2);}
   const geometry=new FlightGeometry({},null);geometry.setAttribute('position',new FlightStream(positions,3));geometry.index=new FlightStream(Uint16Array.from(indices),1);
   const mesh=new FlightPart(scene,'Yaw string',geometry,material);mesh.name='Arcus canopy-mounted yaw string';mesh.frustumCulled=false;group.attach(mesh);
   const tapePositions=[];
   for(const [x,z]of[[-.007,rootZ-.009],[.007,rootZ-.009],[-.007,rootZ+.009],[.007,rootZ+.009]]){Vector3.TransformCoordinatesToRef(point.set(x,height(x,z)+.0014,z),inverse,point);tapePositions.push(...point.asArray());}
   const tapeGeometry=new FlightGeometry({},null);tapeGeometry.setAttribute('position',new FlightStream(Float32Array.from(tapePositions),3));tapeGeometry.index=new FlightStream(Uint16Array.of(0,1,2,1,3,2),1);refreshAircraftNormals(tapeGeometry);
   const tape=new FlightPart(scene,'Tape',tapeGeometry,tapeMaterial);group.attach(tape);parts.push({mesh,tape,samples,positions,response:createYawStringResponse(rootZ,samples[0].y,(samples[segments].y-samples[0].y)/length)});
  }
 }catch(error){for(const p of parts){p.mesh.geometry.dispose();p.tape.geometry.dispose();}group.dispose();material.dispose();tapeMaterial.dispose();throw error;}
 for(const {mesh}of originals)mesh.visible=false;
 let disposed=false;
 function update(state={}){
  if(disposed)return;
  for(const {mesh,samples,positions,response}of parts){
   response.update(state);
   for(let i=0;i<=segments;i++){
    const t=i/segments,sample=Clamp(response.aftAt(t)/length,0,1)*segments;
    const j=Math.min(segments-1,Math.floor(sample)),f=sample-j,a=samples[j],b=samples[j+1],x=response.leftAt(t);
    for(let side=0;side<2;side++){
     const px=x+(side?1:-1)*width*.5*(1-.3*t);
     const y=Lerp(a.y,b.y,f)+Lerp(a.a,b.a,f)*px+Lerp(a.b,b.b,f)*px*px;
     Vector3.TransformCoordinatesToRef(point.set(px,y+.0014,Lerp(a.z,b.z,f)),inverse,point).toArray(positions,i*6+side*3);
    }
   }
   mesh.geometry.attributes.position.needsUpdate=true;refreshAircraftNormals(mesh.geometry,true);
  }
 }
 update();
 return {group,triangles:36,response:parts[0].response,update,dispose(){if(disposed)return;disposed=true;group.dispose();for(const {mesh,visible}of originals)mesh.visible=visible;for(const p of parts){p.mesh.geometry.dispose();p.tape.geometry.dispose();}material.dispose();tapeMaterial.dispose();}};
}
