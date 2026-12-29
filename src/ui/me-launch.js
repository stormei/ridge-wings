import './me-launch.css';
import {surfaceLabels} from '../flight/wheel-rumble.js';
import {winds,approaches,landingSummary} from '../flight/me-landing.js';

const names=['Off','Main','Reserve'];
const flapNames=['1','2','3','4','N','5','6','L'];
export function mountLaunchGuide(launch,visual,drive,get,actions){
 const {state:s,panelControls:panel,navigation:lx}=visual;
 const ground=launch.groundRun,final=ground?.mode==='final';
 const plan=ground?.plan;
 const box=document.createElement('aside');
 box.id='me-launch';box.setAttribute('aria-label','Self-launch coach');
 box.innerHTML=`
 <header><span>AS 33 Me · <b id="me-leg"></b></span><button id="me-fold" aria-label="Toggle coach" aria-expanded="true">−</button></header>
 <section>
 <div id="me-practice" hidden>
 <div id="me-modes"></div>
 <div id="mast-controls" hidden><button id="mast-view">Windsock</button> <small id="mast-report"></small></div>
 <details id="landing-setup" hidden><summary>Runway 30 · Landing setup</summary>
 <label>Wind from<select id="landing-wind"></select></label>
 <label>Surface<select id="landing-surface"><option value="dry">Dry asphalt</option><option value="wet">Wet asphalt</option><option value="concrete">Concrete</option><option value="gravel">Gravel</option><option value="grass">Grass · 14 m right</option></select></label>
 <label>Approach<select id="landing-profile"></select></label>
 <label><input type="checkbox" id="landing-manual"> Manual from start</label>
 <small>Steady wind · 620 m to threshold. Late and abrupt flares simulate errors with assist on.</small>
 <div class="me-roll-actions"><button id="surface-roll">Test roll · 19 kt</button><button id="landing-start">Start final</button></div>
 </details>
 <div id="landing-active" hidden></div>
 <div id="me-strip"><i></i></div>
 <div id="me-surface"></div><div id="me-result"></div>
 <label id="me-support"><input type="checkbox" id="me-runner"> Wing runner after canopy lock</label>
 </div>
 <div id="me-readout"></div>
 <p id="me-hint"></p>
 <button id="me-next"></button>
 <label><input type="checkbox" id="me-assist" checked> <span id="me-assist-label">Takeoff & climb assist</span></label>
 <small>Stick or rudder input takes over. K operates the canopy.</small>
 <details><summary>Checks & controls</summary>
 <div id="me-checks"></div>
 <div class="me-pairs"></div>
 <small>Trim PgUp / PgDn · Flaps , / . · Gear G · Brake B · Airbrakes A / Z · Motor E and + / −</small>
 </details>
 <details><summary>Pilot evaluation</summary>
 <label>AS 33 experience<select id="me-experience"><option>Unspecified</option><option>AS 33 pilot</option><option>Other glider pilot</option><option>Simulator only</option></select></label>
 <label>Realism, 1–10<input id="me-score" type="number" min="1" max="10"></label>
 <textarea aria-label="Pilot notes" placeholder="Controls, liftoff, sound, climb, landing…"></textarea>
 <button id="me-export">Save notes & flight events</button>
 </details>
 <small>Simulator exercise only · R restarts</small>
 </section>`;
 document.body.append(box);
 const q=selector=>box.querySelector(selector),next=q('#me-next'),fold=q('#me-fold'),body=q('section');
 const checks=q('#me-checks'),leg=q('#me-leg'),readout=q('#me-readout'),hint=q('#me-hint'),assist=q('#me-assist');
 const write=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
 let last=-Infinity,action,closed=false,start;
 const actuate=(id,d=1)=>panel.actuate(id,'click',d);
 const held=()=>{if(launch.held)launch.release();else if(!launch.airborne)launch.held=true;};
 function run(fn){if(closed||box.hidden)return;fn?.();last=-Infinity;actions.focus();}
 fold.onclick=()=>{body.hidden=!body.hidden;fold.textContent=body.hidden?'+':'−';fold.setAttribute('aria-expanded',String(!body.hidden));actions.focus();};
 next.onclick=()=>run(action);
 if(plan){
  if(actions.compareField){
   const compare=document.createElement('button');
   compare.type='button';compare.id='compare-field';
   compare.textContent=actions.compareField.label;
   compare.title='Reload Bjorli with the other scenery version';
   compare.onclick=()=>location.assign(actions.compareField.href);
   q('#mast-view').after(compare);
  }
  const setup=q('#landing-setup');
  setup.hidden=false;setup.open=!final;
  for(const [key,list] of [['wind',winds],['profile',approaches]]){
   const select=q('#landing-'+key);
   for(const [value,[label]] of Object.entries(list))select.add(new Option(label,value));
   select.value=plan[key];
  }
  q('#mast-view').onclick=()=>run(actions.toggleMastView);
  q('#landing-surface').value=plan.surface;
  q('#landing-manual').checked=plan.manual;
  start=mode=>run(()=>actions.land({wind:q('#landing-wind').value,
   profile:q('#landing-profile').value,surface:q('#landing-surface').value,manual:q('#landing-manual').checked},mode));
  q('#landing-start').onclick=()=>start('final');
  q('#surface-roll').onclick=()=>start(q('#landing-surface').value==='grass'?'grass':'paved');
  if(final){
   q('#landing-active').hidden=false;
   write(q('#landing-active'),[winds[plan.wind][0],surfaceLabels[plan.surface],approaches[plan.profile][0]].join(' · ')+
    (Math.abs(plan.cross)===15?' · Stress test. Assist may leave the runway.':''));
  }
 }
 if(ground){
  q('#me-practice').hidden=false;
  q('#me-support').hidden=ground.mode!=='cold';
  q('#me-runner').checked=ground.runner;
  q('#me-runner').onchange=e=>{ground.runner=e.target.checked;actions.focus();};
  if(final)write(q('#me-assist-label'),'Approach, flare & rollout assist');
  assist.parentElement.hidden=!final&&ground.mode!=='cold';
  for(const [mode,label] of [['cold','Launch'],['paved','Asphalt'],['grass','Grass'],['final','Landing']]){
   const b=document.createElement('button');b.id='me-mode-'+mode;b.textContent=label;
   const asphalt=mode==='paved'&&plan;
   b.setAttribute('aria-pressed',String(ground.mode===mode&&(!asphalt||plan.surface==='dry')));
   b.onclick=()=>{
    if(plan&&mode==='grass')q('#landing-surface').value='grass';
    if(asphalt)q('#landing-surface').value='dry';
    if(plan)return start(mode);
    run(()=>actions.exercise(mode));
   };
   q('#me-modes').append(b);
  }
 }
 const preference='flightline.me.launchAssist';
 if(!ground||ground.mode==='cold')try{launch.assist=localStorage.getItem(preference)!=='off';}catch{}
 assist.onchange=()=>{
  if(final){ground.approach=assist.checked;actions.focus();return;}
  launch.assist=assist.checked;
  try{localStorage.setItem(preference,launch.assist?'on':'off');}catch{}
  actions.focus();
 };
 box.addEventListener('keydown',event=>{if(event.target.matches('textarea,input,select'))event.stopPropagation();});
 const buttons=[];
 function add(label,fn){
  const b=document.createElement('button');b.onclick=()=>run(fn);
  q('.me-pairs').append(b);buttons.push(()=>write(b,label()));
 }
 for(const [id,label] of [['mainBus','Main'],['reserveBus','Reserve'],['breaker','COM breaker'],['motorFuse','Drive breaker'],['motorBus','CU-34'],['strap','Harness']])
  add(()=>label+(s[id]?' · On':' · Off'),()=>actuate(id));
 for(const [id,label] of [['flightBattery','Flight'],['comBattery','Radio']])add(()=>label+' · '+names[s[id]],()=>actuate(id));
 add(()=>launch.locked?'Unlock & open':launch.open?'Close canopy':'Lock canopy',()=>actuate('canopy'));
 add(()=>launch.open?'Close hood':'Open hood',()=>launch.open?actuate('canopy'):launch.parked&&!launch.locked&&actions.open());
 add(()=>s.vent?'Shut window':'Open window',()=>actuate('vent'));
 add(()=>s.nozzleFlow?'Shut nozzle':'Open nozzle',()=>actuate('nozzle'));
 add(()=>launch.held?'Release brake':'Hold brake',held);
 add(()=>get('gear/gear-pos-norm')>.5?'Gear · Down':'Gear · Up',()=>actuate('gear'));
 add(()=>drive.extended?'Stow motor':'Deploy motor',()=>actuate('start'));
 add(()=>drive.command?'Cut power':'Full power',()=>actuate('motorLever',drive.command?-20:20));
 add(()=>'+ Flap',()=>actuate('flap'));add(()=>'− Flap',()=>actuate('flap',-1));
 add(()=>'Trim +',()=>actuate('trim'));add(()=>'Trim −',()=>actuate('trim',-1));
 add(()=>'Airbrakes',()=>actuate('brake'));add(()=>'Power down',()=>launch.shutdown());
 q('#me-export').onclick=()=>{
  if(!q('#me-score').reportValidity())return;
  const report={exercise:plan?'M72 · '+ground.mode:ground?'M71 · '+ground.mode:'M68 AS 33 Me',
   plan:plan??undefined,ground:plan?landingSummary(ground):ground?{sinkMps:ground.sink,bounces:ground.bounces,rollM:ground.roll,turnDeg:ground.peakTurn,loop:ground.loop}:undefined,airfield:actions.airfield,heading:launch.runway.headingDeg,
   experience:q('#me-experience').value,rating:q('#me-score').valueAsNumber,notes:q('textarea').value,events:launch.log};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  a.download=(plan?'M72':ground?'M71':'M68')+'-pilot-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 function step(text,label,fn){
  write(hint,text);write(next,label);action=fn;next.disabled=!fn;
 }
 function update(now,visible){
  box.hidden=!visible;
  if(!visible||now-last<100)return;
  last=now;
  const flying=launch.airborne,parked=launch.parked,grounded=launch.landed;
  const flap=flapNames[actions.flap()],trim=Math.round(-100*get('fcs/pitch-trim-cmd-norm'));
  const stopped=grounded&&parked;
  const status=grounded?(stopped?'Parked':'Rollout'):flying?(drive.travel?'Climb':'Soaring'):launch.held?'Preflight':'Runway';
  write(leg,final&&flying?(launch.agl<7?'Flare':'Final'):status);
  if(body.hidden)return;
  if(actions.mast){
   q('#mast-controls').hidden=!parked;
   write(q('#mast-view'),actions.mast.returnView?'Back to glider':'Windsock');
   write(q('#mast-report'),actions.mast.report);
  }
  assist.checked=final?ground.approach:launch.assist;
  assist.disabled=final?grounded:grounded||(flying&&!drive.travel);
  if(ground){
   q('#me-runner').checked=ground.runner;
   q('#me-support').hidden=ground.mode!=='cold'||flying||grounded||launch.speed>8;
   const offset=launch.cross-ground.lane;
   const tip=ground.support?'Runner':ground.tip?(ground.tip<0?'Left':'Right')+(launch.speed>2?' scrape':' tip'):'Wings clear';
   const meter=q('#me-strip');
   meter.hidden=flying&&!final&&launch.agl>25;
   meter.firstElementChild.style.left=Math.max(1,Math.min(99,50+offset*3))+'%';
   write(q('#me-surface'),meter.hidden?'':(flying?(ground.lane?'Grass line':'Centre'):ground.grass?'Grass':surfaceLabels[plan?.surface==='grass'?'dry':plan?.surface??'asphalt'])+' · '+Math.abs(offset).toFixed(1)+' m '+(offset<0?'L':'R')+' · '+(flying?'Gear '+(get('gear/gear-pos-norm')>.99?'down':'up'):tip));
   const touchdown=ground.sink===null?'':ground.sink.toFixed(1)+' m/s down · '+ground.bounces+' bounce'+(ground.bounces===1?'':'s')+' · '+Math.round(ground.roll)+' m roll';
   const t=ground.touchdown;
   const report=t?[t.iasKt.toFixed(1)+' kt IAS',t.headingErrorDeg.toFixed(1)+'° heading error',t.offsetM.toFixed(1)+' m offset',
    t.surface+' at '+Math.round(t.alongM)+' m',touchdown,Math.round(ground.compression)+' mm compression',ground.peakOffset.toFixed(1)+' m max offset'].join(' · '):'';
   q('#me-result').classList.toggle('outside',ground.excursion||ground.loop);
   write(q('#me-result'),(ground.loop?'Ground loop · ':'')+(ground.excursion?(ground.lane?'Outside grass lane · ':'Runway excursion · '):'')+(report||touchdown||(flying?'':'Wheel brake '+Math.round(100*ground.brake)+'%')));
  }
  write(readout,Math.round(launch.ias)+' kt  ·  '+(flying?Math.round(launch.agl)+' m AGL':Math.round(launch.speed*3.6)+' km/h GS')+'  ·  '+Math.round(drive.rpm)+' rpm');
  write(checks,[s.flightPowered?'Flight on':'Flight off',s.radioPowered?'COM on':'COM off','LX '+lx.stage,
    launch.secure?'Locked':'Unlocked',launch.held?'Brake held':'Brake free','Flap '+flap,'Trim '+trim+'%',
    'Airbrakes '+Math.round(get('fcs/speedbrake-pos-norm')*100)+'%','Drive '+Math.round(drive.chargeAh/18*100)+'%'].join(' · '));
  for(const refresh of buttons)refresh();
  if(s.jettisoned)return step('Canopy released. Restart the exercise.','Restart',actions.restart);
  if(final&&flying){
   const height=launch.agl;
   return step(ground.approach?(plan?'Target '+plan.target+' kt · Move stick or pedals to take over.':'Following final. Use the stick or pedals to take over.'):(height<7?'Flare · keep the wings level.':'Manual flight · A/Z for airbrakes. Aim along the runway.'),
    ground.approach?'Take control':'Resume approach assist',()=>{ground.approach=!ground.approach;});
  }
  if(grounded){
   if(ground?.approach&&!parked)return step('Rollout · braking and steering assisted.','Take control',()=>{ground.approach=false;});
   if(!parked)return step('Steer with Q/W or rudder. Hold B to brake.','Hold wheel brake',()=>{launch.held=true;});
   if((drive.travel||drive.extended)&&drive.isolated)return step('Restore the drive to retract it.','Restore motor supply',()=>actuate(!s.motorFuse?'motorFuse':!s.motorBus?'motorBus':'isolated'));
   if(drive.travel||drive.extended)return step('Stop and retract the drive.',drive.isolated?'Restore motor supply':drive.extended?'Stow motor':'Stowing…',!drive.isolated&&drive.extended?()=>actuate('start'):null);
   if(ground){
    if(!launch.held)return step('Secure the glider.','Set parking brake',()=>{launch.held=true;});
    if(s.motorBus)return step('Parked. Isolate the stowed drive.','Switch off CU-34',()=>actuate('motorBus'));
    if(s.motorFuse)return step('Disconnect the drive circuit.','Open drive breaker',()=>actuate('motorFuse'));
    if(lx.stage!=='off'&&s.flightPowered)return step('Switch off the flight computer.','Shut down LX9070',()=>panel.actuate('key4','hold'));
    if(s.mainBus||s.reserveBus||s.flightBattery||s.comBattery||s.breaker)return step('Disconnect COM, instruments and supplies.','Power down',()=>launch.shutdown());
    if(!launch.open)return step('Check the propeller is stowed.','Open canopy',()=>{launch.locked=false;actions.open();});
    if(s.strap)return step('Canopy open.','Release harness',()=>actuate('strap'));
   }
   if(s.motorFuse||s.breaker||s.motorBus||s.mainBus||s.reserveBus||s.flightBattery||s.comBattery)return step('Stopped. Switch off the instruments and drive.','Power down',()=>launch.shutdown());
   return step('Shutdown complete. Save your pilot evaluation before ending.','End & review',actions.end);
  }
  if(!flying&&launch.held){
   if(!s.mainBus&&!s.reserveBus)return step('Cold cockpit. The wheel brake is held. Select a supply.','Switch on main bus',()=>actuate('mainBus'));
   const supply=s.mainBus?1:2;
   if(!s.flightPowered)return step('Connect flight instruments to the live supply.','Power instruments',()=>panel.actuate('flightBattery','rotate',supply-s.flightBattery));
   if(!s.breaker)return step('The radio has a separate circuit.','Close radio breaker',()=>actuate('breaker'));
   if(!s.radioPowered)return step('Select the radio supply.','Power radio',()=>panel.actuate('comBattery','rotate',supply-s.comBattery));
   if(lx.stage==='off')return step('Flight bus is live.','Start LX9070',()=>actuate('key4'));
   if(lx.stage==='profile'||lx.stage==='elevation')return step('Review the LX9070 startup screen.','Confirm '+lx.stage,()=>actuate('key1'));
   if(!s.strap)return step('Check the pilot harness.','Fasten harness',()=>actuate('strap'));
   if(!launch.checked)return step('Move the stick and rudder. Check trim, flaps and airbrakes below.','Confirm control check',()=>{launch.checked=true;launch.record('Controls confirmed');});
   if(launch.open)return step('Close the canopy using the white handle.','Close canopy',()=>actuate('canopy'));
   if(!visual.canopyClosed)return step('Wait for canopy travel.','Closing…');
   if(s.released.some(Boolean))return step('Secure the armed emergency handle.','Secure handle',()=>actuate(s.released[0]?'releasePort':'releaseStarboard'));
   if(!launch.secure)return step('Check both red handles are secured.','Lock canopy',()=>actuate('canopy'));
   if(!s.motorFuse)return step('Connect the drive circuit.','Close drive breaker',()=>actuate('motorFuse'));
   if(!s.motorBus)return step('Enable the CU-34 motor controller.','Switch on CU-34',()=>actuate('motorBus'));
   if(s.isolated)return step('Drive isolated.','Reset motor stop',()=>actuate('isolated'));
   if(!drive.extended)return step('Use the CU-34 starter or E.','Deploy motor',()=>actuate('start'));
   if(drive.travel<12)return step('Mast extending. Power stays at zero.','Extending · '+Math.round(100*drive.travel/12)+'%');
   if(lx.stage!=='run')return step('Waiting for LX9070 startup.','LX · '+lx.stage);
   if(ground?.support&&Math.abs(get('attitude/phi-rad'))>.02)return step('The runner is lifting the wing.','Levelling…');
   if(launch.blocker)return step(launch.blocker+' in Checks & controls.','Check controls');
   return step('Check the runway. Release the hold, then apply power.','Release wheel brake',held);
  }
  if(!flying){
   if(launch.blocker)return step(launch.blocker,'Cut power & brake',()=>{actuate('motorLever',-20);launch.held=true;});
   if(!drive.command)return step('Press + to increase power or use the button. B brakes.','Apply full power',()=>actuate('motorLever',20));
   return step(Math.round(Math.max(0,runwayLeft()))+' m remaining · '+launch.cross.toFixed(1)+' m off centre. '+(launch.assist?'Assist is flying.':'Use arrows and Q/W.'),'Cut power & brake',()=>{actuate('motorLever',-20);launch.held=true;});
  }
  if(get('gear/gear-pos-norm')>.99&&drive.command)return step('Airborne. Check climb and gear.','Retract gear',()=>actuate('gear'));
  if(drive.command)return step('Climb until ready to glide. Reduce power with − or cut here.','Cut power',()=>actuate('motorLever',-20));
  if(drive.extended)return step('Watch the propeller stop and index.','Stow motor',()=>actuate('start'));
  if(drive.travel)return step('Take over as the mast reaches the fuselage.','Stowing · '+Math.round(100*drive.travel/12)+'%');
  if(get('gear/gear-pos-norm')<.01&&get('fcs/speedbrake-pos-norm')>.1)
   return step('Airbrakes out with gear up. Check gear for landing.','Lower gear',()=>actuate('gear'));
  return step('Silent flight. You have control. G lowers gear, A/Z operate airbrakes.','Minimise coach',()=>fold.click());
 }
 function runwayLeft(){return launch.runway.lengthM-launch.along;}
 return {update,dispose(){closed=true;box.remove();}};
}
