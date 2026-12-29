import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightProjection} from './flight-projection.js';
import {cloudFeed,createThermalSurvey,visionFade} from '../atmosphere/thermal-vision.js';
import {terrainObscuresAirflow} from '../atmosphere/lift-flow-probe.js';
import {thermalStrandRenderer} from '../rendering/thermal-strands.js';
import './thermal-vision.css';

export function createThermalVision({canvas,guide,opacity,scene,flow,air,height,cloudMode,exploring}){
 const render=thermalStrandRenderer(scene,flow.streakGeometry,canvas);
 const panel=document.createElement('aside');
 panel.id='thermal-vision';
 panel.hidden=true;
 panel.innerHTML=`
  <div class="tv-toolbar">
   <details><summary>Thermal Vision</summary>
    <label>Opacity <input type="range" min="10" max="100" step="5"><output></output></label>
    <p>The dashed outline shows one core at your altitude. The speed is thermal air at that core. Base offset is the horizontal distance from the core to its moisture column.</p>
   </details>
   <span class="tv-green">Lift</span><span class="tv-pink">Strong lift</span><span class="tv-blue">Sink</span>
   <button type="button" aria-label="Turn off Thermal Vision" title="Turn off · L">×</button>
  </div>
  <div class="tv-status"><span></span><button type="button" hidden>Use M66 clouds</button></div>
  <div class="tv-tag tv-wing" hidden><span>At your height</span><b></b></div>
  <div class="tv-tag tv-cap" hidden></div>`;
 document.body.append(panel);
 const el=s=>panel.querySelector(s);
 const slider=el('input'),wing=el('.tv-wing'),readout=el('.tv-wing b'),tag=el('.tv-cap'),status=el('.tv-status span');
 const useTransport=el('.tv-status button');
 const canSwitch=!exploring&&!!cloudMode.querySelector('option[value=m66]');
 useTransport.onclick=()=>{
  cloudMode.value='m66';
  cloudMode.dispatchEvent(new Event('change',{bubbles:true}));
  canvas.focus({preventScroll:true});
 };
 const survey=createThermalSurvey(),view=new FlightProjection(),ndc=new Vector3();
 let reviewBounds;
 let previous='off',lastTime,selectedId,columns,phase=new Map(),nextCheck=0,visible,capVisible,capId;
 const sync=()=>{
  slider.value=opacity.value;el('output').value=opacity.value+'%';
 };
 opacity.addEventListener('input',sync);
 sync();
 slider.oninput=()=>{
  opacity.value=slider.value;
  opacity.dispatchEvent(new Event('input'));
 };
 slider.onpointerup=()=>canvas.focus({preventScroll:true});
 function toggle(){
  if(guide.value==='vision')guide.value=previous;
  else{previous=guide.value;guide.value='vision';}
  guide.dispatchEvent(new Event('change'));
  canvas.focus({preventScroll:true});
 }
 el('.tv-toolbar button').onclick=toggle;
 function project(p){
  if(!p)return;
  view.project(p,ndc);
  if(ndc.z>=1||ndc.z<=-1||Math.abs(ndc.x)>.95||Math.abs(ndc.y)>.87)return;
  const x=(1+ndc.x)*.5*canvas.clientWidth,y=(1-ndc.y)*.5*canvas.clientHeight;
  if(reviewBounds?.width&&x+80>=reviewBounds.left&&y-60<=reviewBounds.bottom)return;
  return {x,y,score:Math.abs(ndc.x)+.38*Math.abs(ndc.y)};
 }
 function place(node,pos){
  if(node.hidden!==!pos)node.hidden=!pos;
  if(!pos)return;
  const x=Math.max(75,Math.min(canvas.clientWidth-75,pos.x));
  node.style.left=x.toFixed(1)+'px';node.style.top=pos.y.toFixed(1)+'px';
 }
 function clear(){
  if(panel.hidden)return;
  panel.hidden=true;el('details').open=false;
  survey.clear();phase.clear();columns=lastTime=selectedId=visible=undefined;nextCheck=0;
  delete canvas.dataset.thermalVision;
 }
 function update({camera,focus,time,base,caps}){
  const version=cloudMode.value==='moisture'?'M63':cloudMode.value.toUpperCase();
  const moisture=['moisture','m64','m65','m66'].includes(cloudMode.value);
  const offer=canSwitch&&!moisture;
  if(useTransport.hidden!==!offer)useTransport.hidden=!offer;
  if(panel.hidden)panel.hidden=false;
  view.sync(camera);
  const sites=survey.update(air,focus,base,view.forward,time);
  const dt=lastTime==null?0:Math.max(0,Math.min(.2,time-lastTime));
  lastTime=time;
  if(sites!==columns){
   columns=sites;nextCheck=0;
   phase=new Map(sites.map(s=>[s.id,phase.get(s.id)??0]));
  }
  if(exploring&&time>=nextCheck)reviewBounds=document.getElementById('scenery-review')?.getBoundingClientRect();
  let best=Infinity,target,wingPos;
  for(const s of sites){
   const speed=s.points.reduce((sum,p)=>sum+Math.max(0,p.up),0)/s.points.length;
   s.travel=phase.get(s.id)+dt*speed*12;
   phase.set(s.id,s.travel);
   if(!s.wing||visionFade(s.wing,focus)<.1)continue;
   const pos=project(s.wing);
   if(!pos)continue;
   const score=pos.score+Math.hypot(s.wing.x-focus.x,s.wing.z-focus.z)/12000-(s.id===selectedId ? .12 : 0);
   if(score<best){best=score;target=s;wingPos=pos;}
  }
  const check=selectedId!==target?.id||time>=nextCheck;
  if(check){
   selectedId=target?.id;nextCheck=time+.25;
   visible=target&&!terrainObscuresAirflow(camera.position,target.wing,height);
  }
  if(!visible){target=null;wingPos=null;}
  if(target){
   const p=target.wing;
   const km=Math.hypot(p.x-focus.x,p.z-focus.z)/1000;
   const value='+'+p.up.toFixed(1)+' m/s · '+km.toFixed(1)+' km';
   if(readout.textContent!==value)readout.textContent=value;
  }
  place(wing,wingPos);
  // With a wing marker, never pair it with another site's cloud. Looking
  // up, show a cap even if its old feeder has disappeared completely.
  let cap,capPos,id;
  if(moisture)for(const source of caps){
   if(!source.moistColumn||target&&source.id!==target.id)continue;
   const candidate=cloudFeed(source);
   const pos=project(candidate);
   if(!target&&(!pos||pos.score>=(capPos?.score??Infinity)))continue;
   cap=candidate;capPos=pos;id=source.id;
   if(target)break;
  }
  if(check||capId!==id){
   capId=id;
   capVisible=cap&&!terrainObscuresAirflow(camera.position,cap,height);
  }
  if(!capVisible)capPos=null;
  if(wingPos&&capPos&&Math.abs(capPos.x-wingPos.x)<145&&Math.abs(capPos.y-wingPos.y)<65)capPos=null;
  const offset=target&&cap?Math.hypot(target.wing.x-cap.x,target.wing.z-cap.z):null;
  const separation=offset==null?'':'Base offset '+Math.round(offset/10)*10+' m';
  place(tag,capPos);
  if(capPos) {
   const label=version+' · '+cap.state;
   if(tag.textContent!==label)tag.textContent=label;
  }
  const note=!moisture?(offer?'Compare cloud feed':exploring?'Choose M66 in Cloud mode to compare cloud feed':'Cloud feed unavailable here'):
   !target?'No core marked at your height':
   !cap?'No matching moisture column':capPos?separation:version+' · '+cap.state+'  ·  '+separation;
  if(status.textContent!==note)status.textContent=note;
  render(sites,focus,Number(opacity.value)/100,target);
  const current=target?.id??'search';
  if(canvas.dataset.thermalVision!==current)canvas.dataset.thermalVision=current;
 }
 return {update,clear,toggle,dispose(){opacity.removeEventListener('input',sync);panel.remove();}};
}
