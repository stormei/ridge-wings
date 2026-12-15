import * as T from 'three';
const identity=o=>{for(let n=o;n;n=n.parent)if(n.userData.simulator_node_name)return n.userData.simulator_node_name;return o.name;};
// Bounded, rest-pose contact term near stationary supports only. No raycasts,
// new meshes, moving-handle shadows or per-frame rebaking.
export function bindArcusSidewallContact(model){
 model.updateWorldMatrix(true,true);const supports=[],receivers=[],supportNames=[];
 model.traverse(o=>{if(!o.isMesh)return;const name=identity(o);
  if(o.material?.userData.arcusSidewall)receivers.push(o);
  let movingCanopy=false;for(let parent=o;parent;parent=parent.parent)if((parent.userData.simulator_node_name??parent.name)==='CANOPY_HINGE')movingCanopy=true;
  if(!movingCanopy&&(/^SYS24_(FRONT|REAR)_(GEAR_SUPPORT|TRIM_GUIDE|LOCK_BEARING)$/.test(name)||/^FOOTWELL_REVIEW_(FRONT|REAR)_RAIL_HEEL_/.test(name)||/Backrest inclination stem collar/.test(name))){supports.push(new T.Box3().setFromObject(o));supportNames.push(name);}
 });
 const point=new T.Vector3();let vertices=0;
 for(const mesh of receivers){const p=mesh.geometry.attributes.position,contact=new Float32Array(p.count),edgeDistance=new Float32Array(p.count),index=mesh.geometry.index,edges=new Map();
  // Weld position-identical UV/normal splits before finding real open edges.
  const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e6)).join(',');
  for(let i=0;i<(index?.count??p.count);i+=3){const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],ka=key(a),kb=key(b),k=ka<kb?ka+'|'+kb:kb+'|'+ka;if(edges.has(k))edges.get(k).count++;else edges.set(k,{a,b,count:1});}}
  const boundary=[...edges.values()].filter(e=>e.count===1).map(e=>new T.Line3(new T.Vector3().fromBufferAttribute(p,e.a),new T.Vector3().fromBufferAttribute(p,e.b))),localPoint=new T.Vector3(),closest=new T.Vector3();
  for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);let occlusion=0;
   for(const box of supports){const distance=box.distanceToPoint(point);if(distance<.065)occlusion=Math.max(occlusion,Math.exp(-((distance/.023)**2)));}
   contact[i]=occlusion;localPoint.fromBufferAttribute(p,i);let distance=1;
   for(const line of boundary){line.closestPointToPoint(localPoint,true,closest);distance=Math.min(distance,localPoint.distanceTo(closest));}edgeDistance[i]=distance;
  }
  mesh.geometry.setAttribute('arcusLiningContact',new T.BufferAttribute(contact,1));mesh.geometry.setAttribute('arcusLiningEdgeDistance',new T.BufferAttribute(edgeDistance,1));vertices+=p.count;
 }
 return {receivers:receivers.length,supports:supports.length,supportNames,vertices};
}
