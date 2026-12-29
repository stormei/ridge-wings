import {Quaternion,Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
// Eurofox 2K R211 visual control joints in the authored glTF coordinates.
// No physics, CG, gearbox ratio, electrical behavior or flight model is implied.
export function bindEurofoxMechanisms(model, suppliedManifest) {
  const delta=Quaternion.Identity();
  const found = new Map();
  model.traverse(o => found.set(o.userData.simulator_node_name ?? o.name, o));
  const root = found.get('EUROFOX_2K');
  if (!root) throw new Error('Missing EUROFOX_2K root');
  const manifest = suppliedManifest ?? JSON.parse(root.userData.control_manifest);
  const toGL = a => new Vector3(a[0], a[2], -a[1]);
  const records = new Map();
  const pivots = new Map(manifest.joints.map(j => [j.name, j.pivot]));
  function record(name) {
    if (records.has(name)) return records.get(name);
    const node = found.get(name);
    if (!node) throw new Error('Missing control node: ' + name);
    const r = {node, pos: node.position.clone(), quat: node.quaternion.clone(),
      scale: node.scale.clone(), axis: toGL(node.userData.axis_blender ?? [0,1,0]).normalize()};
    records.set(name, r); return r;
  }
  for (const j of manifest.joints) record(j.name);
  for (const d of manifest.dynamic) for (const name of d.bones) record(name);
  const rad = Math.PI / 180, tau = Math.PI * 2;
  const finite = (v, fallback=0) => Number.isFinite(v) ? v : fallback;
  const clamp = (v, a=-1, b=1) => Math.max(a, Math.min(b, finite(v)));
  const state = {aileron:0, elevator:0, rudder:0, flap:0, trim:0,
    doorL:0, doorR:0, tailSteer:null, propellerRPM:0,
    groundSpeed:0, propellerPhase:0, wheelLPhase:0, wheelRPhase:0, tailPhase:0};
  function rotate(name, degrees) {
    const r=record(name);
    Quaternion.RotationAxisToRef(r.axis,degrees*rad,delta);r.quat.multiplyToRef(delta,r.node.quaternion);
  }
  function translate(name, distance) {
    const r=record(name); r.axis.scaleAndAddToRef(distance,r.node.position.copyFrom(r.pos));
  }
  function anchor(point, joint) {
    if (!joint) return toGL(point);
    const r=record(joint), p=pivots.get(joint);
    const local=r.node.node.getWorldMatrix().multiply(Matrix.Invert(root.node.getWorldMatrix()));
    return Vector3.TransformCoordinates(toGL(point.map((v,i)=>v-p[i])),local);
  }
  function neutral(joint) {
    if (!joint) return true;
    const r=record(joint);
    return r.node.quaternion.equalsWithEpsilon(r.quat,1e-12) && Vector3.Distance(r.node.position,r.pos)<1e-12;
  }
  function fit(name, start, direction, length, oldDirection) {
    const r=record(name), original=r.node.userData.rest_length_m;
    if (!(length>0 && original>0)) throw new Error('Invalid mechanism length: '+name);
    r.node.position.copyFrom(start);
    Quaternion.FromUnitVectorsToRef(oldDirection,direction,delta);delta.multiplyToRef(r.quat,r.node.quaternion);
    r.node.scale.copyFrom(r.scale); r.node.scale.z *= length/original;
  }
  function links() {
    model.updateMatrixWorld(true);
    for (const d of manifest.dynamic) {
      if (neutral(d.from) && neutral(d.to)) {
        for (const n of d.bones) {
          const r=record(n); r.node.position.copyFrom(r.pos);
          r.node.quaternion.copyFrom(r.quat); r.node.scale.copyFrom(r.scale);
        }
        continue;
      }
      const a=anchor(d.a,d.from), b=anchor(d.b,d.to);
      const oldDirection=toGL(d.b).subtract(toGL(d.a)).normalize();
      const direction=b.clone().subtract(a).normalize(), length=Vector3.Distance(b,a);
      if (d.mode==='gas') {
        const barrel=record(d.bones[0]).node.userData.rest_length_m;
        fit(d.bones[0],a,direction,barrel,oldDirection);
        fit(d.bones[1],a.add(direction.scale(barrel)),direction,
          Math.max(.0001,length-barrel),oldDirection);
      } else if (d.mode==='spring') {
        const upper=record(d.bones[0]).node.userData.rest_length_m;
        const lower=record(d.bones[2]).node.userData.rest_length_m;
        fit(d.bones[0],a,direction,upper,oldDirection);
        fit(d.bones[1],a.add(direction.scale(upper)),direction,
          Math.max(.0001,length-upper-lower),oldDirection);
        fit(d.bones[2],b.subtract(direction.scale(lower)),direction,lower,oldDirection);
      } else fit(d.bones[0],a,direction,length,oldDirection);
    }
    model.updateMatrixWorld(true);
  }
  function wings() {
    for (const side of ['L','R']) {
      const input=state.aileron*(side==='R'?1:-1);
      const differential=input>=0 ? -18.5*input : -8.5*input;
      const total=clamp(state.flap*20+differential,-18.5,28.5);
      rotate('FLAP_'+side,state.flap*20);
      rotate('AILERON_'+side,total-state.flap*20);
    }
    rotate('FLAP_LEVER',state.flap*25);
    model.updateMatrixWorld(true);
  }
  function sticks() {
    for (const seat of ['PILOT','COPILOT']) {
      rotate('STICK_PITCH_'+seat,state.elevator*18);
      rotate('STICK_ROLL_'+seat,-state.aileron*12);
    }
  }
  function steering() {
    rotate('TAIL_STEER',state.tailSteer===null ? -state.rudder*27 : state.tailSteer);
    links();
  }
  const api = {
    // Inputs: positive aileron = right bank; elevator = nose up; rudder = yaw right.
    setAilerons(v) {state.aileron=clamp(v); wings(); sticks(); model.updateMatrixWorld(true);},
    setFlaps(v) {state.flap=clamp(v,0,1); wings();},
    setElevator(v) {
      state.elevator=clamp(v);
      rotate('ELEVATOR',state.elevator>=0 ? -35*state.elevator : -27*state.elevator);
      sticks(); links();
    },
    setTrim(v) {state.trim=clamp(v); rotate('ELEVATOR_TRIM',15*state.trim); links();},
    setRudder(v) {
      state.rudder=clamp(v); rotate('RUDDER',27*state.rudder);
      for (const seat of ['PILOT','COPILOT']) {
        rotate('PEDAL_'+seat+'_R',-18*state.rudder);
        rotate('PEDAL_'+seat+'_L',18*state.rudder);
      }
      steering();
    },
    // Null restores rudder-linked visual steering. Degrees are about authored caster axis.
    setTailSteering(degrees=null) {
      state.tailSteer=degrees===null ? null : clamp(degrees,-35,35); steering();
    },
    setDoor(side,v) {
      if (!['L','R'].includes(side)) throw new Error('Door side must be L or R');
      const t=clamp(v,0,1); state['door'+side]=t;
      rotate('DOOR_'+side,(side==='L'?-1:1)*75*t);
      rotate('DOOR_HANDLE_'+side,35*Math.min(1,t*10)); links();
    },
    setDoorHandle(side,v) {
      if (!['L','R'].includes(side)) throw new Error('Door side must be L or R');
      rotate('DOOR_HANDLE_'+side,35*clamp(v,0,1)); model.updateMatrixWorld(true);
    },
    setPanelKnob(index,v) {
      if (!Number.isInteger(index)||index<1||index>6) throw new Error('Knob index 1..6');
      rotate('PANEL_KNOB_'+index,180*clamp(v)); model.updateMatrixWorld(true);
    },
    setSwitch(index,v) {
      if (!Number.isInteger(index)||index<1||index>7) throw new Error('Switch index 1..7');
      rotate('SWITCH_'+index,15*clamp(v,0,1)); model.updateMatrixWorld(true);
    },
    setNavigationKey(index,v) {
      if (!Number.isInteger(index)||index<1||index>5) throw new Error('Key index 1..5');
      translate('NAV_KEY_'+index,.001*clamp(v,0,1)); model.updateMatrixWorld(true);
    },
    setBreaker(index,v) {
      if (!Number.isInteger(index)||index<1||index>8) throw new Error('Breaker index 1..8');
      translate('BREAKER_'+index,.004*clamp(v,0,1)); model.updateMatrixWorld(true);
    },
    setPTT(seat,v) {
      if (!['PILOT','COPILOT'].includes(seat)) throw new Error('Unknown seat');
      translate('PTT_'+seat,.001*clamp(v,0,1)); model.updateMatrixWorld(true);
    },
    setPropellerRPM(rpm) {state.propellerRPM=clamp(rpm,-6000,6000);},
    setGroundSpeed(metresPerSecond) {state.groundSpeed=clamp(metresPerSecond,-150,150);},
    // Explicit phases bypass rolling speed and are radians, not revolutions.
    setWheelPhases(left,right,tail) {
      state.wheelLPhase=finite(left); state.wheelRPhase=finite(right); state.tailPhase=finite(tail);
      rotate('MAIN_WHEEL_L',state.wheelLPhase/rad);
      rotate('MAIN_WHEEL_R',state.wheelRPhase/rad); rotate('TAIL_WHEEL',state.tailPhase/rad);
      model.updateMatrixWorld(true);
    },
    update(dt) {
      dt=clamp(dt,0,.25);
      state.propellerPhase=(state.propellerPhase+state.propellerRPM*tau/60*dt)%tau;
      rotate('PROPELLER',state.propellerPhase/rad);
      const distance=state.groundSpeed*dt;
      api.setWheelPhases((state.wheelLPhase-distance/.18222155)%tau,
        (state.wheelRPhase-distance/.18222155)%tau,(state.tailPhase-distance/.0762)%tau);
    },
    reset() {
      Object.assign(state,{aileron:0,elevator:0,rudder:0,flap:0,trim:0,doorL:0,doorR:0,
        tailSteer:null,propellerRPM:0,groundSpeed:0,propellerPhase:0,wheelLPhase:0,wheelRPhase:0,tailPhase:0});
      for (const r of records.values()) {
        r.node.position.copyFrom(r.pos); r.node.quaternion.copyFrom(r.quat); r.node.scale.copyFrom(r.scale);
      }
      model.updateMatrixWorld(true);
    },
    get state() {return {...state};},
    get manifest() {return manifest;},
    getNode(name) {return found.get(name);}
  };
  return api;
}
