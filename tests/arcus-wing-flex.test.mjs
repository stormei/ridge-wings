import {readPoint} from '../src/aircraft/arcus/arcus-geometry.js';
import {streams} from './flight-part-fixture.mjs';
import {FlightStream} from '../src/aircraft/flight-geometry.js';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {FlightPart,FlightMaterial} from './flight-part-fixture.mjs';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import * as fixture from './fixtures/arcus.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

import {bindWingFlex} from '../aircraft/arcus-s/wing-flex.mjs';

function wingRig(side){
 const model=new FlightPart(fixture.world,'Group'),hinge=new FlightPart(fixture.world,'Group');model.attach(hinge);
 model.position.set(11000,930,-44000);Quaternion.RotationYawPitchRollToRef(-.21,.17,.13,model.quaternion);
 hinge.position.set(side*4,.2,0);Quaternion.RotationYawPitchRollToRef(.15,.2,-.1,hinge.quaternion);hinge.scale.set(1.1,.8,1.2);
 const geometry=streams(CreateBoxVertexData({width:5,height:.1,depth:.5}));
 const tangents=new Float32Array(geometry.attributes.position.count*4);
 for(let i=0;i<tangents.length;i+=4)tangents.set([.8,0,.6,1],i);
 geometry.setAttribute('tangent',new FlightStream(tangents,4));
 const mesh=new FlightPart(fixture.world,'Mesh',geometry,new FlightMaterial());hinge.attach(mesh);
 return {model,hinge,mesh,geometry};
}
function reference(geometry,maskTransform,transform,left,right){
 const back=transform.clone().invert(),normalToModel=back.clone().transpose(),normalBack=transform.clone().transpose();
 const positions=[],normals=[],tangents=[];
 for(let i=0;i<geometry.attributes.position.count;i++){
  const p=readPoint(geometry.attributes.position,i,new Vector3()),n=readPoint(geometry.attributes.normal,i,new Vector3()),t=readPoint(geometry.attributes.tangent,i,new Vector3());
  const rest=Vector3.TransformCoordinates(p.clone(),maskTransform);
  if(Math.abs(rest.x)>.45&&rest.z>-1.5&&rest.z<1.5&&(left!==0||right!==0)){
   Vector3.TransformCoordinatesToRef(p,transform,p);Vector3.TransformNormalToRef(n,normalToModel,n).normalize();
   const sign=p.x<0?-1:1,d=sign<0?left:right,u=Math.min(1,Math.max(0,(Math.abs(p.x)-.45)/9.55)),slope=d*(4*u-4*u*u+4*u*u*u/3)/9.55*sign;
   p.y+=d*u*u*(6-4*u+u*u)/3;n.x-=slope*n.y;
   Vector3.TransformCoordinatesToRef(p,back,p);Vector3.TransformNormalToRef(n,normalBack,n).normalize();
   Vector3.TransformNormalToRef(t,transform,t).normalize();t.y+=slope*t.x;Vector3.TransformNormalToRef(t,back,t).normalize();
  }
  positions.push(...p.asArray());normals.push(...n.asArray());tangents.push(...t.asArray(),geometry.attributes.tangent.getW(i));
 }
 return {position:positions,normal:normals,tangent:tangents};
}

for(const side of [-1,1])test(`Arcus ${side<0?'left':'right'} flex preserves full-transform positions, normals and tangents as controls move`,()=>{
 const {model,hinge,mesh,geometry}=wingRig(side);model.updateMatrixWorld(true);
 const relative=()=>mesh.node.getWorldMatrix().multiply(model.node.getWorldMatrix().clone().invert());
 const mask=relative(),original=geometry.attributes.position.array.slice(),flex=bindWingFlex(model);
 for(const [angle,left,right] of [[-.1,.3,.6],[.2,1.2,-.35],[-.3,-.2,.5],[.4,0,0]]){
  Quaternion.RotationYawPitchRollToRef(.15,.2,angle,hinge.quaternion);model.position.x+=100;model.quaternion.multiplyInPlace(Quaternion.RotationAxis(Vector3.Up(),.11));model.updateMatrixWorld(true);
  flex.set(left,right);flex.apply();
  const expected=reference(geometry,mask,relative(),left,right);
  for(const key of ['position','normal','tangent']){
   const actual=mesh.geometry.attributes[key].array;
   for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[key][i])<1e-6,`${key}[${i}]: ${actual[i]} vs ${expected[key][i]}`);
  }
  for(let i=0;i<mesh.geometry.attributes.position.count;i++)assert.ok(Vector3.Distance(mesh.geometry.boundingSphere.center,readPoint(mesh.geometry.attributes.position,i,new Vector3()))<=mesh.geometry.boundingSphere.radius);
 }
 assert.deepEqual(geometry.attributes.position.array,original);
 assert.deepEqual(mesh.geometry.attributes.position.array,original);
});
