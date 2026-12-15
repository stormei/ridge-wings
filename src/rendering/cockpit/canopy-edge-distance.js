import * as THREE from 'three';

// Distance to real open shell boundaries, not texture-atlas seams. Computed
// once at load time; runtime shading adds no geometry or rendering passes.
export function addCanopyEdgeDistance(geometry){
 if(geometry.hasAttribute('canopyEdgeDistance'))return;
 const position=geometry.attributes.position,index=geometry.index,edges=new Map();
 const point=i=>new THREE.Vector3().fromBufferAttribute(position,i);
 const key=p=>p.toArray().map(v=>Math.round(v*1e5)).join(',');
 for(let i=0;i<(index?.count??position.count);i+=3){
  const points=[0,1,2].map(j=>point(index?index.getX(i+j):i+j));
  for(let j=0;j<3;j++){
   const a=points[j],b=points[(j+1)%3],id=[key(a),key(b)].sort().join('|');
   const existing=edges.get(id);
   if(existing)existing.count++;else edges.set(id,{a,b,count:1});
  }
 }
 const boundaries=[...edges.values()].filter(e=>e.count===1);
 const values=new Float32Array(position.count),delta=new THREE.Vector3(),offset=new THREE.Vector3(),nearest=new THREE.Vector3();
 for(let i=0;i<position.count;i++){
  const p=point(i);let distance=1;
  for(const {a,b}of boundaries){
   delta.subVectors(b,a);const length2=delta.lengthSq();
   const t=length2?THREE.MathUtils.clamp(offset.subVectors(p,a).dot(delta)/length2,0,1):0;
   nearest.copy(a).addScaledVector(delta,t);distance=Math.min(distance,p.distanceTo(nearest));
  }
  values[i]=distance;
 }
 geometry.setAttribute('canopyEdgeDistance',new THREE.BufferAttribute(values,1));
}
