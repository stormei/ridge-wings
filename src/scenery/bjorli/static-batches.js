import {Matrix4,Mesh,StaticDrawUsage} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Only called on the placed, rigid GLB props. Keep each holder independent:
// ground corrections can move one glider without moving its neighbours.
export function batchStaticProp(root){
 const groups=new Map();
 root.updateWorldMatrix(true,true);
 const inverse=new Matrix4().copy(root.matrixWorld).invert();
 root.traverseVisible(o=>{
  const m=o.material,g=o.geometry;
  if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||o.morphTargetInfluences||o.children.length||
     !m.isMeshStandardMaterial||m.transparent||m.transmission||m.alphaTest||m.displacementMap||
     !g.index||g.drawRange.start!==0||g.drawRange.count!==Infinity)return;
  const attrs=Object.entries(g.attributes);
  if(attrs.some(([,a])=>a.isInterleavedBufferAttribute||a.usage!==StaticDrawUsage))return;
  // These GLB leaves retain their geometry and material for their lifetime.
  o.residentProp=true;
  const matrix=new Matrix4().multiplyMatrices(inverse,o.matrixWorld);
  // A reflected transform requires reversing winding and tangent handedness.
  if(!(matrix.determinant()>0))return;
  const layout=attrs.map(([n,a])=>[n,a.itemSize,a.normalized,a.array.constructor.name].join(':')).sort();
  const key=[m.id,o.layers.mask,o.castShadow,o.receiveShadow,o.renderOrder,...layout].join('|');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({o,matrix});
 });
 for(const parts of groups.values()){
  if(parts.length<2)continue;
  const source=parts[0].o;
  const geometry=mergeGeometries(parts.map(({o,matrix})=>o.geometry.clone().applyMatrix4(matrix)));
  if(!geometry)continue;
  geometry.computeBoundingSphere();
  const batch=new Mesh(geometry,source.material);
  batch.name='Bjorli static · '+source.material.name;
  // The depth pass applies its radius cutoff to each original part.
  // Its transforms still follow the holder during ground corrections.
  batch.residentProp=true;
  batch.staticShadowParts=parts.map(({o})=>o);
  batch.castShadow=source.castShadow;
  batch.receiveShadow=source.receiveShadow;
  batch.layers.mask=source.layers.mask;
  batch.renderOrder=source.renderOrder;
  // Leave source geometry available for the existing shared-asset disposal.
  for(const {o} of parts)o.visible=false;
  root.add(batch);
 }
}
