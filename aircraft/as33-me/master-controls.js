import {MathUtils,Vector3,Quaternion} from 'three';
import {bindCockpitInteraction} from '../../src/flight/instruments/cockpit-interaction.js';
import {defaults,bus,changeRadio,tankLimits} from './master-systems.js';

const {clamp}=MathUtils,normal=new Vector3(0,-.157,1).normalize(),up=new Vector3(0,1,.157),xAxis=new Vector3(1,0,0);
const suffix=i=>i?'.00'+i:'';
const percent=value=>Math.round(value*100)+'%';
function articulation(parts,origin=parts[0]){
 origin.geometry.computeBoundingBox();
 const centre=origin.geometry.boundingBox.getCenter(new Vector3());
 const entries=parts.map(o=>({o,q:o.quaternion.clone(),p:o.position.clone()}));
 const turn=new Quaternion(),delta=new Vector3();
 return (angle=0,travel=0,axis=normal,along=normal)=>{
  turn.setFromAxisAngle(axis,angle);
  for(const {o,q,p} of entries){
   delta.copy(centre).applyQuaternion(turn).negate().add(centre).addScaledVector(along,travel);
   o.position.copy(p).add(delta.applyQuaternion(q));o.quaternion.copy(q).multiply(turn);
  }
 };
}
export function masterControls({model,node,s,drive,nav,commands,display}){
 const hits=new Map(),ids=new Map(),motions={},angles={},timers=new Map();
 let notice=()=>{},open=()=>{},invalidate=()=>{},lastControl='';
 function bind(id,label,parts,action,options={}){
  const control={id,label,action,...options};
  if(typeof s[id]==='boolean')control.readout=()=>s[id]?'On':'Off';
  if(id==='flightBattery'||id==='comBattery')control.readout=()=>selectorName[s[id]];
  if(id==='motorLever')control.readout=()=>percent(drive.command);
  if(id==='vent'||id==='nozzle')control.readout=()=>percent(id==='vent'?s.vent:s.nozzleFlow);
  if(id==='canopy')control.readout=()=>drive.launch?(drive.launch.locked?'Locked':drive.launch.open?'Open':'Unlocked'):'';
  ids.set(id,control);
  for(const part of parts)hits.set(typeof part==='string'?node(part):part,control);
  return control;
 }
 function motion(id,...names){return motions[id]=articulation(names.map(node));}
 function press(id,distance=.001){
  if(!motions[id])return;
  clearTimeout(timers.get(id));motions[id](0,distance);
  timers.set(id,setTimeout(()=>{motions[id]();timers.delete(id);invalidate()},145));
 }
 function turn(id,d){angles[id]=(angles[id]??0)+d*Math.PI/12;motions[id](angles[id]);}
 function electrical(){
  s.flightPowered=!s.jettisoned&&bus(s,s.flightBattery);
  s.radioPowered=!s.jettisoned&&bus(s,s.comBattery)&&s.breaker;
  if(!s.radioPowered)s.ptt=false;
  if(nav.powered!==s.flightPowered){
   nav.powered=s.flightPowered;
   if(nav.powered)nav.action('key4',1);
  }
  drive.setIsolated(s.jettisoned||s.isolated||!s.motorBus||!s.motorFuse);
 }
 const rotary={rotate:true,mouseStep:true};
 const drag=(fn,stop)=>({rotate:true,drag:fn,end:stop});
 const selectorName=['Off','Main','Reserve'];
 function refresh(){
  for(const key of ['leftWiper','rightWiper','acl'])motions[key](s[key]?(key==='acl'?0:.71):key==='acl'?-.71:0,0,xAxis);
  motions.breaker(0,s.breaker?0:-.003);
  motions.motorFuse(0,s.motorFuse?0:-.003);
  motions.motorBus(s.motorBus?0:.36,0,xAxis);
  motions.flightBattery((s.flightBattery-1)*Math.PI/3);
  motions.comBattery((s.comBattery-1)*Math.PI/3);
  motions.mainBus(0,s.mainBus?0:-.0015);
  motions.reserveBus(0,s.reserveBus?0:-.0015);
  motions.isolated(s.isolated?.32:0,s.isolated?.004:0);
  motions.strap(0,s.strap?0:.012,normal,up);
  motions.seatHeight((s.seatHeight-.5)*.6,0,xAxis);
 }
 function syncDrive(){
  motions.motorLever(0,.037*drive.command,normal,up);
 }
 function activate(control,gesture,d=1){
  const result=control.action(d,gesture);
  if(result===false)return false;
  electrical();refresh();syncDrive();display.refresh();invalidate();
  lastControl=control.label;
  if(typeof result==='string')notice(control.label+' · '+result);
  return true;
 }
 bind('screen','LX9070',['lx9070'],()=>open(),{screen:true});
 for(const id of ['volume','mode','zoom','page']){
  const parts=['cap','line','wheel','seat'].map(n=>'LX9070 '+id+' '+n);
  motion(id,...parts.slice(0,3));
  bind(id,'LX9070 · '+id.toUpperCase(),parts,d=>{if(nav.action(id,d))turn(id,d);},rotary);
 }
 for(let i=1;i<=8;i++){
  const key='key'+i,mesh='LX9070 '+key;
  motion(key,mesh);
  bind(key,'LX9070 · Key '+i+(i===4?' / Power':''),[mesh],(d,g)=>{
   press(key);nav.action(g==='hold'?'powerHold':key,d);
  },{canHold:i===4});
 }
 for(const [i,id] of ['leftWiper','rightWiper','acl'].entries()){
  const parts=['Toggle lever','Toggle socket','Toggle nut','Toggle bush','Toggle washer'].map(n=>n+suffix(i));
  motions[id]=articulation([node(parts[0])],node(parts[1]));
  bind(id,['Left wing cleaner','Right wing cleaner','Anti-collision light'][i],parts,()=>{
   s[id]=!s[id];return i<2?(s[id]?'Cleaning':'Returning'):(s[id]?'On':'Off');
  });
 }
 for(const [i,id] of ['flightBattery','comBattery'].entries()){
  const names=['Selector grip','Selector pointer','Selector socket','Selector ferrule'].map(n=>n+suffix(i));
  motion(id,...names.slice(0,2));
  bind(id,i?'Radio supply':'Flight instruments',[...names,'selector-'+i],(d,g)=>{
   s[id]=g==='rotate'?clamp(s[id]+d,0,2):(s[id]+d+3)%3;
   return selectorName[s[id]];
  },rotary);
 }
 for(const [i,id] of ['mainBus','reserveBus'].entries()){
  const names=['Button cap','Button rim','Button ferrule','Button shadow'].map(n=>n+suffix(i));
  motion(id,names[0]);
  bind(id,i?'Reserve bus':'Main bus',names,()=>{s[id]=!s[id];return s[id]?'On':'Off';});
 }
 for(const [id,label,parts] of [
  ['breaker','Radio breaker',['Avionics breaker button','fuse-10']],
  ['isolated','Emergency stop',['Emergency stop','Isolator barrel']],
  ['motorFuse','Motor breaker',['CU34 main button','fuse-15']],
  ['motorBus','CU-34 master',['CU34 breaker tongue','CU34 red rib','CU34 red rib.001','CU34 red rib.002']]
 ]){
  motion(id,...parts);
  bind(id,label,parts,()=>{s[id]=!s[id];return id==='isolated'?(s[id]?'Isolated':'Reset'):s[id]?'On':'Off';});
 }
 for(let i=0;i<4;i++){
  const id='radioKey'+i,parts=['ACD57 softkey '+(i+1),'acd-key'+i];
  motion(id,...parts);bind(id,['Volume','Channel / exchange','Transponder','Barometric setting'][i],parts,d=>{
   press(id);return changeRadio(s,id,d,false);
  });
 }
 for(const id of ['fine','coarse']){
  const parts=id==='fine'?['ACD57 inner knob','ACD57 push cap']:['ACD57 outer knob'];
  motion(id,...parts);
  bind(id,id==='fine'?'Fine tuning / exchange':'Coarse tuning / mode',parts,(d,g)=>{
   if(!changeRadio(s,id,d,g==='rotate'))return false;
   if(g==='rotate')turn(id,d);else press(id);
  },{rotate:true});
 }
 bind('exchange','Swap active and standby',['acd57'],()=>changeRadio(s,'exchange',1,false));
 const adjustMC=d=>{
  const value=clamp(Math.round((nav.mc+d*.1)*10)/10,0,5);
  commands('mc',value);nav.mc=value;nav.needsDisplay=true;
  return value.toFixed(1)+' m/s';
 };
 for(let i=0;i<3;i++){
  const parts=['V8 side button '+(i+1),'v8-key'+i],id='v8-'+i;
  motion(id,...parts);
  bind(id,['MacCready up','V8 page','MacCready down'][i],parts,()=>{
   press(id);if(!s.flightPowered)return false;
   if(i!==1)return adjustMC(i===0?1:-1);
   s.varioPage=1-s.varioPage;
  });
 }
 bind('vario','Vario / netto',['vario','Rear speed switch'],()=>{s.cruise=!s.cruise;return s.cruise?'Netto':'Vario';});
 motion('start','CU34 starter');
 bind('start','Motor deploy / stow',['CU34 starter','CU34 starter lip'],()=>{
  press('start');if(!drive.toggle())return drive.isolated?'Isolated':'Lock canopy first';
  return drive.extended?'Deploying':'Stowing';
 });
 function power(delta){
  if(drive.isolated||!drive.extended)return drive.isolated?'Isolated':'Deploy first';
  drive.adjust(delta);syncDrive();return percent(drive.command);
 }
 const lever=['CU34 throttle grip','CU34 throttle blade','CU34 throttle shaft'];
 motion('motorLever',...lever);
 bind('motorLever','Motor power',lever,d=>power(d*.05),drag((dx,dy)=>power(-dy/150)));
 motion('motorEncoder','CU34 OK wheel');
 bind('motorEncoder','Motor power / page',['CU34 OK wheel','CU34 OK socket'],(d,g)=>{
  if(g==='rotate'){turn('motorEncoder',d);return power(d*.05);}
  press('motorEncoder');s.motorPage=1-s.motorPage;
 },{rotate:true});
 bind('motorDisplay','CU-34 page',['cu34-lcd'],()=>{s.motorPage=1-s.motorPage;});


 // Airframe and side consoles. Keyboard, gamepad and cockpit picks share the same commands.
 const tagged=re=>{
  const parts=[];model.traverse(o=>{if(o.isMesh&&re.test(o.userData.name||o.name.replaceAll('_',' ')))parts.push(o);});
  return parts;
 };
 const latches=[];
 for(const [i,side] of ['Port','Starboard'].entries()){
  const red=node(side+' red canopy release pivot.002');
  const white=node(side+' white canopy latch pivot.002');
  const parked=red.quaternion.clone(),parts=[];
  white.traverse(o=>{if(o.isMesh)latches.push(o);});
  red.traverse(o=>{if(o.isMesh)parts.push(o);});
  const id='release'+side;
  motions[id]=()=>{red.quaternion.copy(parked);if(s.released[i])red.rotateX(-1.2);};
  bind(id,side+' emergency canopy release',parts,()=>{
   s.released[i]=!s.released[i];motions[id]();
   if(s.released.every(Boolean)){
    s.jettisoned=true;commands('jettison');
    return 'Canopy released · restart to restore';
   }
   return s.released[i]?'Armed · other red handle releases canopy':'Secured';
  });
 }
 bind('canopy','White canopy latches',latches,()=>commands('canopy'));
 function setSeat(key,value,save=true){
  if((key!=='seatHeight'&&key!=='backrest')||!Number.isFinite(value))return;
  s[key]=clamp(value,0,1);
  refresh();invalidate();
  if(save)commands('seat',[s.seatHeight,s.backrest]);
  return percent(s[key]);
 }
 const slider=(key,d)=>{s[key]=clamp(s[key]+d,0,1);return percent(s[key]);};
 bind('vent','Sliding window',tagged(/Vent \| (pull|clear|catch|inlet|scoop)|Port vent \| curved sliding/i),
  (d,g)=>g==='click'?slider('vent',s.vent>.5?-1:1):slider('vent',d*.1),drag((dx,dy)=>slider('vent',(-dx+dy)/160)));
 bind('nozzle','Air outlet · drag to aim',tagged(/^R2 Jet (control|spindle|throat|vane|swivelling)/),
  (d,g)=>slider('nozzleFlow',g==='rotate'?d*.1:s.nozzleFlow>.5?-1:1),drag((dx,dy)=>{
   slider('nozzleYaw',dx/130);slider('nozzlePitch',-dy/130);
  }));
 bind('gear','Landing gear',['Gear lever','Gear lever shank','Gear slider','Gear lever ferrule'],()=>commands('gear'));
 bind('tow','Tow release',['Yellow release toggle','Toggle band','Tow rod'],()=>commands('tow'));
 let flapTravel=0;
 bind('flap','Flaps',['Flap handgrip','Flap lever neck','White index','Selector carriage'],d=>commands('flap',d),drag((dx,dy)=>{
  flapTravel+=dy;
  const steps=Math.trunc(flapTravel/24);
  if(steps){flapTravel-=steps*24;commands('flap',steps);}
 },()=>{flapTravel=0;}));
 bind('brake','Airbrakes',['Airbrake handle','Brake elbow'],(d,g)=>commands('brake',g==='click'?null:d*.05),drag((dx,dy)=>commands('brake',dy/160)));
 bind('trim','Pitch trim',['Trim knob','Green trim paddle','Trim paddle tip'],d=>commands('trim',d*.035),drag((dx,dy)=>commands('trim',-dy/220)));
 bind('recline','Backrest',['Recline pull bar','Backrest ratchet paddle','Recline link'],d=>setSeat('backrest',s.backrest+d*.1),drag((dx,dy)=>setSeat('backrest',s.backrest+dy/170)));
 motion('seatHeight','Adjustment lever','Adjustment knob');
 bind('seatHeight','Seat height',['Adjustment lever','Adjustment knob'],d=>setSeat('seatHeight',s.seatHeight+d*.1),rotary);
 motion('strap','Release bar');
 bind('strap','Harness',['Release bar',...tagged(/^R2 Rotary harness buckle/)],()=>{s.strap=!s.strap;return s.strap?'Fastened':'Released';});
 for(let i=0;i<3;i++){
  const group=['Outer wing','Inner wing','Tail'][i];
  bind('water'+i,group+' ballast',['Valve switch'+suffix(i),'Valve tip'+suffix(i),'Valve collar'+suffix(i)],(d,g)=>{
   s.water[i]=g==='rotate'?clamp(s.water[i]+d*.5,0,1):(s.water[i]+(d>0?.5:1))%1.5;
   return ['Shut','Off','Open'][s.water[i]*2]+' · '+s.tanks[i].toFixed(1)+' L';
  },rotary);
 }
 bind('fill','Ballast · ground service',['Ballast graphics','Ballast bezel','Ballast support',...Array.from({length:5},(_,i)=>'Valve indicator '+(i+1))],d=>{
  if(!s.ground)return s.tanks.map(v=>v.toFixed(1)).join(' / ')+' L · fill when parked';
  s.tanks=tankLimits.map((limit,i)=>clamp(s.tanks[i]+limit*d/4,0,limit));
  return s.tanks.reduce((a,b)=>a+b,0).toFixed(1)+' L';
 },rotary);
 const stick=(x,y)=>commands('stick',[clamp(x/115,-1,1),clamp(-y/115,-1,1)]);
 bind('stick','Stick · drag to fly',['Right hand palm and crown','Upper leather sleeve','Switch bezel','Printed switch plate'],
  ()=>stick(0,0),{drag:(dx,dy,x,y)=>stick(x,y),end:()=>stick(0,0)});
 for(let i=0;i<2;i++){
  const id='pedal'+i,sign=i===0?-1:1;
  const ctl=bind(id,i?'Left pedal':'Right pedal',[],()=>{},{
   down:()=>commands('pedal',sign),end:()=>commands('pedal',0),
   drag:(dx,dy,x,y)=>commands('pedal',sign*clamp(-y/90,0,1))
  });
  node('Pedal '+(i?'L':'R')).traverse(o=>{if(o.isMesh)hits.set(o,ctl);});
 }
 for(const [mesh,id] of [['Page left','prev'],['Page right','next'],['Function','fn'],['Cancel','cancel'],['Joystick','joy']]){
  motion(id,mesh);
  bind(id,'Stick · '+mesh,[mesh,mesh+' socket'],(d,g)=>{
   press(id);nav.action(id==='joy'&&g==='click'?'key1':id==='fn'?'mode':id==='cancel'?'key8':'page',id==='prev'?-d:d);
  },id==='joy'?{rotate:true}:{});
 }
 motion('ptt','PTT');
 bind('ptt','Push to talk',['PTT','PTT socket'],()=>{},{
  down:()=>{s.ptt=s.radioPowered;motions.ptt(0,.001);display.refresh();invalidate();},
  end:()=>{s.ptt=false;motions.ptt();display.refresh();invalidate();}
 });
 function reset(){
  for(const timer of timers.values())clearTimeout(timer);
  timers.clear();lastControl='';
  Object.assign(s,defaults());
  for(const m of Object.values(motions))m();
  for(const id of Object.keys(angles))angles[id]=0;
  electrical();refresh();syncDrive();
 }
 reset();
 return {state:s,syncDrive,reset,setSeat,resolve:o=>hits.get(o),ids,get lastControl(){return lastControl;},
  actuate(id,gesture='click',d=1){const ctl=ids.get(id);return !!ctl&&activate(ctl,gesture,d);},
  connect(canvas,{camera,active,onScreen,feedback,draw,pickPanel}){
   open=onScreen;notice=feedback??(()=>{});invalidate=draw??(()=>{});
   return bindCockpitInteraction(canvas,{camera,active,model,pickPanel,resolve:o=>hits.get(o),
    ignore:o=>!hits.has(o)&&(o.userData.as33Glass||o.userData.instrumentGlass||o.material?.transmission>0||o.parent?.name==='WOOL_THREAD_3D'),
    includeGlassLayer:true,consumeDoubleClick:true,execute:activate});
  },
  dispose(){for(const timer of timers.values())clearTimeout(timer);timers.clear();}
 };
}

