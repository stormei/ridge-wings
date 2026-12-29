import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';

// The supplied revision 41 control manifest stores hinge axes in Blender
// coordinates. Authoring +Y points aft, glTF +Z points toward the nose.
export function bindNativeDiscusControls(model){
 const signed=v=>Clamp(Number.isFinite(v)?v:0,-1,1),unit=v=>Math.max(0,signed(v));
 function part(name){
  const p=model.getObjectByName(name);
  if(!p)throw Error('Missing Discus joint '+name);
  return p;
 }
 function hinge(name,axis){
  const p=part(name),base=p.quaternion.clone(),data=p.userData;
  if(!axis){
   const [x,y,z]=data.hinge_axis_blender;
   axis=new Vector3(x,z,-y).normalize();
  }
  const q=Quaternion.Identity();
  return {data,turn(angle){
   Quaternion.RotationAxisToRef(axis,angle,q);
   base.multiplyToRef(q,p.quaternion);
  }};
 }
 const canopy=hinge('CANOPY_HINGE',Vector3.Up()),brake=hinge('WHEEL_BRAKE_LEVER');
 const rudder=hinge('RUDDER');
 const stick=part('STICK'),rest=stick.quaternion.clone(),roll=Quaternion.Identity(),pitch=Quaternion.Identity();
 const x=Vector3.Right(),z=new Vector3(0,0,1);
 const sides=['L','R'].map(side=>{
  const primary=part('AIRBRAKE_'+side),secondary=part('AIRBRAKE_SECONDARY_'+side);
  return {primary,secondary,base:primary.position.y,secondaryBase:secondary.position.y,sign:side==='L'?-1:1,
   arms:[0,1].map(i=>hinge('AIRBRAKE_ARM_'+side+i,z)),elevator:hinge('ELEVATOR_'+side),
   ailerons:['INNER','OUTER'].map(k=>hinge('AILERON_'+side+'_'+k))};
 });
 const rad=Math.PI/180;
 function deflect({turn,data},input){
  turn(input*(input>=0?data.travel_up_degrees:data.travel_down_degrees)*data.positive_angle_trailing_edge_up*rad);
 }
 const controls={
  setAirbrakes(value){
   const t=unit(value);
   for(const side of sides){
    side.primary.position.y=side.base+.16*t;side.secondary.position.y=side.secondaryBase-.08*t;
    for(const arm of side.arms)arm.turn(side.sign*Math.asin(.965925826*t));
   }
  },
  setAilerons(value){for(const side of sides)for(const a of side.ailerons)deflect(a,signed(value)*side.sign);},
  setElevator(value){for(const side of sides)deflect(side.elevator,signed(value));},
  setRudder(value){rudder.turn(signed(value)*rudder.data.travel_degrees*rudder.data.positive_angle_trailing_edge_right*rad);}
 };
 function setStick(aileron,elevator){
  Quaternion.RotationAxisToRef(z,-signed(aileron)*Math.PI/6,roll);
  Quaternion.RotationAxisToRef(x,-signed(elevator)*Math.PI/6,pitch);
  rest.multiplyToRef(roll,stick.quaternion);stick.quaternion.multiplyInPlace(pitch);
 }
 const setCanopy=value=>canopy.turn(unit(value)*Math.PI*.36);
 const setWheelBrake=value=>brake.turn(unit(value)*(brake.data.visual_travel_degrees??12)*rad);
 function update({aileron,elevator,rudder,airbrake,canopyOpen,wheelBrake}={}){
  controls.setAilerons(aileron);controls.setElevator(elevator);controls.setRudder(rudder);controls.setAirbrakes(airbrake);
  setStick(aileron,elevator);setCanopy(canopyOpen);setWheelBrake(wheelBrake);
  model.updateMatrixWorld(true);
 }
 return {controls,setCanopy,setWheelBrake,setStick,update,reset(){update();}};
}
