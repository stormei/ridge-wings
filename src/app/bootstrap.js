import {addFlightlineEmblem} from '../ui/landing/flightline-brand.js';
import {syncSharedWaterPresets,loadWaterPresets,loadWaterDefault} from '../scenery/water/WaterTuning.ts';
import {hasEditorSession,showSceneryPortal} from '../ui/editors/scenery-editor-portal.js';
// Keep the inline first-paint indicator until the destination UI has mounted.
const finishStartup=()=>requestAnimationFrame(()=>document.querySelector('#startup-loading')?.remove());
const editorParams=new URLSearchParams(location.search);
const wantsStudio=['watereditor','vegetationeditor'].some(k=>editorParams.get(k)==='1');
const wantsPortal=editorParams.get('sceneryeditor')==='1';
const editorSession=(wantsStudio||wantsPortal)?await hasEditorSession():false;
if(wantsPortal||(wantsStudio&&!editorSession)){
 showSceneryPortal(editorSession);finishStartup();
}else{
try{
 if(new URLSearchParams(location.search).get('watereditor')==='1'){
  const saved=loadWaterDefault();await syncSharedWaterPresets({presets:loadWaterPresets(),...(saved?{default:{...saved,version:1}}:{}),migrate:true});
 }else await syncSharedWaterPresets();
}catch(error){console.warn('Using browser-local water presets; shared store unavailable.',error);}
document.querySelectorAll('.brand,.menu-brand').forEach(element=>addFlightlineEmblem(element));
const destinations=new Set(['oppdal','voss','frya','bjorli','molde','vaga','sisteron','aubenasson','wasserkuppe','omarama','starmoen','schanis']);
const aircraft=new Set(['discus2b','discus2c','arcus','as33','as33-stall-10','as33me','eurofox2k']);
const params=new URLSearchParams(location.search);
if(params.get('watereditor')==='1'&&(params.get('location')!=='molde'||params.has('setup')||params.has('plan'))){location.replace('/?location=molde&aircraft=arcus&watereditor=1');}
const requested=params.get('location');
const requestedAircraft=params.get('aircraft');

if(!location.search){
  document.body.classList.add('location-menu-active');
  const host=document.createElement('div');document.body.append(host);
  const background=[...document.body.children].filter(node=>node!==host&&!node.inert);background.forEach(node=>node.inert=true);
  const {createLandingPage}=await import('../ui/landing/landing-intro.js');
  await import('../ui/landing/about-demo.css');
  let demo=null,selection=0;
  function enter(){
    selection++;demo?.dispose();host.remove();background.forEach(node=>node.inert=false);
    history.replaceState(null,'','?setup=1');
    import('../ui/planner/flight-planner.js').then(({createFlightPlanner})=>createFlightPlanner(new URLSearchParams('setup=1')));
  }
  function menu(){
    selection++;demo?.dispose();demo=null;
    host.replaceChildren();
    for(const key of Object.keys(host.dataset))delete host.dataset[key];
    host.className='about-demo about-landing rw-chooser';
    host.removeAttribute('aria-modal');host.removeAttribute('role');host.removeAttribute('aria-label');
    createLandingPage(host,{onFly:enter,onWatch:watch});
  }
  async function watch(variant){
    const request=++selection;
    try{
      const {createAboutDemo}=await import('../ui/landing/about-demo.js');
      if(request!==selection)return;
      demo=createAboutDemo(host,enter,{landing:true,variant,onMenu:menu});
    }catch(error){
      if(request!==selection)return;
      console.error('Showcase startup failed',error);menu();
      const status=document.createElement('p');status.className='about-status';
      status.textContent='The showcase could not start. Choose a film to try again.';
      host.append(status);
    }
  }
  menu();finishStartup();
}else if(params.get('setup')==='1'||!destinations.has(requested)||!aircraft.has(requestedAircraft)){
  document.body.classList.add('location-menu-active');
  import('../ui/planner/flight-planner.js').then(({createFlightPlanner})=>{createFlightPlanner(params);finishStartup();});
}else{
  document.querySelector('#location-menu').remove();
  import('./game.js').then(finishStartup).catch(error=>{
   console.error('Flight startup failed',error);
   const loading=document.querySelector('#startup-loading');
   loading.querySelector('.startup-track')?.remove();
   loading.querySelector('strong').textContent='Flight could not start';
   loading.querySelector('small').textContent=error.message||String(error);
   const retry=document.createElement('button');retry.textContent='Retry flight';retry.onclick=()=>location.reload();
   const setup=document.createElement('a');setup.textContent='Return to flight setup';setup.href='/?setup=1';setup.style.color='inherit';
   loading.append(retry,setup);
  });
}
}
