import './landing-page.css';

const landingImageCaption='Bjorli, Norway';

export function createLandingPage(host,{onFly}){
 const page=document.createElement('main');
 page.className='rw-home';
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
  <footer class="rw-footer">
   <p><span class="rw-aircraft">${landingImageCaption}</span></p>
   <div></div>
  </footer>
  <dialog class="rw-guide" aria-labelledby="rw-guide-title">
   <div class="rw-guide-head"><h2 id="rw-guide-title">About the simulator</h2><button type="button" aria-label="Close simulator guide">×</button></div>
   <section><h3>Aircraft &amp; aerotow</h3><p>Fly the AS 33 Es or the AS 33 Me. The Me adds a retractable electric motor. At Bjorli and Molde, you can launch behind a simulator-piloted Eurofox. Release the 60-metre rope when you’re ready.</p></section>
   <section><h3>Weather &amp; soaring</h3><p>Look for rising air under cumulus clouds, or follow a windward slope for ridge lift. Listen to the variometer to centre your climb.</p></section>
   <section><h3>How it’s built</h3><p>JSBSim runs the flight dynamics in WebAssembly at 120 Hz. Babylon.js renders the aircraft, terrain and sky using WebGPU. At Bjorli, Kartverket elevation data gives the valley its shape.</p></section>
   <a href="/behind-the-scenes.html">Behind the scenes with Eivind Stormyr ↗</a>
  </dialog>`;
 host.append(page);
 const explore=page.querySelector('.rw-explore'),dialog=page.querySelector('dialog');
 const actions=page.querySelector('.rw-actions');
 function addChoice(label,action){
  const button=document.createElement('button');
  button.type='button';button.className='rw-watch';button.textContent=label;
  button.onclick=action;actions.append(button);
 }
 addChoice('Cloud edge · 20 s',()=>location.assign('/?location=bjorli&aircraft=as33me&cinematic=clouds'));
 addChoice('Terrain Explorer',()=>location.assign('/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer'));
 page.querySelector('.rw-fly').onclick=onFly;
 explore.onclick=()=>dialog.showModal();
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
 dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const box=dialog.getBoundingClientRect();
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();
 });
}
