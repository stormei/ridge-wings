import {BoundingBox} from '@babylonjs/core/Culling/boundingBox.js';
import {createFlightRoot} from '../flight-part.js';
import {Quaternion,Matrix,Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp,SmoothStep} from '@babylonjs/core/Maths/math.scalar.functions.js';

const finite=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const unit=v=>Clamp(finite(v),0,1);
export function discusGaugeAngles({speedKts=0,altitudeM=0,varioMps=0,backupVarioMps=varioMps}={}){
 const altitude=Math.max(0,finite(altitudeM));
 return {asi:-150+Clamp(finite(speedKts)*1.852,0,300),
  alt:altitude/1000*360,thousands:altitude/10000*360,
  vario:Clamp(finite(varioMps),-5,5)*30,
  backup:Clamp(finite(backupVarioMps),-5,5)*30};
}

// Read the printed artwork's UV basis. Do not assume the baked mesh's local
// axes or the imported needle object's origin are a usable gauge spindle.
function bindNeedle(model,needleName,dialName){
 const needle=model.getObjectByName(needleName),dial=model.getObjectByName(dialName);
 if(!needle||!dial)throw Error(`Missing Discus gauge: ${needleName}/${dialName}`);
 model.updateWorldMatrix(true,true);
 const parent=needle.parent,inverse=Matrix.Invert(parent.node.getWorldMatrix());
 const local=node=>node.node.getWorldMatrix().multiply(inverse);
 const matrix=local(dial);
 const point=(p,i,t)=>Vector3.TransformCoordinates(new Vector3(p.getX(i),p.getY(i),p.getZ(i)),t);
 const g=dial.geometry,p=g.attributes.position,uv=g.attributes.uv;
 let right,up;
 for(let i=0;i<(g.index?.count??p.count);i+=3){
  const ids=[0,1,2].map(k=>g.index?g.index.getX(i+k):i+k);
  const [a,b,c]=ids.map(j=>point(p,j,matrix));
  const [u,v,w]=ids.map(j=>new Vector2(uv.getX(j),uv.getY(j)));
  const du=v.subtract(u),dv=w.subtract(u),det=du.x*dv.y-dv.x*du.y;
  if(Math.abs(det)<1e-10)continue;
  const e=b.subtract(a),f=c.subtract(a);
  right=e.scale(dv.y).subtract(f.scale(du.y)).scale(1/det).normalize();
  // glTF textures have top-left UV origin: decreasing V is printed dial UP.
  up=e.scale(dv.x).subtract(f.scale(du.x)).scale(1/det).normalize();break;
 }
 if(!right)throw Error(`Degenerate Discus dial UVs: ${dialName}`);
 const axis=Vector3.Cross(right,up).normalize();
 g.computeBoundingBox();const centre=Vector3.TransformCoordinates(Vector3.Center(g.boundingBox.min,g.boundingBox.max),matrix);
 const needleMatrix=local(needle),np=needle.geometry.attributes.position;
 let tip=new Vector3(),max=-1;
 for(let i=0;i<np.count;i++){
  const v=point(np,i,needleMatrix).subtract(centre);
  axis.scaleAndAddToRef(-v.dot(axis),v);if(v.lengthSquared()>max){max=v.lengthSquared();tip.copyFrom(v);}
 }
 tip.normalize();
 const rest=needle.position.clone();
 const pivot=createFlightRoot(parent.node.getScene(),'DISCUS_LIVE_'+needleName);
 pivot.position.copyFrom(centre);parent.attach(pivot);
 needle.position.subtractInPlace(centre);pivot.attach(needle);
 const target=new Vector3(),cross=new Vector3(),rotation=Quaternion.Identity();
 return {needle,pivot,right,up,axis,tip,
  set(degrees){const a=finite(degrees)*Math.PI/180;up.scaleToRef(Math.cos(a),target);right.scaleAndAddToRef(Math.sin(a),target);
   Vector3.CrossToRef(tip,target,cross);
   const angle=Math.atan2(axis.dot(cross),tip.dot(target));Quaternion.RotationAxisToRef(axis,angle,rotation);pivot.quaternion.copyFrom(rotation);},
  dispose(){parent.attach(needle);needle.position.copyFrom(rest);pivot.dispose();}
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
 wheel.updateWorldMatrix(true,true);const inverse=Matrix.Invert(model.node.getWorldMatrix());
 function envelope(root){
  const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate();
  root.traverse(o=>{
   if(!o.isMesh)return;
   o.geometry.computeBoundingBox();
   const box=o.geometry.boundingBox;
   const bounds=new BoundingBox(box.min,box.max,o.node.getWorldMatrix().multiply(inverse));
   min.minimizeInPlace(bounds.minimumWorld);max.maximizeInPlace(bounds.maximumWorld);
  });
  return {min,max};
 }
 const wheelBox=envelope(wheel);
 const delta=Quaternion.Identity(),rotation=Quaternion.Identity();
 const doors=['L','R'].map(side=>{
  const node=model.getObjectByName(`GEAR_DOOR_${side}`),rest=node.quaternion.clone(),d=node.userData;
  const a=d.hinge_axis_blender,axis=new Vector3(a[0],a[2],-a[1]).normalize();
  const extended=d.extended_angle,closed=rest.multiply(Quaternion.RotationAxis(axis,-extended));
  return {node,rest,axis,extended,closed};
 });
 for(const d of doors)d.node.quaternion.copyFrom(d.closed);
 model.updateWorldMatrix(true,true);
 const closedDoorTop=Math.max(...doors.map(d=>envelope(d.node).max.y));
 const wheelTravel=Math.max(.1,closedDoorTop-wheelBox.min.y+.025);
 for(const d of doors)d.node.quaternion.copyFrom(d.rest);
 return {wheelTravel,
  setGear(value){const deployed=unit(value),retracted=1-deployed;
   wheel.position.copyFrom(restWheel);wheel.position.y+=wheelTravel*retracted;
   wheel.visible=deployed>.015;
   // Doors open before the wheel descends, and close after it is inside.
   const opening=SmoothStep(0,1,deployed/.23);
   for(const door of doors){
    Quaternion.RotationAxisToRef(door.axis,door.extended*opening,delta);
    door.closed.multiplyToRef(delta,rotation);door.node.quaternion.copyFrom(rotation);
   }
  },
  restore(){wheel.position.copyFrom(restWheel);wheel.visible=true;for(const door of doors)door.node.quaternion.copyFrom(door.rest);}
 };
}

