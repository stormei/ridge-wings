import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {bindCockpitSystems} from './cockpit-systems.mjs';
import {bindWingFlex} from './wing-flex.mjs';
// Visual controls. Travel is an authored visualization, not approved aircraft rigging data.
export function bindArcusControls(model,{cockpit:cockpitOptions}={}) {
 const cockpit=bindCockpitSystems(model,cockpitOptions);
 const wingFlex=bindWingFlex(model);
 const clamp=(v,a=-1,b=1)=>Math.min(b,Math.max(a,v));

 function part(name) {const node=model.getObjectByName(name);if(!node)throw Error('Missing '+name);const a=node.userData.axis_blender??[1,0,0];return {node,rest:node.quaternion.clone(),pos:node.position.clone(),axis:new Vector3(a[0],a[2],-a[1]).normalize()};}
 const surfaces=['L','R'].flatMap(side=>['FLAP_INNER','FLAP_OUTER','AILERON_INNER','AILERON_OUTER'].map(kind=>({...part(kind+'_'+side),side,kind})));
 const elevators=['L','R'].map(s=>part('ELEVATOR_'+s)),rudder=part('RUDDER'),canopy=part('CANOPY_HINGE'),gear=part('GEAR_PIVOT');
 const doors=['L','R'].map(s=>({...part('GEAR_DOOR_'+s+'_HINGE'),side:s}));
 const driveLink=part('GEAR_DRIVE_LINK'),carriage=part('GEAR_DRIVE_CARRIAGE');
 const linkScale=driveLink.node.scale.clone();
 const toGL=(x,y,z)=>new Vector3(x,z,-y);
 const brakes=['L','R'].map(side=>({...part('AIRBRAKE_'+side),side,middle:part('AIRBRAKE_'+side+'_MIDDLE'),links:['LOW','HIGH'].flatMap(level=>[0,1].map(i=>({...part('AIRBRAKE_'+side+'_LINK_'+level+'_'+i),level,i,scale:model.getObjectByName('AIRBRAKE_'+side+'_LINK_'+level+'_'+i).scale.clone()})))}));let roll=0,flap=0,pitch=0;
 const sticks=['FRONT','REAR'].map(side=>{let node;model.traverse(o=>{if(o.userData.simulator_node_name===side+' | STICK'||o.name===side+' | STICK'||o.name===side+'_|_STICK')node=o;});if(!node)return null;return {node,rest:node.quaternion.clone(),pitch:node.userData.stick_pitch_deg??18,roll:node.userData.stick_roll_deg??12};}).filter(Boolean);
 function moveSticks(){for(const s of sticks)s.node.quaternion.copyFrom(s.rest).multiplyInPlace(Quaternion.RotationAxis(new Vector3(1,0,0),pitch*s.pitch*Math.PI/180)).multiplyInPlace(Quaternion.RotationAxis(new Vector3(0,0,-1),roll*s.roll*Math.PI/180));}
 const pedals=[];model.traverse(node=>{const name=node.userData.simulator_node_name??node.name;if(/^PEDAL19_(FRONT|REAR)_[LR]$/.test(name))pedals.push({node,rest:node.quaternion.clone(),axis:new Vector3(1,0,0),sign:node.userData.pedal_sign,travel:node.userData.pedal_travel_deg??20});});
 const windowMeshes=[];model.traverse(o=>{if(!o.isMesh||!o.morphTargetInfluences)return;let a=o;while(a&&!a.userData.window_slider_id)a=a.parent;if(a)windowMeshes.push({node:o,id:a.userData.window_slider_id,steps:a.userData.slide_morph_steps??8});});
 const turn=(p,d)=>p.node.quaternion.copyFrom(p.rest).multiplyInPlace(Quaternion.RotationAxis(p.axis,d*Math.PI/180));
 function wings(){for(const p of surfaces){const s=p.side==='R'?1:-1;turn(p,s*(-flap+(p.kind.startsWith('AILERON')?roll*16:0)));}model.updateMatrixWorld(true);wingFlex.apply();}
 return {setInstrumentLighting(value){cockpit.setInstrumentLighting(value);},setFlightData(data){cockpit.setFlightData(data);},resetFlightData(){cockpit.resetFlightData();},get cockpitState(){return cockpit.state;},setTrim(v){cockpit.set('trim',clamp(v));model.updateMatrixWorld(true);},setCanopyLock(v){cockpit.set('lock',clamp(v,0,1));model.updateMatrixWorld(true);},setTowRelease(v){cockpit.set('tow',clamp(v,0,1));model.updateMatrixWorld(true);},setVentilation(v){cockpit.set('vent',clamp(v,0,1));model.updateMatrixWorld(true);},setPedalAdjustment(front,rear=front){cockpit.set('pedalAdjust',clamp(front),'FRONT');cockpit.set('pedalAdjust',clamp(rear),'REAR');model.updateMatrixWorld(true);},setWingFlex(leftMetres,rightMetres=leftMetres){wingFlex.set(leftMetres,rightMetres);},get wingFlexState(){return wingFlex.state;},setAilerons(v){roll=clamp(v);moveSticks();wings();},setFlaps(v){cockpit.set('flap',clamp(v));flap=clamp(v)*12;wings();},setElevator(v){pitch=clamp(v);moveSticks();for(const p of elevators)turn(p,pitch*18);model.updateMatrixWorld(true);},setRudder(v){const r=clamp(v);turn(rudder,-r*25);for(const p of pedals)turn(p,r*p.sign*p.travel);model.updateMatrixWorld(true);},setWindow(id,v){const t=clamp(v,0,1);for(const p of windowMeshes){if(p.id!==id)continue;const a=p.node.morphTargetInfluences;a.fill(0);const x=t*p.steps,i=Math.min(p.steps-1,Math.floor(x)),f=x-i;if(i>0)a[i-1]=1-f;a[i]=f;}model.updateMatrixWorld(true);},setCanopy(v){cockpit.set('lock',v>0?1:0);turn(canopy,clamp(v,0,1)*78);model.updateMatrixWorld(true);},setGear(v){cockpit.set('gear',clamp(v,0,1));const t=clamp(v,0,1),wheel=clamp(t/.90,0,1);turn(gear,115*wheel);
 const close=clamp((t-.90)/.10,0,1),ease=close*close*(3-2*close);
 for(const p of doors)turn(p,(p.side==='R'?1:-1)*100*ease);
 const theta=115*wheel*Math.PI/180,py=-.70-.12*Math.cos(theta)+.12*Math.sin(theta),pz=-.08-.12*Math.sin(theta)-.12*Math.cos(theta);
 const cy=py+Math.sqrt(.45*.45-(.12-pz)*(.12-pz)),a=toGL(.195,py,pz),b=toGL(.195,cy,.12);
 carriage.node.position.copyFrom(b);driveLink.node.position.copyFrom(a);
 Quaternion.FromUnitVectorsToRef(new Vector3(0,1,0),b.clone().subtractInPlace(a).normalize(),driveLink.node.quaternion);driveLink.node.scale.set(1,Vector3.Distance(b,a),1);
 if(t===0){driveLink.node.position.copyFrom(driveLink.pos);driveLink.node.quaternion.copyFrom(driveLink.rest);driveLink.node.scale.copyFrom(linkScale);carriage.node.position.copyFrom(carriage.pos);}
 model.updateMatrixWorld(true);},setAirbrakes(v){cockpit.set('airbrake',clamp(v,0,1));const t=clamp(v,0,1),L=.125,a0=4*Math.PI/180,theta=(4+81*t)*Math.PI/180,dz=L*(Math.sin(theta)-Math.sin(a0)),dx=L*(Math.cos(theta)-Math.cos(a0));
 for(const p of brakes){const nn=p.node.userData.normal_blender,ss=p.node.userData.span_blender,N=toGL(...nn),S=toGL(...ss);p.node.position.copyFrom(p.pos).addInPlace(N.scale(2*dz));p.middle.node.position.copyFrom(p.middle.pos).addInPlace(N.scale(dz)).addInPlace(S.scale(dx));
 for(const link of p.links){const f=toGL(...p.node.userData['foot_'+link.i]),b=f.clone().addInPlace(S.scale(L*Math.cos(theta))).addInPlace(N.scale(L*Math.sin(theta))),c=b.clone().addInPlace(S.scale(-L*Math.cos(theta))).addInPlace(N.scale(L*Math.sin(theta)));const x=link.level==='LOW'?f:b,y=link.level==='LOW'?b:c;link.node.position.copyFrom(x);Quaternion.FromUnitVectorsToRef(new Vector3(0,1,0),y.clone().subtractInPlace(x).normalize(),link.node.quaternion);link.node.scale.set(1,L,1);if(t===0){link.node.position.copyFrom(link.pos);link.node.quaternion.copyFrom(link.rest);link.node.scale.copyFrom(link.scale);}}
 }model.updateMatrixWorld(true);wingFlex.apply();}};
}
