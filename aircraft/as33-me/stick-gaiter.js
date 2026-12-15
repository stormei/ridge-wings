import {Bone,Skeleton,SkinnedMesh,Uint16BufferAttribute,Float32BufferAttribute,Vector3} from 'three';

// The leather gaiter is fixed at the floor and follows the shaft at its cuff.
// Two bone weights let the actual native pitch/roll pivots flex its quad loft.
export function bindAS33MeStickGaiter(model){
 if(model.userData.as33StickGaiterBound)return;
 const find=name=>model.getObjectByName(name)??model.getObjectByName(name.replace(/\s/g,'_').replace(/[\[\].:/]/g,''));
 const node=find('Stick | gathered red leather gaiter'),pivot=find('Stick roll pivot');
 const target=node?.isMesh?node:node?.children.find(o=>o.isMesh&&!o.userData.as33InteriorSuperseded);
 if(!target||!pivot)throw new Error('AS33 stick gaiter or pitch/roll pivot is missing');
 model.updateMatrixWorld(true);
 const position=target.geometry.attributes.position,indices=[],weights=[],point=new Vector3();
 for(let i=0;i<position.count;i++){
  point.fromBufferAttribute(position,i);target.localToWorld(point);
  const t=Math.max(0,Math.min(1,(point.y-.433)/.037)),weight=t*t*(3-2*t);
  indices.push(0,1,0,0);weights.push(1-weight,weight,0,0);
 }
 const floor=new Bone(),cuff=new Bone();floor.name='AS33_stick_gaiter_floor';cuff.name='AS33_stick_gaiter_cuff';model.add(floor);pivot.add(cuff);model.updateMatrixWorld(true);
 const geometry=target.geometry;geometry.setAttribute('skinIndex',new Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new Float32BufferAttribute(weights,4));
 const mesh=new SkinnedMesh(geometry,target.material);mesh.name=target.name;mesh.userData={...target.userData,as33StickGaiter:true};mesh.position.copy(target.position);mesh.quaternion.copy(target.quaternion);mesh.scale.copy(target.scale);mesh.castShadow=target.castShadow;mesh.receiveShadow=target.receiveShadow;mesh.frustumCulled=false;
 const parent=target.parent;parent.add(mesh);parent.remove(target);model.updateMatrixWorld(true);
 mesh.bind(new Skeleton([floor,cuff]),mesh.matrixWorld);mesh.skeleton.update();
 model.userData.as33StickGaiterBound=true;
 return mesh;
}
