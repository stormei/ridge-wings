import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightStream} from '../../src/aircraft/flight-geometry.js';

// The leather gaiter is fixed at the floor and follows the shaft at its cuff.
// The existing floor and roll pivot are the two skin joints.
export function bindAS33MeStickGaiter(model){
 if(model.userData.as33StickGaiterBound)return;
 const find=name=>model.getObjectByName(name)??model.getObjectByName(name.replace(/\s/g,'_').replace(/[\[\].:/]/g,''));
 const node=find('Stick | gathered red leather gaiter'),pivot=find('Stick roll pivot');
 const target=node?.isMesh?node:node?.children.find(o=>o.isMesh&&!o.userData.as33InteriorSuperseded);
 if(!target||!pivot)throw new Error('AS33 stick gaiter or pitch/roll pivot is missing');
 model.updateMatrixWorld(true);
 const position=target.geometry.attributes.position,indices=[],weights=[],point=new Vector3();
 const world=part=>Matrix.FromArray(part.matrixWorld.elements);
 const bind=world(target);
 for(let i=0;i<position.count;i++){
  point.set(position.getX(i),position.getY(i),position.getZ(i));
  Vector3.TransformCoordinatesToRef(point,bind,point);
  const t=Math.max(0,Math.min(1,(point.y-.433)/.037)),weight=t*t*(3-2*t);
  indices.push(0,1,0,0);weights.push(1-weight,weight,0,0);
 }
 const geometry=target.geometry;
 geometry.setAttribute('skinIndex',new FlightStream(Uint16Array.from(indices),4));
 geometry.setAttribute('skinWeight',new FlightStream(Float32Array.from(weights),4));
 target.userData.as33StickGaiter=true;
 const bones=[model,pivot],rest=bones.map(part=>world(part).invert());
 const skin={bones,boneInverses:rest.map(m=>({elements:m.m}))};
 target.bindSkin(skin,bind);
 model.userData.as33StickGaiterBound=true;
 return target;
}
