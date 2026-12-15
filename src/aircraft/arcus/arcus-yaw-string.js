import * as T from 'three';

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
 const proxyMaterial=new T.MeshBasicMaterial({side:T.DoubleSide}),proxy=new T.Mesh(glass.geometry,proxyMaterial);
 proxy.matrixAutoUpdate=false;proxy.matrixWorld.copy(glass.matrixWorld);
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),origin=new T.Vector3();
 const height=(x,z)=>{ray.set(origin.set(x,3,z),down);const hit=ray.intersectObject(proxy,false)[0];if(!hit)throw Error('Arcus yaw string outside measured canopy');return hit.point.y;};
 const inverse=glass.matrixWorld.clone().invert(),parts=[];
 const material=new T.MeshStandardMaterial({color:0xbd392b,roughness:.92,metalness:0,side:T.DoubleSide});
 const tapeMaterial=new T.MeshStandardMaterial({color:0xe2d9c1,roughness:.76,side:T.DoubleSide});
 const group=new T.Group();group.name='ARCUS_AIRFLOW_YAW_STRINGS';glass.add(group);
 const segments=8,length=.18,width=.0018,point=new T.Vector3();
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
   const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));geometry.setIndex(indices);
   const mesh=new T.Mesh(geometry,material);mesh.name='Arcus canopy-mounted yaw string';mesh.frustumCulled=false;group.add(mesh);
   const tapePositions=[];
   for(const [x,z]of[[-.007,rootZ-.009],[.007,rootZ-.009],[-.007,rootZ+.009],[.007,rootZ+.009]]){point.set(x,height(x,z)+.0014,z).applyMatrix4(inverse);tapePositions.push(...point);}
   const tapeGeometry=new T.BufferGeometry();tapeGeometry.setAttribute('position',new T.Float32BufferAttribute(tapePositions,3));tapeGeometry.setIndex([0,1,2,1,3,2]);tapeGeometry.computeVertexNormals();
   const tape=new T.Mesh(tapeGeometry,tapeMaterial);group.add(tape);parts.push({mesh,tape,samples,positions,response:createYawStringResponse(rootZ,samples[0].y,(samples[segments].y-samples[0].y)/length)});
  }
 }catch(error){for(const p of parts){p.mesh.geometry.dispose();p.tape.geometry.dispose();}group.removeFromParent();material.dispose();tapeMaterial.dispose();throw error;}finally{proxyMaterial.dispose();}
 for(const {mesh}of originals)mesh.visible=false;
 let disposed=false;
 function update(state={}){
  if(disposed)return;
  for(const {mesh,samples,positions,response}of parts){
   response.update(state);
   for(let i=0;i<=segments;i++){
    const t=i/segments,sample=T.MathUtils.clamp(response.aftAt(t)/length,0,1)*segments;
    const j=Math.min(segments-1,Math.floor(sample)),f=sample-j,a=samples[j],b=samples[j+1],x=response.leftAt(t);
    for(let side=0;side<2;side++){
     const px=x+(side?1:-1)*width*.5*(1-.3*t);
     const y=T.MathUtils.lerp(a.y,b.y,f)+T.MathUtils.lerp(a.a,b.a,f)*px+T.MathUtils.lerp(a.b,b.b,f)*px*px;
     point.set(px,y+.0014,T.MathUtils.lerp(a.z,b.z,f)).applyMatrix4(inverse).toArray(positions,i*6+side*3);
    }
   }
   mesh.geometry.attributes.position.needsUpdate=true;mesh.geometry.computeVertexNormals();
  }
 }
 update();
 return {group,triangles:36,response:parts[0].response,update,dispose(){if(disposed)return;disposed=true;group.removeFromParent();for(const {mesh,visible}of originals)mesh.visible=visible;for(const p of parts){p.mesh.geometry.dispose();p.tape.geometry.dispose();}material.dispose();tapeMaterial.dispose();}};
}
