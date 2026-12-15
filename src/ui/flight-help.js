import './flight-help.css';

export const controlGroups=[
 ['Flying',[
  ['↑ / ↓','Pitch forward / back'],['← / →','Roll left / right'],['Q / W','Left / right rudder'],
  ['A / Z','Increase / decrease throttle (powered aircraft) or airbrakes (gliders)'],
  ['Space · hold','Wheel brakes on the ground — separate from airbrakes'],
  ['Page Up / Page Down','Nose-up / nose-down pitch trim'],['End','Reset pitch trim']]],
 ['Aircraft systems',[
  ['T · aerotow','Start a prepared runway tow, then press again to release the rope'],['E · AS 33 Me','Deploy or retract the electric drive'],['+ / − · AS 33 Me','Increase or decrease motor power'],['G','Extend / retract landing gear on retractable-gear aircraft'],['B','Wheel brakes (powered aircraft); water dump (LS8 with water aboard)'],
  ['[ / ]','Retract / extend powered-aircraft flaps in 10° steps'],['[ / ] · gliders','Decrease / increase MacCready setting'],['K','Open / close canopy — Arcus and Discus'],['J','Front / rear seat — Arcus'],[', / .','Retract / extend flaps — Arcus']]],
 ['View and menus',[
  ['C','Cycle chase → cockpit → wingtip (Arcus only) → chase'],['Mouse drag','Look around the cockpit or orbit the aircraft'],
  ['Mouse wheel','Zoom the view'],['V / Home','Centre cockpit view'],['I','Open / close this keyboard guide'],
  ['H','Cycle soaring assistance'],['P','Pause / open settings'],['O','Open weather conditions'],['Escape','Close the open guide or settings'],['M','Return to flight setup'],
  ['R','Restart the flight or current task'],['Click GPS','Open the enlarged GPS display; drag its header to move it']]]
];

export function renderFlightHelp(host){
 host.classList.add('flight-help');
 host.innerHTML=`<p class="help-intro">RidgeWings field guide</p>
 <details open><summary>Your first flight</summary><ol>
 <li>Choose an aircraft and airfield. For soaring, start with the LS8 or ASK 21 and Beginner assistance.</li>
 <li>Choose Free flight to explore, or Return to airfield for a short lift-finding challenge. Select Load flight, then start from the briefing.</li>
 <li>Use small control inputs. Keep an eye on airspeed; pulling back too much can cause a stall. Trim to reduce the pitch input needed at your chosen speed.</li>
 <li>Listen to the vario and look for sustained positive climb. Turn gently to stay in rising air, then level out to travel towards your destination.</li>
 </ol><p>This is a game and simulator, not a substitute for flight instruction.</p></details>
 <details><summary>Finding lift and reading the instruments</summary>
 <p>Thermals are rising columns of air. Search, watch the vario, and adjust your circle towards stronger lift. Ridge lift forms where wind is pushed upwards by terrain; the downwind side can contain sinking air and turbulence.</p>
 <p>Airspeed is in knots, altitude in feet and the chase-view TE vario in feet per minute. The TE vario accounts for exchanges between speed and height: a brief pull-up alone is not proof of a thermal. Some cockpit gauges use km/h or m/s; read their markings.</p>
 <p>Beginner assistance adds lift cues. H cycles assistance; visual lift markers can also be configured in Assistance or the paused settings. These are guides, not physical objects.</p></details>
 <details><summary>Flight types</summary><dl>
 <dt>Free flight</dt><dd>Explore without a route or time limit.</dd>
 <dt>Return to airfield</dt><dd>Find lift to extend your gliding range, then reach the airfield gate. Uses repeatable wind and lift.</dd>
 <dt>Cross-country</dt><dd>Follow the marked course. Time and penalties are recorded.</dd>
 <dt>Group soaring</dt><dd>Five AI-controlled LS8s search for lift. Their callsigns help you follow them.</dd>
 </dl></details>
 <details open><summary>Keys and mouse</summary><div class="help-controls"></div><p>On compact keyboards, Page Up, Page Down and Home may require the Fn key.</p></details>
 <details><summary>Joystick and gamepad</summary><p>Open Controls in flight setup. Choose the input mode and device, then assign roll, pitch, rudder and throttle/airbrake axes. Check the live meters, reverse any incorrect axis and adjust the dead zone.</p><p>Select Assign button beside an action, then press the desired controller button. Escape cancels assignment. Settings are saved per device; keyboard shortcuts remain available. If no device appears, connect it and press a button.</p><p>Button numbers depend on the device. Use the Controls page to see your saved assignments rather than relying on a particular controller layout.</p></details>
 <details><summary>Loading, weather and performance</summary><p>LS8 ballast is configured under Aircraft → Loading. During flight, press P and select Aircraft loading. Changes apply at the next launch/reset; B dumps existing water during flight. More water increases wing loading and is not always helpful in weak lift.</p><p>Weather is configured by you, not downloaded live. P pauses the flight while settings are open. If performance drops, lower cloud quality or turn trees off in Scenery/settings.</p></details>`;
 const controls=host.querySelector('.help-controls');
 for(const [title,rows] of controlGroups){const h=document.createElement('h3');h.textContent=title;const dl=document.createElement('dl');for(const [key,description] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd'),kbd=document.createElement('kbd');kbd.textContent=key;dt.append(kbd);dd.textContent=description;dl.append(dt,dd);}controls.append(h,dl);}
}

export function createInFlightHelp(){
 const dialog=document.createElement('dialog');dialog.className='flight-help-dialog';dialog.setAttribute('aria-labelledby','flight-help-title');
 dialog.innerHTML='<header><h2 id="flight-help-title">Flight help</h2><button type="button" aria-label="Close help">×</button></header><div></div>';
 renderFlightHelp(dialog.querySelector('div'));document.body.append(dialog);
 const button=document.createElement('button');button.type='button';button.textContent='Help';document.querySelector('.weather-actions')?.prepend(button);
 button.onclick=()=>dialog.showModal();dialog.querySelector('button').onclick=()=>dialog.close();
 for(const type of ['keydown','keyup','pointerdown','pointerup','wheel'])dialog.addEventListener(type,event=>event.stopPropagation());
 return {dispose(){dialog.remove();button.remove();}};
}
