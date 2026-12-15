import {MathUtils,Quaternion,Vector3} from 'three';
import {bindCockpitInteraction} from '../../src/flight/instruments/cockpit-interaction.js';

const inward=new Vector3(0,-.1265,.9919).normalize();
const alongPanel=new Vector3(0,.9919,.1265).normalize();
const defaults={leftWiper:false,rightWiper:false,acl:false,breaker:true,flightBattery:1,comBattery:1};
const controls=[
 ['leftWiper','Left bug-wiper switch','Left outboard toggle lever','toggle'],
 ['rightWiper','Right bug-wiper switch','Left inboard toggle lever','toggle'],
 ['acl','Anti-collision light switch','Right fascia toggle lever','toggle'],
 ['breaker','Radio breaker','Right fascia rotary knob','pull'],
 ['flightBattery','Flight instruments battery','Left avionics selector','selector'],
 ['comBattery','COM battery','Right avionics selector','selector'],
 ['centreLeft','Left fascia pushbutton','Left centre pushbutton','push'],
 ['centreRight','Right fascia pushbutton','Right centre pushbutton','push'],
 ['motorStart','Deploy / stow sustainer','Engine start button','push'],
 ['motorPower','Sustainer power','Motor selector encoder','encoder'],
 ['motorLever','Sustainer power lever','Motor lever tab','lever'],
 ['isolation','High-voltage isolator','High-voltage isolation mushroom','pull'],
 ...Array.from({length:4},(_,i)=>['radioKey'+i,'Radio softkey '+(i+1),'ACD-57 top key','push',i]),
];
const normalized=name=>name.replace(/_/g,' ').replace(/\.(?=\d)/g,'').toLowerCase();

function findParts(model,stem){
 const matches=[],key=normalized('D-KLME new | '+stem);
 model.traverse(object=>{
  if(!object.isMesh||!object.userData.as33FreshInstrument)return;
  const name=normalized(object.name);
  if(name.startsWith(key)&&/^\d*$/.test(name.slice(key.length)))matches.push(object);
 });
 return matches;
}

function createMotion(object,kind){
 const geometry=object.geometry;
 geometry.computeBoundingBox();
 const centre=geometry.boundingBox.getCenter(new Vector3());
 if(kind==='toggle'){
  const vertices=geometry.attributes.position;
  const point=new Vector3();
  let back=-Infinity,front=Infinity;
  for(let i=0;i<vertices.count;i++){
   const depth=point.fromBufferAttribute(vertices,i).dot(inward);
   back=Math.max(back,depth);front=Math.min(front,depth);
  }
  centre.addScaledVector(inward,back-(back-front)*.18-centre.dot(inward));
 }
 const position=object.position.clone(),rest=object.quaternion.clone();
 return (axis,angle,shift)=>{
  const turn=new Quaternion().setFromAxisAngle(axis,angle);
  object.quaternion.copy(rest).multiply(turn);
  object.position.copy(position).add(centre.clone().sub(centre.clone().applyQuaternion(turn)).applyQuaternion(rest)).add(shift);
 };
}

export function createAS33PanelControls(model,{navigation,radioCompass,drive,onElectrical=()=>{},invalidate=()=>{}}){
 const state={...defaults};
 const motions=new Map(),hits=new Map(),pressed=new Set();
 const zero=new Vector3(),toggleAxis=new Vector3(1,0,0);
 let lastControl='',onChange=()=>{},lastPower,lastIsolation;
 for(const [id,label,stem,kind,index=0] of controls){
  const object=findParts(model,stem)[index];
  if(!object)continue;
  const parts=[object];
  if(id==='isolation')parts.push(...findParts(model,'Isolation button reset arrow'));
  if(id.startsWith('radioKey'))parts.push(...findParts(model,'ACD-57 top key marking').slice(index,index+1));
  motions.set(id,parts.map(part=>createMotion(part,kind)));
  for(const part of parts)hits.set(part,{id,label,rotate:['selector','encoder','lever'].includes(kind)});
 }
 if(!motions.has('flightBattery'))return null;
 function pose(id,axis=inward,angle=0,shift=zero){
  for(const move of motions.get(id)??[])move(axis,angle,shift);
 }
 function refresh(){
  for(const id of ['leftWiper','rightWiper','acl'])pose(id,toggleAxis,state[id] ? -.40 : 0);
  for(const id of ['flightBattery','comBattery'])pose(id,inward,(state[id]-1)*.70);
  pose('breaker',inward,0,inward.clone().multiplyScalar(state.breaker?0:-.0024));
  syncDrive();
  for(const id of ['centreLeft','centreRight','motorStart','radioKey0','radioKey1','radioKey2','radioKey3']){
   pose(id,inward,0,inward.clone().multiplyScalar(pressed.has(id)?.0009:0));
  }
 }
 function syncDrive(){
  const power=drive?.command??0,isolated=Boolean(drive?.isolated);
  if(power===lastPower&&isolated===lastIsolation)return;
  lastPower=power;lastIsolation=isolated;
  pose('isolation',inward,0,inward.clone().multiplyScalar(isolated?.002:0));
  pose('motorPower',inward,power*4.5);
  pose('motorLever',inward,0,alongPanel.clone().multiplyScalar(-.032*(1-power)));
 }
 function electrical(){
  navigation.powered=state.flightBattery!==0;
  radioCompass?.setPowered(state.comBattery!==0&&state.breaker);
  onElectrical(navigation.powered);
 }
 function action(id,gesture='click',direction=1){
  if(!motions.has(id))return false;
  if(id==='leftWiper'||id==='rightWiper'||id==='acl'||id==='breaker')state[id]=!state[id];
  else if(id==='flightBattery'||id==='comBattery'){
   state[id]=gesture==='rotate'?MathUtils.clamp(state[id]+direction,0,2):(state[id]+1)%3;
  }else if(id==='isolation')drive?.setIsolated(!drive.isolated);
  else if(id==='motorStart')drive?.toggle();
  else if(id==='motorPower'||id==='motorLever'){
   if(gesture==='rotate')drive?.adjust(direction*.05);
   else return false;
  }
  lastControl=controls.find(control=>control[0]===id)[1];
  electrical();refresh();invalidate();onChange();return true;
 }
 const timers=new Map();
 function actuate(id,gesture,direction){
  if(!action(id,gesture,direction))return false;
  if(gesture==='click'&&controls.some(c=>c[0]===id&&c[3]==='push')){
   clearTimeout(timers.get(id));pressed.add(id);refresh();invalidate();
   timers.set(id,setTimeout(()=>{pressed.delete(id);timers.delete(id);refresh();invalidate();},190));
  }
  return true;
 }
 electrical();refresh();
 return {state,syncDrive,actuate,get lastControl(){return lastControl;},resolve:object=>hits.get(object),
  onChange(callback){onChange=callback;},
  reset(){
   Object.assign(state,defaults);lastControl='';
   for(const timer of timers.values())clearTimeout(timer);
   timers.clear();pressed.clear();electrical();refresh();invalidate();onChange();
  },
  dispose(){for(const timer of timers.values())clearTimeout(timer);timers.clear();}
 };
}

export function bindAS33PanelInteraction(canvas,{model,panelControls},{camera,active}={}){
 if(!panelControls)return ()=>{};
 return bindCockpitInteraction(canvas,{model,camera,active,resolve:panelControls.resolve,
  ignore:o=>Boolean(o.userData.as33Glass||o.userData.instrumentGlass||/cast acrylic/i.test(o.material?.name??'')),
  execute(control,gesture,direction){panelControls.actuate(control.id,gesture,direction);}
 });
}
