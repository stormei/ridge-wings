import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareArcus} from '../../src/aircraft/arcus/arcus-s-aircraft.js';
import {loadArcusSurfaceTextures} from '../../src/aircraft/arcus/arcus-surface-textures.js';
import {loadAuthoredDiscus} from '../../src/aircraft/discus/discus2b-aircraft.js';
import {finishDiscus2b} from '../../src/aircraft/discus/discus2b-finish.js';
import {loadEurofox} from '../../src/aircraft/powered/eurofox2k-aircraft.js';

const names={arcus:'Arcus S',discus2b:'Discus-2b',eurofox2k:'Eurofox 2K'};

export async function inspectAircraft(id,{scene,camera,controls,renderer,el,draw,seatButton}){
 if(!Object.hasOwn(names,id))throw Error('Unknown inspection aircraft');
 document.querySelector('h1').textContent=names[id];
 document.title=names[id]+' · Model viewer';
 const loader=new GLTFLoader(),options={anisotropy:renderer.capabilities.getMaxAnisotropy()};
 let api;
 if(id==='arcus'){
  const [asset,surface]=await Promise.all([loader.loadAsync('/models/arcus-s/arcus-s-lod0.glb'),loadArcusSurfaceTextures()]);
  api=prepareArcus(asset.scene,{...options,exteriorSurface:surface});
 }else if(id==='discus2b'){
  api=await loadAuthoredDiscus(loader,options);
  finishDiscus2b(api.model,{compositedGlass:false});
 }else api=await loadEurofox(loader,{...options,rotationY:0});
 scene.add(api.model);
 const bounds=new THREE.Box3().setFromObject(api.model,true);
 const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
 const eye=id==='arcus'?api.getPilotEye(0):api.getPilotEye();
 const forward=Math.sign(eye.z-center.z)||1;
 function aim(target,x,y,z){
  controls.target.copy(target);
  camera.position.copy(target).add(new THREE.Vector3(x,y,z*forward));
  controls.update();draw();
 }
 function part(pattern,fallback){
  let match;
  api.model.traverse(node=>{if(!match&&node.isMesh&&pattern.test(node.name))match=node;});
  return match?new THREE.Box3().setFromObject(match,true).getCenter(new THREE.Vector3()):fallback;
 }
 const offset=(x,y,z)=>center.clone().add(new THREE.Vector3(x,y,z*forward));
 const tail=part(/rudder.skin|geometry_rudder\b/i,offset(0,0,-size.z*.43));
 const wheel=part(/main.wheel.(bearing|rim)|gear_wheel.*(rubber|tyre)|geometry_main_wheel/i,offset(0,-size.y*.35,0));
 const root=part(/wing_root_fairing_r/i,offset(.4,0,.1));
 function full(){
  const distance=Math.max(size.x,size.z)*Math.max(1,1.65/camera.aspect);
  aim(center,distance*.52,distance*.32,distance*.95);
 }
 el('full').onclick=full;
 el('nose').onclick=()=>aim(eye,2.7,.9,2.7);
 el('root').onclick=()=>aim(root,1.9,.9,1.55);
 el('panel').onclick=()=>aim(eye.clone().add(new THREE.Vector3(0,-.13,.53*forward)),0,.13,-.53);
 seatButton.onclick=()=>aim(eye.clone().add(new THREE.Vector3(0,-.32,0)),.85,1,-.65);
 el('undercarriage').onclick=()=>aim(wheel,.95,-.24,.65);
 el('tail').onclick=()=>aim(tail,2.8,.5,1.6);
 el('tailroot').onclick=()=>aim(offset(0,0,-size.z*.38),1.65,.45,.65);
 const tailwheel=part(/tail.?wheel.*(tire|tyre)|geometry_tail_wheel/i,null);
 el('tailwheel').hidden=!tailwheel;
 if(tailwheel)el('tailwheel').onclick=()=>aim(tailwheel,.62,.1,.43);

 const visible=(key,value)=>{el(key).closest('label').hidden=!value;};
 visible('rolling',false);
 visible('gearUp',typeof api.controls.setGear==='function');
 visible('flaps',id!=='discus2b');
 visible('brake',id!=='eurofox2k');
 const opening=el('canopy');
 opening.closest('label').firstChild.textContent=id==='eurofox2k'?'Doors ':'Canopy ';
 opening.replaceChildren(new Option('Closed','0'),new Option('Open','1'));
 const flaps=el('flaps');
 flaps.replaceChildren(...(id==='arcus'?[-1,-.67,-.33,0,.33,.67,1]:[0,.5,1]).map(value=>new Option(value===0?'Neutral':Math.round(value*100)+'%',value)));
 flaps.value='0';
 function pose(){
  const value=key=>Number(el(key).value);
  const a=value('roll'),e=value('pitch'),r=value('yaw'),c=value('canopy'),f=value('flaps');
  if(id==='arcus'){
   const ctl=api.controls;
   ctl.setAilerons(a);ctl.setElevator(e);ctl.setRudder(r);api.setSticks(a,e);
   ctl.setGear(Number(el('gearUp').checked));ctl.setAirbrakes(value('brake'));ctl.setFlaps(f);
   ctl.setCanopy(c);api.canopy?.setOpen(Boolean(c));
  }else api.update({aileron:a,elevator:e,rudder:r,airbrake:value('brake'),flaps:f,canopyOpen:c,doorL:c,doorR:c});
  draw();
 }
 el('inputs').oninput=pose;
 el('centre').onclick=()=>{for(const key of ['roll','pitch','yaw'])el(key).value=0;pose();};
 el('inputs').disabled=false;el('status').hidden=true;
 full();pose();
}
