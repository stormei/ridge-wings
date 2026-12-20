import './landing-page.css';
import {sceneCaption} from '../scene-caption.js';

const landingImageCaption='Bjorli, Norway';

export function createLandingPage(host,{onFly,musicButton,onWatch,onMenu}){
 const page=document.createElement('main');
 page.className='rw-home';
 page.setAttribute('data-presenter','');
 page.innerHTML=`
  <section class="rw-hero" aria-labelledby="rw-title">
   <span class="rw-presenter">StormData presents</span>
   <img src="/flightline-glider.svg" width="240" height="72" alt="">
   <h1 id="rw-title">RidgeWings</h1>
   <div class="rw-actions">
   <button class="rw-fly" type="button">Flight setup <span aria-hidden="true">›</span></button>
    <button class="rw-explore" type="button" aria-haspopup="dialog">About the simulator</button>
   </div>
  </section>
  <p class="rw-opening-message" hidden></p>
  <aside class="rw-shot-note" aria-label="Simulator feature">
   <div class="rw-feature-copy"><h2></h2><p></p></div>
   <div class="rw-thermal-data" hidden>
    <span>Thermal helper</span>
    <dl><div><dt>Core <i aria-hidden="true">↑</i></dt><dd></dd></div><div><dt>Thermal</dt><dd></dd></div><div><dt>Ridge lift</dt><dd></dd></div><div><dt>TE vario</dt><dd></dd></div></dl>
   </div>
   <div class="rw-flight-data" hidden><span>Arcus S · Flight data</span>
    <dl><div><dt>Altitude MSL</dt><dd data-alt></dd></div><div><dt>Bank angle</dt><dd data-bank></dd></div></dl>
   </div>
  </aside>
  <footer class="rw-footer">
   <p><span class="rw-aircraft">${landingImageCaption}</span></p>
   <div></div>
  </footer>
  <dialog class="rw-guide" aria-labelledby="rw-guide-title">
   <div class="rw-guide-head"><h2 id="rw-guide-title">About the simulator</h2><button type="button" aria-label="Close simulator guide">×</button></div>
   <section><h3>Aircraft &amp; aerotow</h3><p>Fly the AS 33 Es or the AS 33 Me. The Me adds a retractable electric motor. At Bjorli and Molde, you can launch behind a simulator-piloted Eurofox. Release the 60-metre rope when you’re ready.</p></section>
   <section><h3>Weather &amp; soaring</h3><p>Look for rising air under cumulus clouds, or follow a windward slope for ridge lift. Listen to the variometer to centre your climb.</p></section>
   <section><h3>How it’s built</h3><p>JSBSim runs the flight dynamics in WebAssembly at 120 Hz. Babylon.js renders the aircraft, terrain and sky using WebGPU. At Bjorli, Kartverket elevation data gives the valley its shape.</p></section>
   <p>Music: “The Flight” by Orchestronika · <a href="https://freetouse.com/music">Free To Use</a></p>
   <a href="/behind-the-scenes.html">Behind the scenes with Eivind Stormyr ↗</a>
  </dialog>`;
 host.append(page);
 const footer=page.querySelector('footer div'),explore=page.querySelector('.rw-explore'),dialog=page.querySelector('dialog');
 if(musicButton)footer.prepend(musicButton);
 const actions=page.querySelector('.rw-actions');
 function addChoice(label,action){
  const button=document.createElement('button');
  button.type='button';button.className='rw-watch';button.textContent=label;
  button.onclick=action;actions.append(button);
 }
 addChoice('Terrain Explorer',()=>location.assign('/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer'));
 if(onWatch){
  addChoice('A Flight over Romsdal',()=>onWatch('romsdal'));
  addChoice('Original showcase',()=>onWatch('original'));
  addChoice('Trollveggen · 6 s',()=>onWatch('trollveggen-reverse'));
 }
 if(onMenu)addChoice('Showcase menu',onMenu);
 page.querySelector('.rw-fly').onclick=onFly;
 explore.onclick=()=>dialog.showModal();
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
 dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const box=dialog.getBoundingClientRect();
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();
 });
 const openingMessage=page.querySelector('.rw-opening-message');
 const caption=page.querySelector('.rw-aircraft');
 const note=page.querySelector('.rw-shot-note'),title=note.querySelector('h2'),detail=note.querySelector('p');
 const data=note.querySelector('.rw-flight-data'),alt=data.querySelector('[data-alt]'),bank=data.querySelector('[data-bank]');
 const helper=note.querySelector('.rw-thermal-data'),helperFields=helper.querySelectorAll('dd'),arrow=helper.querySelector('i');
 const labels=data.querySelectorAll('dt');
 let sample=-1;
 return (name,region,shot,hero)=>{
  const liveView=host.hasAttribute('data-sky-visible')&&!shot.returnToPicture;
  const text=liveView?region+', Norway'+(name?' · '+name:''):landingImageCaption;
  if(caption.textContent!==text)caption.textContent=text;
  page.toggleAttribute('data-valley-pass',shot.name==='romsdalen-valley');
  page.toggleAttribute('data-presenter',!!shot.presenter&&shot.lap>0);
  host.toggleAttribute('data-compact-brand',shot.compactBrand);
  host.toggleAttribute('data-return-to-picture',!!shot.returnToPicture);
  openingMessage.hidden=!(shot.messageOpacity>0);
  if(!openingMessage.hidden){
   if(openingMessage.textContent!==shot.message)openingMessage.textContent=shot.message;
   openingMessage.style.opacity=String(shot.messageOpacity);
  }
  if(shot.opening||!shot.title||shot.captionVisible===false){
   note.removeAttribute('data-visible');
   return;
  }
  const dynamics=shot.bankTargetRad!==undefined;
  const instrumentView=(shot.panelLook??0)>.15;
  if(note.dataset.shot!==shot.name||note.hasAttribute('data-instrument-view')!==instrumentView){
   note.toggleAttribute('data-instrument-view',instrumentView);
   note.dataset.shot=shot.name;title.textContent=shot.title;
   const panel=instrumentView||shot.name==='arcus-panel-cockpit'||!!shot.weather,flex=shot.name==='arcus-chase';
   labels[0].textContent=dynamics&&!instrumentView?'Normal load':flex?'Wingtip flex':panel?'Indicated airspeed':'Altitude MSL';
   labels[1].textContent=flex?'Load factor':panel?'TE vario':'Bank angle';
   sample=-1;
  }
  const cue=sceneCaption(shot.local,shot.seconds,shot.details.length,shot.detailStarts);
  if(shot.weather){
   const age=shot.local-shot.weather.start-(shot.weatherIndex===0?4.65:.7);
   cue.index=shot.weatherIndex;
   cue.opacity=Math.max(0,Math.min(1,age/.45,(5.4-age)/.45));
  }
  const detailText=shot.details[cue.index]??'';
  detail.style.opacity=String(detailText?cue.opacity:0);
  if(detail.textContent!==detailText)detail.textContent=detailText;
  const thermal=shot.name==='arcus-thermal'?hero?.userData.thermalPass:null;
  helper.hidden=!thermal;
  const showData=shot.name!=='arcus-thermal'&&!!hero&&shot.name!=='arcus-model'&&(shot.name.startsWith('arcus-')||shot.weather?.id==='blue');
  data.hidden=!showData;
  const tick=Math.floor(shot.local*4);
  if(thermal&&sample!==tick){
   const {core,air}=thermal,dx=core.x-hero.position.x,dz=core.z-hero.position.z;
   arrow.style.transform='rotate('+(Math.atan2(dx,-dz)-hero.userData.showcaseHeading)+'rad)';
   helperFields[0].textContent=Math.round(Math.hypot(dx,dz))+' m';
   [air.thermal,air.ridge,hero.userData.instruments.varioMps].forEach((v,i)=>{
    const rounded=Math.round(v*10)/10;
    helperFields[i+1].textContent=(rounded>0?'+':'')+rounded.toFixed(1)+' m/s';
   });
  }
  if(showData&&sample!==tick){
   if(shot.name==='arcus-chase'){
    alt.textContent=Math.round(hero.userData.flexMetres*100)+' cm';
    bank.textContent=hero.userData.loadFactor.toFixed(2)+' g';
   }else if((instrumentView||shot.name==='arcus-panel-cockpit'||shot.weather)&&hero.userData.instruments){
    const {iasKph,varioMps}=hero.userData.instruments;
    alt.textContent=Math.round(iasKph)+' km/h';
    bank.textContent=varioMps.toFixed(1)+' m/s';
   }else{
   alt.textContent=dynamics?hero.userData.loadFactor.toFixed(2)+' g':Math.round(hero.position.y)+' m';
   const degrees=Math.round(hero.rotation.z*180/Math.PI);
   bank.textContent=Math.abs(degrees)+'°'+(degrees===0?'':degrees>0?' R':' L');
   }
  }
  sample=tick;
  data.style.visibility=dynamics||detailText?'visible':'hidden';
  note.toggleAttribute('data-visible',host.hasAttribute('data-sky-visible'));
 };
}
