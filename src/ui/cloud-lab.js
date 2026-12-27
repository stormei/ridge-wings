// Select the same shader feature chain as a Bjorli flight before module initialization.
const url=new URL(location.href);
url.searchParams.set('location','bjorli');
url.searchParams.set('passprofile','gpu');
history.replaceState(null,'',url);
const $=id=>document.getElementById(id);
const rad=Math.PI/180,base=1500,depth=1300;
let yaw=0,pitch=-.08,distance=3200,seed=.31,playing=false,clock=0;
const panels=[],status=$('status');
function preset(){
 [yaw,pitch,distance]={
  side:[0,-.08,3200],base:[.55,-.56,1700],sun:[0,-.31,2300],top:[-.65,.42,3400]
 }[$('view').value];
 if($('view').value==='sun'){$('azimuth').value=8;$('sun').value=24;}
}
function formation(age){
 const sources=[],mode=$('scene').value;
 const count=mode==='cell'?1:mode==='street'?9:19;
 for(let i=0;i<count;i++){
  const phase=(seed+i*.618034)%1;
  const life=i?(age+phase*65)%100:age;
  const growth=Math.min(1,.28+life/49);
  const decay=Math.min(1,(102-life)/38);
  const step=Math.ceil(i/2)*(i%2?1:-1);
  const x=mode==='street'?step*1640:Math.sin(i*7.3+seed*5)*7000;
  sources.push({x:i?x:0,z:i?-Math.ceil(i/3)*1130:0,base,
   cloudTop:base+depth*growth*(.83+.17*Math.sin(phase*23)),
   cloud:.95*growth*decay,cloudSupply:Math.min(1,growth+.21)*Math.max(0,Math.min(1,(76-life)/20)),
   cloudRadius:650+310*growth,cloudAspect:1.24,cloudAngle:phase*2,
   cloudShear:{x:+$('shear').value,z:0},cloudLobe:phase});
 }
 return sources;
}
async function start(){
 const [{createFlightRenderer},{loadBabylonSky},THREE]=await Promise.all([
  import('../rendering/babylon/renderer.js'),import('../rendering/babylon/sky.js'),import('three')]);
 const camera=new THREE.PerspectiveCamera(44,1,.3,120000),root=new THREE.Scene();
 async function panel(id,comparison){
  const canvas=$(id).querySelector('canvas');
  const renderer=await createFlightRenderer({canvas});
  const sky=renderer.sky=await loadBabylonSky(renderer.scene,{localBudget:true});
  panels.push({renderer,sky,comparison,canvas});
 }
 const convection=url.searchParams.get('cloudMode')==='convection';
 if(convection){
  $('current').querySelector('b').textContent='M61 · Convective volumes';
  $('reference').querySelector('b').textContent='M60 · Thermal plumes';
  $('compare').textContent='Compare M60';
  // Keep M60 accessible when it is the comparison panel. A saved
  // in-game choice must not silently override either Lab preview.
  const plumes=$('fly-plumes');
  const link=document.createElement('a');
  const flight=new URL(plumes.href);
  flight.searchParams.set('cloudMode','convection');
  link.href=flight;
  link.textContent='Fly M61 from Bjorli ↗';
  plumes.before(link);
  plumes.hidden=true;
 }
 await panel('current',convection?'convection':'plumes');
 $('detail').onclick=()=>{const b=$('detail');b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));};
 $('compare').onclick=async()=>{
  const button=$('compare');
  if(panels.length===1){
   status.textContent=convection?'Preparing M60…':'Preparing M59…';status.hidden=false;button.disabled=true;
   try{await panel('reference',convection?'plumes':'soaring');}catch(error){fail(error);return;}
   status.hidden=true;button.disabled=false;
  }
  $('reference').hidden=!$('reference').hidden;
  if(convection)$('fly-plumes').hidden=$('reference').hidden;
  button.setAttribute('aria-pressed',String(!$('reference').hidden));
 };
 const stage=document.querySelector('main');
 stage.onpointerdown=e=>stage.setPointerCapture(e.pointerId);
 stage.onpointermove=e=>{
  if(!stage.hasPointerCapture(e.pointerId))return;
  yaw-=e.movementX*.006;pitch=Math.max(-1.49,Math.min(1.49,pitch+e.movementY*.005));
 };
 stage.onwheel=e=>{
  e.preventDefault();distance=Math.max(350,Math.min(10500,distance*Math.exp(e.deltaY*.001)));
 };
 $('view').onchange=preset;
 $('seed').onclick=()=>{seed=(seed+.381966)%1;};
 $('play').onclick=()=>{playing=!playing;$('play').textContent=playing?'Pause':'Play';};
 $('reset').onclick=()=>{
  if(playing)$('play').click();
  clock=0;$('detail').setAttribute('aria-pressed','false');
  for(const input of document.querySelectorAll('input'))input.value=input.defaultValue;
  $('scene').selectedIndex=$('view').selectedIndex=0;seed=.31;preset();
 };
 const sunDirection=new THREE.Vector3();
 let then=performance.now(),frames=0,last=then,ready=false;
 function draw(now){
  if(playing){
   clock+=Math.min(.1,(now-then)/1000)*3;
   if(clock>=1){$('age').value=(+$('age').value+1)%101;clock-=1;}
  }
  then=now;
  const age=+$('age').value,angle=+$('azimuth').value*rad,el=+$('sun').value*rad;
  const sources=formation(age);
  const stageName=age<40?'Growing':age<65?'Mature':'Fading';
  const readouts=[stageName+' '+age+'%', $('shear').value+' m',$('sun').value+'°',$('azimuth').value+'°'];
  document.querySelectorAll('output').forEach((o,i)=>{if(o.value!==readouts[i])o.value=readouts[i];});
  sunDirection.set(Math.sin(angle)*Math.cos(el),Math.sin(el),-Math.cos(angle)*Math.cos(el));
  const target=base+390;
  camera.position.set(distance*Math.sin(yaw)*Math.cos(pitch),Math.max(20,target+distance*Math.sin(pitch)),distance*Math.cos(yaw)*Math.cos(pitch));
  camera.lookAt(0,target,0);
  for(const panel of panels){
   const {renderer,sky,comparison,canvas}=panel;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)continue;
   if(renderer.width!==w||renderer.height!==h)renderer.setSize(w,h,false);
   camera.aspect=w/h;camera.updateProjectionMatrix();
   const key=[age,seed,$('shear').value,$('scene').value].join('/');
   if(panel.key!==key){
    sky.setSoaringClouds(sources,{x:0,z:0},depth,comparison);panel.key=key;
   }
   const cover={cell:.01,street:.24,field:.41}[$('scene').value];
   sky.update({sunDirection,temporalUpscale:$('detail').getAttribute('aria-pressed')!=='true',altitude:camera.position.y,weather:{base,depth,cover,highCover:0,comparison,quality:'cinematic'}});
   renderer.render(root,camera);
  }
  frames++;
  if(!ready&&panels[0].canvas.dataset.cloudHistory==='reproject'){
   status.hidden=true;ready=true;
  }
  if(now-last>750){
   for(const {canvas} of panels){
    if(!canvas.clientWidth)continue;
    const gpu=JSON.parse(canvas.dataset.flightPasses||'{}').gpuMedianMs?.['Cumulus motion'];
    const label=canvas.parentElement.querySelector('b');
    label.dataset.name??=label.textContent;
    label.textContent=label.dataset.name+' · '+canvas.dataset.cloudMarch+(gpu?' · '+gpu+' ms GPU march':'');
   }
   $('stats').textContent=Math.round(distance)+' m range · '+Math.round(camera.position.y)+' m altitude · '+Math.round(frames*1000/(now-last))+' FPS';
   last=now;frames=0;
  }
  requestAnimationFrame(draw);
 }
 requestAnimationFrame(draw);
}
function fail(error){status.hidden=false;status.textContent=error.message;console.error(error);}
start().catch(fail);
