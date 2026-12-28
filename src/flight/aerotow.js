import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {EUROFOX,loadEurofox} from '../aircraft/powered/eurofox2k-aircraft.js';
import {TowRope,applyTowForce,hookPosition,modelCg,withTowHook} from './aerotow-physics.js';
import {BJORLI_RUNWAY} from '../scenery/bjorli/bjorli-airfield-layout.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function runwayTowPositions(ground,runway=BJORLI_RUNWAY){
 const heading=runway.headingDeg*Math.PI/180,forward=new THREE.Vector3(Math.sin(heading),0,-Math.cos(heading));
 const glider=new THREE.Vector3(runway.centerX,0,runway.centerZ).addScaledVector(forward,-runway.lengthM/2+45);
 glider.y=ground(glider.x,glider.z)+.85;
 const towplane=glider.clone().addScaledVector(forward,66.5);towplane.y=ground(towplane.x,towplane.z)+1.03;
 return {glider,towplane,heading};
}
export function initializeTowAircraft(fdm,position,airport,{pitch=0,groundOffset=.85,headingDeg=BJORLI_RUNWAY.headingDeg}={}){
 const set=(p,v)=>fdm.setPropertyValue(p,v);
 for(const [p,v] of Object.entries({'ic/h-sl-ft':(airport.elevationM+position.y)/.3048,'ic/terrain-elevation-ft':(airport.elevationM+position.y-groundOffset)/.3048,'ic/lat-gc-deg':airport.lat-position.z/111320,'ic/long-gc-deg':airport.lon+position.x/(111320*Math.cos(airport.lat*Math.PI/180)),'ic/vt-kts':0,'ic/alpha-deg':0,'ic/gamma-deg':0,'ic/theta-deg':pitch,'ic/phi-deg':0,'ic/psi-true-deg':headingDeg,'ic/p-rad_sec':0,'ic/q-rad_sec':0,'ic/r-rad_sec':0,'ic/vn-fps':0,'ic/ve-fps':0,'ic/vd-fps':0,'gear/gear-cmd-norm':1,'fcs/pitch-trim-cmd-norm':0,'fcs/roll-trim-cmd-norm':0,'fcs/yaw-trim-cmd-norm':0,'fcs/elevator-cmd-norm':0,'fcs/aileron-cmd-norm':0,'fcs/rudder-cmd-norm':0,'fcs/speedbrake-cmd-norm':0,'external_reactions/flightline_tow/magnitude':0}))set(p,v);
 fdm.runIc();
}
// Bjorli DTM valley floor, in metres east/south of the scenery origin.
const valleyCircuit=[[1250,240],[3800,250],[4250,450],[4400,800],[4200,1100],
 [3750,1210],[1050,780],[650,650],[460,340],[650,110],[1000,90]];
// Depart Årø westbound on 25, then circle over the fjord south of the field.
const fjordCircuit=[[-1650,570],[-2200,900],[-2270,1200],[-2020,1700],
 [-1540,1940],[-420,1930],[-140,1630],[-200,1230],[-600,930],[-1280,800]];
export function towSiteForAirport(airport){
 if(airport.icao==='ENLB')return {runway:BJORLI_RUNWAY,circuit:valleyCircuit};
 if(airport.icao==='ENML')return {
  runway:{centerX:0,centerZ:0,lengthM:airport.runwayM,headingDeg:(airport.headingDeg+180)%360},
  circuit:fjordCircuit
 };
 return null;
}
const angleError=(target,current)=>Math.atan2(Math.sin(target-current),Math.cos(target-current));
const bankLimit=20*Math.PI/180;
export class EurofoxTowPilot{
 constructor(heading,circuit=valleyCircuit){
  this.circuit=circuit;
  this.heading=heading;this.time=0;this.waypoint=0;
  this.nextScan=0;this.airborne=false;this.pitchTrim=0;this.powerTrim=0;
 }
 steer(position,ground,track,speed,vertical=.6){
  let [x,z]=this.circuit[this.waypoint];
  if(Math.hypot(x-position.x,z-position.z)<360){
   this.waypoint=(this.waypoint+1)%this.circuit.length;
   [x,z]=this.circuit[this.waypoint];
  }
  const desired=Math.atan2(x-position.x,position.z-z);
  // Predict bank-limited turns, including the corridor either side of the rope.
  const turnRate=9.81*Math.tan(bankLimit)/speed;
  let best=Infinity,chosen=this.heading;
  for(const offset of [0,-20,20,-45,45,-75,75,-110,110,-155,155]){
   const course=desired+offset*Math.PI/180;
   let east=position.x,south=position.z,bearing=track,shortfall=0;
   for(let sec=2;sec<=40;sec+=2){
    bearing+=clamp(angleError(course,bearing),-2*turnRate,2*turnRate);
    const sin=Math.sin(bearing),cos=Math.cos(bearing);
    east+=speed*2*sin;south-=speed*2*cos;
    for(const side of [-45,0,45]){
     const floor=ground(east+side*cos,south+side*sin);
     shortfall=Math.max(shortfall,floor+Math.min(75,20+sec)-position.y-sec*clamp(vertical,-3,.6));
    }
   }
   const cost=shortfall*4+Math.abs(offset)*.18+Math.abs(angleError(course,this.heading))*5;
   if(cost<best){best=cost;chosen=course;}
  }
  this.heading=chosen;
 }
 step(fdm,position,ground,dt,{started=true,attached=true}={}){
  const get=p=>fdm.getPropertyValue(p),set=(p,v)=>fdm.setPropertyValue(p,v);
  this.time+=started?dt:0;
  const speed=get('velocities/vc-kts'),theta=get('attitude/theta-rad'),phi=get('attitude/phi-rad');
  const east=get('velocities/v-east-fps'),north=get('velocities/v-north-fps');
  const track=speed>15?Math.atan2(east,north):get('attitude/psi-rad');
  const agl=position.y-ground(position.x,position.z);
  if(agl>4&&speed>45)this.airborne=true;
  const vertical=get('velocities/h-dot-fps')*.3048;
  if(this.airborne&&agl>12&&this.time>=this.nextScan){
   this.steer(position,ground,track,Math.max(20,Math.hypot(east,north)*.3048),vertical);
   this.nextScan=this.time+1;
  }
  const error=angleError(this.heading,track);
  const allowedBank=this.airborne?bankLimit*clamp((agl-12)/35,0,1)*clamp((speed-45)/12,0,1):0;
  const bank=clamp(error*1.2,-allowedBank,allowedBank);
  const targetSpeed=attached?63:68,climb=attached?2.15:3;
  if(this.airborne){
   this.pitchTrim=clamp(this.pitchTrim+((climb-vertical)+.20*(speed-targetSpeed))*dt*.018,-.45,.75);
   this.powerTrim=clamp(this.powerTrim+(targetSpeed-speed)*dt*.008,-.5,.25);
  }
  const pitch=speed<41?.025:clamp(.115+(speed-targetSpeed)*.014+
   (this.airborne?(climb-vertical)*.021:0),-.025,.22);
  // Keep climb power near the ground, then allow a gradual reduction once clear.
  const minPower=attached?.91-.14*clamp((agl-40)/90,0,1):.55;
  set('fcs/throttle-cmd-norm',started?clamp(this.time/3,0,1)*(this.airborne?clamp(.94+(targetSpeed-speed)*.022+this.powerTrim,minPower,1):1):0);
  set('fcs/mixture-cmd-norm',1);
  set('fcs/left-brake-cmd-norm',started?0:1);set('fcs/right-brake-cmd-norm',started?0:1);
  set('fcs/elevator-cmd-norm',clamp((theta-pitch)*3-this.pitchTrim*clamp((speed-46)/10,0,1)+get('velocities/q-rad_sec')*.75,-.85,.85));
  set('fcs/aileron-cmd-norm',clamp((bank-phi)*2.5-get('velocities/p-rad_sec')*.6,-.8,.8));
  set('fcs/rudder-cmd-norm',clamp(-error*(this.airborne?.25:2)+get('velocities/r-rad_sec')*.4,-.8,.8));
 }
}
export function createAerotow({scene,airport,ground,site}){
 let fdm=null,mesh=null,visual=null,loading=null,disposed=false,state='idle',time=0,hasStarted=false;
 let position=new THREE.Vector3(),pilot=null,visualDt=0;const rope=new TowRope();
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array((rope.config.segments+1)*3),3));
 const line=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:0xe1c179}));line.frustumCulled=false;line.visible=false;scene.add(line);
 const get=p=>fdm.getPropertyValue(p),set=(p,v)=>fdm.setPropertyValue(p,v);
 async function load(){
  if(fdm)return;if(loading)return loading;
  loading=(async()=>{
   const data=await Promise.all(EUROFOX.fdmFiles.map(async name=>{const r=await fetch(`/jsbsim-data/aircraft/eurofox2k/${name}`);if(!r.ok)throw Error(`Eurofox physics ${r.status}`);return r.text();}));
   const simulator=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:wasmBinaryUrl,log:{console:false}});
   let loadedVisual;
   try{
    if(disposed)throw Error('Tow disposed');
    const cg=modelCg(data[0]);EUROFOX.fdmFiles.forEach((name,i)=>simulator.writeDataFile(`aircraft/eurofox2k/${name}`,withTowHook(data[i],{forward:-4,cg})));
    simulator.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:EUROFOX.enginePath,systemsPath:'systems'});simulator.setDt(1/120);if(!simulator.loadModel(EUROFOX.fdmModel))throw Error('Eurofox physics failed to load');
    loadedVisual=await loadEurofox(new GLTFLoader(),{rotationY:EUROFOX.modelRotationY});
    if(disposed)throw Error('Tow disposed');
    mesh=new THREE.Group();mesh.add(loadedVisual.model);mesh.visible=false;scene.add(mesh);
    visual=loadedVisual;fdm=simulator;
   }catch(error){simulator.destroy();loadedVisual?.dispose();throw error;}
  })().finally(()=>{loading=null;});return loading;
 }
 function reset(){visualDt=0;state='idle';rope.release();line.visible=false;if(mesh)mesh.visible=false;}
 function prepare(gliderGet,points){
  position.copy(points.towplane);initializeTowAircraft(fdm,position,airport,{pitch:9.7,groundOffset:1.03,headingDeg:site.runway.headingDeg});set('propulsion/set-running',-1);
  pilot=new EurofoxTowPilot(points.heading,site.circuit);visualDt=0;time=0;hasStarted=false;state='ready';mesh.visible=true;
  rope.reset(hookPosition(points.glider,gliderGet,3),hookPosition(position,get,-4));draw();return points.glider;
 }
 function draw(){if(!mesh)return;mesh.position.copy(position);mesh.rotation.set(-get('attitude/theta-rad'),Math.PI-get('attitude/psi-rad'),get('attitude/phi-rad'),'YXZ');line.visible=state!=='idle';const buffer=geometry.attributes.position;rope.nodes.forEach((node,i)=>buffer.setXYZ(i,node.p.x,node.p.y,node.p.z));buffer.needsUpdate=true;}
 function step(dt,glider,gliderGet,gliderSet,wind){
  if(state==='idle'||!fdm)return;
  const a=hookPosition(glider,gliderGet,3),b=hookPosition(position,get,-4);
  const force=rope.step(dt,a,b,{ground,wind});applyTowForce(gliderSet,gliderGet,force.a);applyTowForce(set,get,force.b);
  if(rope.broken)state='broken';
  if(state==='ready'){pilot.step(fdm,position,ground,dt,{started:false});draw();return;}
  time+=dt;pilot.step(fdm,position,ground,dt,{attached:rope.attached,started:hasStarted});
  set('atmosphere/wind-east-fps',wind.x/.3048);set('atmosphere/wind-north-fps',-wind.z/.3048);set('atmosphere/wind-down-fps',-wind.y/.3048);
  set('position/terrain-elevation-asl-ft',(airport.elevationM+ground(position.x,position.z))/.3048);
  if(!fdm.run()){release();state='failed';return;}
  position.x+=get('velocities/v-east-fps')*.3048*dt;position.z-=get('velocities/v-north-fps')*.3048*dt;position.y=get('position/h-sl-ft')*.3048-airport.elevationM;
  visualDt+=dt;
 }
 function render(){
  if(!visualDt||!visual)return;
  const c=visual.controls;
  c.setAilerons(get('fcs/aileron-cmd-norm'));c.setElevator(-get('fcs/elevator-pos-norm'));
  c.setRudder(get('fcs/rudder-pos-norm'));c.setPropellerRPM(get('propulsion/engine/propeller-rpm'));
  c.setGroundSpeed(get('gear/wow')>.5?get('velocities/vg-fps')*.3048:0);
  c.update(visualDt);visualDt=0;draw();
 }
 function release(){rope.release();if(state!=='idle')state='released';}
 function dispose(){disposed=true;reset();fdm?.destroy();fdm=null;mesh?.removeFromParent();visual?.dispose();line.removeFromParent();geometry.dispose();line.material.dispose();}
 return {load,prepare,reset,step,render,release,dispose,start(){if(state==='ready'){state='towing';hasStarted=true;}},get state(){return state;},get active(){return state!=='idle';},get waiting(){return state==='ready';},get attached(){return rope.attached;},get tensionN(){return rope.tension;},telemetry(){return {state,tensionN:rope.tension,broken:rope.broken,time,towplane:{x:position.x,y:position.y,z:position.z,speedKts:fdm?get('velocities/vc-kts'):0},ropeLengthM:rope.config.length};}};
}
