import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {bindWingFlex} from '../aircraft/arcus-s/wing-flex.mjs';

function fixture(side){
 const model=new THREE.Group(),hinge=new THREE.Group();model.add(hinge);
 model.position.set(11000,930,-44000);model.rotation.set(.17,-.21,.13);
 hinge.position.set(side*4,.2,0);hinge.rotation.set(.2,.15,-.1);hinge.scale.set(1.1,.8,1.2);
 const geometry=new THREE.BoxGeometry(5,.1,.5,12,1,1);geometry.computeTangents();
 const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial());hinge.add(mesh);
 return {model,hinge,mesh,geometry};
}
function reference(geometry,maskTransform,transform,left,right){
 const back=transform.clone().invert(),normalToModel=back.clone().transpose(),normalBack=transform.clone().transpose();
 const positions=[],normals=[],tangents=[];
 for(let i=0;i<geometry.attributes.position.count;i++){
  const p=new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,i),n=new THREE.Vector3().fromBufferAttribute(geometry.attributes.normal,i),t=new THREE.Vector3().fromBufferAttribute(geometry.attributes.tangent,i);
  const rest=p.clone().applyMatrix4(maskTransform);
  if(Math.abs(rest.x)>.45&&rest.z>-1.5&&rest.z<1.5&&(left!==0||right!==0)){
   p.applyMatrix4(transform);n.transformDirection(normalToModel);
   const sign=p.x<0?-1:1,d=sign<0?left:right,u=Math.min(1,Math.max(0,(Math.abs(p.x)-.45)/9.55)),slope=d*(4*u-4*u*u+4*u*u*u/3)/9.55*sign;
   p.y+=d*u*u*(6-4*u+u*u)/3;n.x-=slope*n.y;
   p.applyMatrix4(back);n.normalize().transformDirection(normalBack);
   t.transformDirection(transform);t.y+=slope*t.x;t.normalize().transformDirection(back);
  }
  positions.push(...p);normals.push(...n);tangents.push(...t,geometry.attributes.tangent.getW(i));
 }
 return {position:positions,normal:normals,tangent:tangents};
}

for(const side of [-1,1])test(`Arcus ${side<0?'left':'right'} flex preserves full-transform positions, normals and tangents as controls move`,()=>{
 const {model,hinge,mesh,geometry}=fixture(side);model.updateMatrixWorld(true);
 const relative=()=>new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld);
 const mask=relative(),original=geometry.attributes.position.array.slice(),flex=bindWingFlex(model);
 for(const [angle,left,right] of [[-.1,.3,.6],[.2,1.2,-.35],[-.3,-.2,.5],[.4,0,0]]){
  hinge.rotation.z=angle;model.position.x+=100;model.rotation.y+=.11;model.updateMatrixWorld(true);
  flex.set(left,right);flex.apply();
  const expected=reference(geometry,mask,relative(),left,right);
  for(const key of ['position','normal','tangent']){
   const actual=mesh.geometry.attributes[key].array;
   for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[key][i])<1e-6,`${key}[${i}]: ${actual[i]} vs ${expected[key][i]}`);
  }
  for(let i=0;i<mesh.geometry.attributes.position.count;i++)assert.ok(mesh.geometry.boundingSphere.containsPoint(new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i)));
 }
 assert.deepEqual(geometry.attributes.position.array,original);
 assert.deepEqual(mesh.geometry.attributes.position.array,original);
});
