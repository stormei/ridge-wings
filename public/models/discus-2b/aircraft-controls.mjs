// Repeatable Three.js controls; values are normalized, geometry uses metres.
export function bindDiscusControls(model) {
  const clamp=v=>Math.max(-1,Math.min(1,v));
  const stages=['L','R'].map(side=>{
    const primary=model.getObjectByName('AIRBRAKE_'+side),secondary=model.getObjectByName('AIRBRAKE_SECONDARY_'+side);
    const arms=[0,1].map(i=>model.getObjectByName('AIRBRAKE_ARM_'+side+i));
    if(!primary||!secondary||arms.some(a=>!a))throw Error('Missing Discus airbrake nodes');
    return {primary,secondary,arms,base:primary.position.y,secondaryBase:secondary.position.y,side};
  });
  function surface(name) {
    const node=model.getObjectByName(name);
    if(!node)throw Error('Missing control '+name);
    const a=node.userData.hinge_axis_blender;
    if(!a)throw Error('Missing hinge axis '+name);
    return {node,base:node.quaternion.clone(),axis:new model.position.constructor(a[0],a[2],-a[1]).normalize()};
  }
  const ailerons=['L','R'].flatMap(side=>['INNER','OUTER'].map(part=>({...surface('AILERON_'+side+'_'+part),side})));
  const elevators=['L','R'].map(side=>surface('ELEVATOR_'+side));
  const rudder=surface('RUDDER');
  function turn(s,degrees) {
    const q=new model.quaternion.constructor().setFromAxisAngle(s.axis,degrees*Math.PI/180);
    s.node.quaternion.copy(s.base).multiply(q);
  }
  return {
    setAirbrakes(value) {
      const t=Math.max(0,Math.min(1,value));
      for(const s of stages) {
        s.primary.position.y=s.base+.16*t;s.secondary.position.y=s.secondaryBase-.08*t;
        for(const arm of s.arms)arm.rotation.z=(s.side==='R'?1:-1)*Math.asin(.965925826*t);
      }
      model.updateMatrixWorld(true);
    },
    setAilerons(value) {
      const roll=clamp(value);
      for(const s of ailerons){const up=roll*(s.side==='R'?1:-1),d=s.node.userData;
        turn(s,up*(up>=0?d.travel_up_degrees:d.travel_down_degrees)*d.positive_angle_trailing_edge_up);}
      model.updateMatrixWorld(true);
    },
    setElevator(value) {
      for(const s of elevators){const v=clamp(value),d=s.node.userData;turn(s,v*(v>=0?d.travel_up_degrees:d.travel_down_degrees)*d.positive_angle_trailing_edge_up);}
      model.updateMatrixWorld(true);
    },
    setRudder(value) {
      turn(rudder,clamp(value)*rudder.node.userData.travel_degrees*rudder.node.userData.positive_angle_trailing_edge_right);
      model.updateMatrixWorld(true);
    }
  };
}
