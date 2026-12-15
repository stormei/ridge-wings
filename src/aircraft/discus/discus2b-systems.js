import * as THREE from 'three';

const finite=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const unit=v=>THREE.MathUtils.clamp(finite(v),0,1);
export function discusGaugeAngles({speedKts=0,altitudeM=0,varioMps=0,backupVarioMps=varioMps}={}){
 const altitude=Math.max(0,finite(altitudeM));
 return {asi:-150+THREE.MathUtils.clamp(finite(speedKts)*1.852,0,300),
  alt:altitude/1000*360,thousands:altitude/10000*360,
  vario:THREE.MathUtils.clamp(finite(varioMps),-5,5)*30,
  backup:THREE.MathUtils.clamp(finite(backupVarioMps),-5,5)*30};
}

// Read the printed artwork's UV basis. Do not assume the baked mesh's local
// axes or the imported needle object's origin are a usable gauge spindle.
function bindNeedle(model,needleName,dialName){
 const needle=model.getObjectByName(needleName),dial=model.getObjectByName(dialName);
 if(!needle||!dial)throw Error(`Missing Discus gauge: ${needleName}/${dialName}`);
 model.updateWorldMatrix(true,true);
 const parent=needle.parent,inverse=parent.matrixWorld.clone().invert();
 const matrix=new THREE.Matrix4().multiplyMatrices(inverse,dial.matrixWorld);
 const g=dial.geometry,p=g.attributes.position,uv=g.attributes.uv;
 let right,up;
 for(let i=0;i<(g.index?.count??p.count);i+=3){
  const ids=[0,1,2].map(k=>g.index?g.index.getX(i+k):i+k);
  const [a,b,c]=ids.map(j=>new THREE.Vector3().fromBufferAttribute(p,j).applyMatrix4(matrix));
  const [u,v,w]=ids.map(j=>new THREE.Vector2().fromBufferAttribute(uv,j));
  const du=v.clone().sub(u),dv=w.clone().sub(u),det=du.x*dv.y-dv.x*du.y;
  if(Math.abs(det)<1e-10)continue;
  const e=b.sub(a),f=c.sub(a);
  right=e.clone().multiplyScalar(dv.y).addScaledVector(f,-du.y).divideScalar(det).normalize();
  // glTF textures have top-left UV origin: decreasing V is printed dial UP.
  up=f.clone().multiplyScalar(-du.x).addScaledVector(e,dv.x).divideScalar(det).normalize();break;
 }
 if(!right)throw Error(`Degenerate Discus dial UVs: ${dialName}`);
 const axis=new THREE.Vector3().crossVectors(right,up).normalize();
 g.computeBoundingBox();const centre=g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(matrix);
 const needleMatrix=new THREE.Matrix4().multiplyMatrices(inverse,needle.matrixWorld),np=needle.geometry.attributes.position;
 let tip=new THREE.Vector3(),max=-1;
 for(let i=0;i<np.count;i++){
  const v=new THREE.Vector3().fromBufferAttribute(np,i).applyMatrix4(needleMatrix).sub(centre);
  v.addScaledVector(axis,-v.dot(axis));if(v.lengthSq()>max){max=v.lengthSq();tip.copy(v);}
 }
 tip.normalize();
 const originalParent=parent,originalMatrix=needle.matrix.clone();
 const pivot=new THREE.Group();pivot.name=`DISCUS_LIVE_${needleName}`;pivot.position.copy(centre);parent.add(pivot);pivot.attach(needle);
 const target=new THREE.Vector3(),cross=new THREE.Vector3();
 return {needle,pivot,right,up,axis,tip,
  set(degrees){const a=THREE.MathUtils.degToRad(finite(degrees));target.copy(up).multiplyScalar(Math.cos(a)).addScaledVector(right,Math.sin(a));
   const angle=Math.atan2(axis.dot(cross.crossVectors(tip,target)),tip.dot(target));pivot.quaternion.setFromAxisAngle(axis,angle);},
  dispose(){originalParent.attach(needle);originalMatrix.decompose(needle.position,needle.quaternion,needle.scale);pivot.removeFromParent();}
 };
}

export function bindDiscusSystems(model){
 const needles={asi:bindNeedle(model,'ASI_NEEDLE','ASI_DIAL'),alt:bindNeedle(model,'ALTIMETER_NEEDLE','ALTIMETER_DIAL'),
  thousands:bindNeedle(model,'ALTIMETER_THOUSANDS_NEEDLE','ALTIMETER_DIAL'),
  vario:bindNeedle(model,'VARIO_NEEDLE','VARIO_DIAL'),backup:bindNeedle(model,'BACKUP_VARIO_NEEDLE','BACKUP_VARIO_DIAL')};
 const gear=bindDiscusGear(model);
 let disposed=false;
 return {needles,wheelTravel:gear.wheelTravel,setGear:gear.setGear,
  updateGauges(state){const angles=discusGaugeAngles(state);for(const [key,needle] of Object.entries(needles))needle.set(angles[key]);return angles;},
  dispose(){if(disposed)return;disposed=true;Object.values(needles).forEach(n=>n.dispose());gear.restore();}
 };
}

export function bindDiscusGear(model){
 const wheel=model.getObjectByName('GEAR_WHEEL'),restWheel=wheel.position.clone();
 // Measure this asset's wheel envelope, independently of the LS8 visual rig.
 wheel.updateWorldMatrix(true,true);const inverse=model.matrixWorld.clone().invert();
 const wheelBox=new THREE.Box3().setFromObject(wheel).applyMatrix4(inverse);
 const doors=['L','R'].map(side=>{
  const node=model.getObjectByName(`GEAR_DOOR_${side}`),rest=node.quaternion.clone(),d=node.userData;
  const a=d.hinge_axis_blender,axis=new THREE.Vector3(a[0],a[2],-a[1]).normalize();
  const extended=d.extended_angle,closed=rest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis,-extended));
  return {node,rest,axis,extended,closed};
 });
 for(const d of doors)d.node.quaternion.copy(d.closed);
 model.updateWorldMatrix(true,true);
 const closedDoorTop=Math.max(...doors.map(d=>new THREE.Box3().setFromObject(d.node).applyMatrix4(inverse).max.y));
 const wheelTravel=Math.max(.1,closedDoorTop-wheelBox.min.y+.025);
 for(const d of doors)d.node.quaternion.copy(d.rest);
 return {wheelTravel,
  setGear(value){const deployed=unit(value),retracted=1-deployed;
   wheel.position.copy(restWheel);wheel.position.y+=wheelTravel*retracted;
   wheel.visible=deployed>.015;
   // Doors open before the wheel descends, and close after it is inside.
   const opening=THREE.MathUtils.smoothstep(deployed,0,.23);
   for(const door of doors)door.node.quaternion.copy(door.closed).multiply(new THREE.Quaternion().setFromAxisAngle(door.axis,door.extended*opening));
  },
  restore(){wheel.position.copy(restWheel);wheel.visible=true;for(const door of doors)door.node.quaternion.copy(door.rest);}
 };
}

