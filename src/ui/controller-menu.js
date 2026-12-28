import './controller-menu.css';
import {controlGroups} from './flight-help.js';
import {INPUT_ACTIONS,INPUT_STORAGE,axisInput,defaultButtons,loadInputSettings,readControllers,selectController} from '../flight/input-settings.js';
import {defaultRumble,rumbleStrength,hasTriggerRumble,playRumble,rumbleActuator,stopRumble,testDuration,testSignal} from '../flight/gamepad-feedback.js';

const pages={
 buttons:['Button assignments','M8 6h8c3 0 4 2 5 6l1 5c.5 3-2 4-4 2l-3-3H9l-3 3c-2 2-4.5 1-4-2l1-5c1-4 2-6 5-6zM6 11h4m-2-2v4m7-1h.1m2-2h.1'],
 axes:['Axes & calibration','M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 4h4v4H7zm6 6h4v4h-4zm-4 6h4v4H9z'],
 feedback:['Force feedback','M2 12h3l2-6 4 13 3-15 3 12 2-4h3'],
 keyboard:['Keyboard shortcuts','M2 5h20v14H2zM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8']
};
const groups=[
 ['Flight & view',['start','restart','pause','view','recenter','assistant']],
 ['Aircraft systems',['gear','wheelBrake','flapsDown','flapsUp']],
 ['Pitch trim',['trimUp','trimDown','trimReset']]
];
const xboxButtons=['A','B','X','Y','LB','RB','LT','RT','View','Menu','Left stick','Right stick','D-pad up','D-pad down','D-pad left','D-pad right','Xbox'];
const percentage=value=>Math.round(value*100)+'%';
const pressed=pad=>pad.buttons.map(button=>button.pressed||button.value>.55);

function element(tag,text,className){
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(className)node.className=className;
 return node;
}
function button(label,action,className){
 const node=element('button',label,className);
 node.type='button';
 node.onclick=action;
 return node;
}

function range(parent,id,title,value,max,step,change){
 const row=element('div',undefined,'control-range'),label=element('label',title);
 const slider=document.createElement('input'),output=document.createElement('output');
 slider.type='range';slider.min=0;slider.max=max;slider.step=step;slider.value=Math.round(value*100);
 slider.id=label.htmlFor=id;output.htmlFor.add(id);
 function refresh(){output.textContent=id==='input-rumble'&&slider.value==='0'?'Off':slider.value+'%';}
 slider.oninput=()=>{refresh();change(+slider.value/100);};
 refresh();
 row.append(label,slider,output);
 parent.append(row);
 return slider;
}

export function createControlsMenu(host,{inFlight=false,immersion,immersionPanel}={}){
 let config=loadInputSettings(),selected=null,profile=null,page='input',key='',frame,last=0;
 let previous=[],learning=null,testing=null,updateButtons=null,meters=[];
 host.classList.add('controller-menu');
 host.innerHTML=`
  <div class="control-home">
   <div class="control-fields">
    <label>Flight input<select id="input-mode">
     <option value="auto">Automatic</option><option value="keyboard">Keyboard</option>
     <option value="joystick">Joystick / gamepad</option>
    </select></label>
    <label>Controller<select id="input-device"></select></label>
   </div>
   <p class="control-status" role="status"></p>
   <div class="control-links"></div>
  </div>
  <div class="control-detail" hidden>
   <button type="button" class="control-back">← Back to input</button>
   <h2 tabindex="-1"></h2>
   <p class="control-device"></p>
   <div class="control-body"></div>
  </div>
  <p class="control-error" role="alert" hidden></p>`;
 const find=selector=>host.querySelector(selector);
 const mode=find('#input-mode'),device=find('#input-device'),status=find('.control-status');
 const home=find('.control-home'),detail=find('.control-detail'),links=find('.control-links');
 const back=find('.control-back'),title=find('h2'),body=find('.control-body'),error=find('.control-error');
 mode.value=config.mode;
 function save(){
  try{
   localStorage.setItem(INPUT_STORAGE,JSON.stringify(config));
   window.dispatchEvent(new Event('flightline-input-changed'));
   error.hidden=true;
  }catch{error.hidden=false;error.textContent='Browser storage unavailable. Changes could not be saved.';}
 }
 function saveProfile(){config.profiles[selected.id]=profile;save();}
 function endTest(){
  if(testing){stopRumble(testing.actuator);testing=null;}
 }
 function cancel(){
  learning=null;
  updateButtons?.();
  endTest();
 }
 function link(id,summary){
  const [label,path]=pages[id];
  const node=button('',()=>show(id),'control-link');
  node.dataset.open=id;
  node.setAttribute('aria-label',label);
  node.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
  node.append(element('strong',label),element('span',summary));
  links.append(node);
 }
 function showHome(){
  links.replaceChildren();
  if(selected){
   const count=Object.values(profile.buttons).filter(i=>i>=0&&i<selected.buttons.length).length;
   if(selected.buttons.length)link('buttons',count+' of '+Object.keys(INPUT_ACTIONS).length+' assigned');
   if(selected.axes.length)link('axes',percentage(profile.deadzone)+' dead zone');
   const actuator=rumbleActuator(selected);
   if(actuator){
    const strength=rumbleStrength(config,selected.id);
    link('feedback',strength?percentage(strength)+(hasTriggerRumble(actuator)?' · Grips and triggers':' · Grips'):'Off');
   }
  }
  link('keyboard','View keys');
 }
 function show(next,focus=true){
  const from=page;
  updateButtons=null;cancel();meters=[];
  page=next;host.dataset.controlPage=page;
  home.hidden=page!=='input';detail.hidden=!home.hidden;
  body.replaceChildren();
  if(page==='input'){
   showHome();
   if(focus)(find('[data-open="'+from+'"]')??mode).focus();
  }else{
   title.textContent=pages[page][0];
   find('.control-device').textContent=page==='keyboard'?'Keyboard shortcuts also work with a connected controller.':selected.id;
   if(page==='buttons')showButtons();
   if(page==='axes')showAxes();
   if(page==='feedback')showFeedback();
   if(page==='keyboard')showKeyboard();
   if(focus)title.focus();
  }
 }
 back.onclick=()=>show('input');
 function showKeyboard(){
  for(const [name,entries] of controlGroups){
   const list=element('dl');
   for(const [key,description] of entries)list.append(element('dt',key),element('dd',description));
   body.append(element('h3',name),list);
  }
 }
 function showButtons(){
  const help=element('p','Select a binding, then press the controller button you want to use.','control-help');
  const message=element('p','','control-message');
  message.setAttribute('role','status');
  body.append(help,message);
  const rows=new Map();
  const name=index=>{
   if(index<0)return 'Assign button';
   if(index>=selected.buttons.length)return 'Unavailable · '+(index+1);
   return /xbox/i.test(selected.id)&&selected.mapping==='standard'&&xboxButtons[index]||'Button '+(index+1);
  };
  updateButtons=(notice='')=>{
   message.textContent=notice;
   for(const [action,{assign,clear}] of rows){
    const index=profile.buttons[action],waiting=action===learning;
    assign.textContent=waiting?'Press a button…':name(index);
    assign.setAttribute('aria-pressed',String(waiting));
    clear.textContent=waiting?'Cancel':'Clear';
    clear.setAttribute('aria-label',clear.textContent+' '+INPUT_ACTIONS[action]);
    clear.disabled=index<0&&!waiting;
   }
  };
  for(const [group,actions] of groups){
   body.append(element('h3',group));
   for(const action of actions){
    const label=INPUT_ACTIONS[action],row=element('div',undefined,'control-binding');
    const assign=button('',()=>{
     if(learning===action){cancel();return;}
     learning=action;
     previous=pressed(selected);
     updateButtons('Press a button for “'+label+'”. Escape cancels.');
    });
    assign.setAttribute('aria-label','Assign '+label);
    const clear=button('Clear',()=>{
     if(learning===action){cancel();assign.focus();return;}
     learning=null;profile.buttons[action]=-1;
     saveProfile();updateButtons(label+' cleared.');assign.focus();
    },'control-clear');
    rows.set(action,{assign,clear});
    row.append(element('span',label),assign,clear);
    body.append(row);
   }
  }
  updateButtons();
 }
 function learn(){
  const current=pressed(selected);
  const index=current.findIndex((down,i)=>down&&!previous[i]);
  previous=current;
  if(index<0)return;
  const action=learning,bindings=profile.buttons;
  const old=Object.keys(bindings).find(key=>bindings[key]===index&&key!==action);
  if(old)bindings[old]=-1;
  bindings[action]=index;learning=null;
  saveProfile();
  updateButtons(INPUT_ACTIONS[action]+' assigned.'+(old?' Removed from '+INPUT_ACTIONS[old]+'.':''));
 }
 function showAxes(){
  range(body,'input-deadzone','Dead zone',profile.deadzone,40,1,value=>{
   profile.deadzone=value;saveProfile();
  });
  body.append(element('p','Move each control to check its live response.','control-help'));
  const standard=selected.mapping==='standard';
  const defaults={aileron:standard?2:0,elevator:standard?3:1,rudder:standard?0:2,power:standard?-1:3};
  for(const [id,label] of Object.entries({aileron:'Roll',elevator:'Pitch',rudder:'Rudder',power:'Throttle / airbrake'})){
   const row=element('div',undefined,'control-axis');
   const text=element('label',label),axis=document.createElement('select');
   const reverse=document.createElement('input'),invert=element('label',' Reverse');
   axis.id=text.htmlFor='input-axis-'+id;
   axis.add(new Option('Default','default'));axis.add(new Option('Unassigned','-1'));
   for(let i=0;i<selected.axes.length;i++)axis.add(new Option('Axis '+(i+1),String(i)));
   const existing=profile.axes[id];
   if(existing?.index>=selected.axes.length)axis.add(new Option('Unavailable · '+(existing.index+1),String(existing.index)));
   axis.value=existing?String(existing.index):'default';
   reverse.type='checkbox';reverse.checked=existing?.invert??(id==='elevator');
   reverse.setAttribute('aria-label','Reverse '+label);invert.prepend(reverse);
   function refresh(){
    if(axis.value==='default')reverse.checked=id==='elevator';
    reverse.disabled=axis.value==='-1'||(axis.value==='default'&&(defaults[id]<0||defaults[id]>=selected.axes.length));
   }
   axis.onchange=reverse.onchange=event=>{
    if(axis.value==='default'&&event.target===axis)delete profile.axes[id];
    else{
     if(axis.value==='default')axis.value=String(defaults[id]);
     profile.axes[id]={index:+axis.value,invert:reverse.checked};
    }
    refresh();saveProfile();
   };
   refresh();
   const meter=document.createElement('meter');
   meter.min=-1;meter.max=1;meter.setAttribute('aria-label',label+' input');
   meters.push(()=>{
    const binding=profile.axes[id]??{index:defaults[id],invert:id==='elevator'};
    meter.value=standard&&id==='power'&&!profile.axes[id]?
     (selected.buttons[7]?.value??0)-(selected.buttons[6]?.value??0):axisInput(selected,binding,profile.deadzone);
   });
   row.append(text,axis,invert,meter);body.append(row);
  }
 }
 function showFeedback(){
  const id=selected.id,triggers=hasTriggerRumble(selected.vibrationActuator);
  const actions=element('div',undefined,'control-tests');
  const hint=element('p','','control-help');hint.setAttribute('role','status');
  const test=button('Test vibration',()=>runTest(false));
  const triggerTest=button('Test triggers',()=>runTest(true));
  actions.append(test);
  if(triggers)actions.append(triggerTest);
  const enabled=document.createElement('input'),label=element('label',undefined,'control-vibration');
  enabled.type='checkbox';enabled.id='input-rumble-enabled';enabled.checked=config.rumbleEnabled[id]!==false;
  label.append(enabled,'Enable vibration');body.append(label);
  enabled.onchange=()=>{endTest();config.rumbleEnabled[id]=enabled.checked;save();refresh();};
  let strength=config.rumble[id]??defaultRumble;
  function refresh(){
   slider.disabled=!enabled.checked;
   test.disabled=triggerTest.disabled=!enabled.checked||strength===0;
   hint.textContent=!enabled.checked?'Vibration is off. Your intensity setting is saved.':!strength?'Increase master intensity to test the motors.':
    triggers?'Test both grips and triggers together, or feel the triggers alone.':'Test both grip motors with a short pulse.';
  }
  const slider=range(body,'input-rumble','Master intensity',strength,100,5,value=>{
   endTest();strength=config.rumble[id]=value;save();refresh();
  });
  refresh();
  body.append(hint,actions,element('h3','In flight'));
  const list=element('dl');
  list.append(element('dt','Grips'),element('dd','Feel impacts and load changes through a low rumble. A finer vibration follows turbulence, stall buffet and motor speed.'));
  if(triggers)list.append(element('dt','Triggers'),element('dd','RT follows airbrakes and motor speed. LT responds to wheel braking. Both respond to touchdown.'));
  body.append(list);
  async function runTest(triggersOnly){
   const pad=selectController(readControllers().pads,config),actuator=rumbleActuator(pad);
   if(!actuator||pad.id!==id||pad.index!==selected.index)return;
   const request=testing={actuator};
   test.disabled=triggerTest.disabled=true;
   hint.textContent=triggersOnly?'Testing triggers…':'Testing vibration…';
   const signal=triggersOnly?{strong:0,weak:0,leftTrigger:1,rightTrigger:1}:testSignal;
   let result=await playRumble(actuator,strength,signal,testDuration,triggers);
   const fallback=result==='failed'&&triggers&&!triggersOnly;
   if(fallback&&testing===request)result=await playRumble(actuator,strength,testSignal,testDuration,false);
   if(testing!==request)return;
   testing=null;test.disabled=triggerTest.disabled=false;
   hint.textContent=result==='complete'?(fallback?'Trigger test unavailable. Grip test sent.':'Test sent. Adjust the strength if needed.'):
    result==='preempted'?'Test interrupted. Try again.':'Vibration unavailable. Check the connection and try again.';
  }
 }
 function sync(){
  const {pads,error:problem}=readControllers();
  const current=selectController(pads,config);
  const next=JSON.stringify([config.mode,config.device,problem,pads.map(p=>
   [p.id,p.index,p.axes.length,p.buttons.length,!!rumbleActuator(p),hasTriggerRumble(p.vibrationActuator)])]);
  selected=current;
  if(key===next)return;
  key=next;
  device.disabled=config.mode==='keyboard';
  device.replaceChildren(new Option('First available controller',''));
  for(const pad of pads)device.add(new Option(pad.id,pad.id));
  if(config.device&&!pads.some(p=>p.id===config.device))device.add(new Option(config.device+' (disconnected)',config.device));
  device.value=config.device;
  status.classList.toggle('connected',!!selected);
  if(selected){
   profile=config.profiles[selected.id]??{buttons:{...defaultButtons},axes:{},deadzone:.08};
   status.textContent=selected.id+' · '+selected.axes.length+' axes · '+selected.buttons.length+' buttons'+
    (config.device&&selected.id!==config.device?' · Automatic fallback':'');
  }else{
   status.textContent=device.disabled?'Keyboard selected. Choose Automatic or Joystick / gamepad to set up a controller.':
    problem||(pads.length?'Saved controller disconnected. Choose another controller.':'Connect a controller and press a button to see its settings.');
  }
  show('input',home.hidden&&host.contains(document.activeElement));
 }
 mode.onchange=()=>{config.mode=mode.value;save();sync();};
 device.onchange=()=>{config.device=device.value;save();sync();};
 function reload(event){
  if(event.key&&event.key!==INPUT_STORAGE)return;
  config=loadInputSettings();mode.value=config.mode;key='';
 }
 function escape(event){
  if(event.key!=='Escape'||page==='input')return;
  event.preventDefault();event.stopPropagation();
  if(learning)cancel();
  else show('input');
 }
 function blur(){
  if(learning)cancel();
  if(testing){endTest();key='';lastGripState=null;}
 }
 // Reuse controller selection and test cancellation in the Immersion tab.
 let gripTest,gripStatus,lastGripState;
 if(immersionPanel){
  gripStatus=element('p','','control-help');
  gripStatus.setAttribute('role','status');
  gripTest=button('Test vibration',async()=>{
   const {pad,gain}=gripState();
   const actuator=rumbleActuator(pad);
   if(!actuator||!gain)return;
   const request=testing={actuator};
   gripTest.disabled=true;
   gripStatus.textContent='Testing both grips…';
   const result=await playRumble(actuator,gain,testSignal,testDuration,false);
   if(testing!==request)return;
   testing=null;
   gripTest.disabled=false;
   gripStatus.textContent=result==='complete'?'Grip test sent. Browser completed the pulse at '+percentage(gain)+'. Motor movement cannot be detected.':
    result==='preempted'?'Test interrupted. Try again.':'Vibration unavailable. Check the controller connection.';
  });
  const row=element('div',undefined,'weather-row');
  row.append(gripTest,gripStatus);
  gripStatus.style.gridColumn='2 / -1';
  immersionPanel.querySelector('#immersion-controller').closest('.weather-row').after(row);
 }
 function gripState(){
  const {pads,error}=readControllers(),pad=selectController(pads,config);
  const gain=pad?rumbleStrength(config,pad.id)*immersion.controller:0;
  const message=config.mode==='keyboard'?'Select Automatic in Controller.':error||
   (!pad?'Focus the flight window and press a controller button.':
    !rumbleActuator(pad)?'No dual rumble detected. Try Chrome with a supported controller.':
    !immersion.controller?'Raise Controller vibration above zero.':
    !gain?'Enable vibration under Controller → Force feedback.':
    'Both grips · '+percentage(gain)+' combined intensity');
  return {pad,gain,message};
 }
 function poll(now){
  frame=requestAnimationFrame(poll);
  if(immersionPanel&&!immersionPanel.hidden&&!document.hidden&&!immersionPanel.closest('.hidden')){
   if(page!=='input')show('input',false);
   if(now-last<100)return;
   last=now;
   const {pad,gain,message}=gripState();
   const state=pad?.id+' '+pad?.index+' '+message;
   if(state!==lastGripState){
    endTest();lastGripState=state;
    gripTest.disabled=!gain||!rumbleActuator(pad);
    gripStatus.textContent=message;
   }
   return;
  }
  if(lastGripState){endTest();lastGripState=null;}
  if(host.hidden||document.hidden||(inFlight&&host.closest('.hidden'))){
   if(page!=='input')show('input',false);
   return;
  }
  if(!learning&&now-last<100)return;
  last=now;
  sync();
  if(learning)learn();
  for(const update of meters)update();
 }
 host.addEventListener('keydown',escape);
 window.addEventListener('storage',reload);
 window.addEventListener('blur',blur);
 frame=requestAnimationFrame(poll);
 function dispose(){
  endTest();cancelAnimationFrame(frame);
  host.removeEventListener('keydown',escape);
  window.removeEventListener('storage',reload);
  window.removeEventListener('blur',blur);
  window.removeEventListener('pagehide',dispose);
 }
 window.addEventListener('pagehide',dispose);
 if(import.meta.hot)import.meta.hot.dispose(dispose);
 return dispose;
}
