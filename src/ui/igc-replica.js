import * as THREE from 'three';
import {readIgc,calibrate,reconstructedAir} from '../flight/igc-replica.js';
import './igc-replica.css';

const clock=t=>new Date(Math.round(t)*1000).toISOString().slice(11,19);
const signed=n=>(n>0?'+':'')+n.toFixed(1);
const km=n=>(n/1000).toFixed(1)+' km';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// A simplified, translucent span marker for the reference in live flight.
function makeGhost(scene){
 const ghost=new THREE.Group(),skin=new THREE.MeshBasicMaterial({color:0x38edf2,transparent:true,opacity:.8});
 function part(x,y,z,w,h,l,angle=0){
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),skin);
  mesh.scale.set(w/2,h/2,l/2);mesh.position.set(x,y,z);mesh.rotation.z=angle;ghost.add(mesh);
 }
 part(0,0,0,.64,.85,7);part(0,.6,-3,.18,1.4,1);part(0,1.22,-3,3,.14,.58);
 for(const side of [-1,1]){
  part(side*4.4,.22,.34,9.3,.18,1.05,side*.04);
  part(side*8.9,.63,.31,.16,.66,.36,-side*.22);
 }
 ghost.visible=false;scene.add(ghost);return ghost;
}

export function mountReplica({airport,scene,camera,aircraft,position,weather,preview,launch,ground,focus}){
 const ghost=makeGhost(scene),panel=document.createElement('div');
 panel.id='replica';
 panel.innerHTML=`<div id="rep-pointer" hidden></div><section class="rep-card">
  <header><strong>FRYA &nbsp; / &nbsp; M69</strong><button id="rep-fold" aria-label="Toggle dashboard">−</button></header>
  <div id="rep-body"><h2 id="rep-name">Flight replay</h2><small id="rep-date"></small>
  <canvas width="560" height="270" id="rep-map" aria-label="North-up track"></canvas>
  <div id="rep-stats"></div><div id="rep-offset"></div>
  <div class="rep-row"><select id="rep-mode" aria-label="Air model"><option value="model">Independent air</option><option value="cores">Reconstructed lift</option><option value="fit">Calibrated trial</option></select>
  <label><input type="checkbox" id="rep-ghost" checked> Ghost</label></div>
  <div class="rep-row"><button id="rep-fly">Fly from here</button><button id="rep-return">Replay</button></div>
  <details><summary>Weather & calibration</summary><p id="rep-weather"></p>
  <p id="rep-cal"></p><button id="rep-save">Save comparison</button></details>
  <label class="rep-file">Import local IGC<input type="file" accept=".igc,.IGC" id="rep-file"></label>
  <p id="rep-notice" role="status"></p></div></section>
  <section id="rep-deck">
   <div class="rep-row"><button id="rep-play">Pause</button><select aria-label="Replay speed" id="rep-rate">${[1,2,5,10,30,60].map(v=>'<option value="'+v+'">'+v+'×</option>').join('')}</select>
    <output id="rep-clock"></output><select id="rep-chapter" aria-label="Jump to climb"></select>
    <button id="rep-view">Overhead</button></div>
   <div class="rep-chart"><canvas id="rep-profile" width="1600" height="104"></canvas><input aria-label="Recorded time" type="range" id="rep-time" min="0" step="0.1"></div>
  </section>`;
 document.body.append(panel);
 const el=id=>panel.querySelector('#rep-'+id),note=text=>el('notice').textContent=text;
 let track,time=0,playing=true,live=false,overhead=false,start=0,model='model',report,comparison=[],last=-1;
 let point,heading=0,seek=true,scale,ox,oz,maxAlt,highlights=[],loading=false,requested=false;
 const pointer=el('pointer'),projected=new THREE.Vector3();
 function guide(){
  pointer.hidden=!ghost.visible;
  if(pointer.hidden)return;
  camera.updateMatrixWorld();
  projected.copy(ghost.position).project(camera);
  const behind=projected.z>1;
  const x=projected.x*(behind?-1:1),y=-projected.y*(behind?-1:1);
  const edge=behind||Math.abs(x)>.87||Math.abs(y)>.84;
  const factor=edge?1/Math.max(.0001,Math.abs(x)/.87,Math.abs(y)/.84):1;
  pointer.style.left=(50+50*x*factor)+'%';
  pointer.style.top=(50+50*y*factor)+'%';
  const dir=behind?'Behind':Math.abs(x)>Math.abs(y)?x>0?'Right →':'← Left':y>0?'Below ↓':'Above ↑';
  pointer.textContent=(edge?dir:'◇ IGC')+' · '+Math.round(ghost.position.distanceTo(position))+' m';
 }
 function load(text){
  const next=readIgc(text,airport);
  const historical=next.day==='2026-05-24';
  const sampler=weather(historical,next.day);
  const score=calibrate(next,sampler);
  track=next;report=score;model=el('mode').value='model';comparison=[];
  el('mode').options[2].disabled=score.before===null||score.gain===1;
  el('mode').options[1].disabled=!track.cores.length;
  const xs=track.points.map(p=>p.x),zs=track.points.map(p=>p.z);
  const bounds=a=>a.reduce(([lo,hi],n)=>[Math.min(lo,n),Math.max(hi,n)],[Infinity,-Infinity]);
  const [x0,x1]=bounds(xs),[z0,z1]=bounds(zs);
  scale=Math.min(510/Math.max(1,x1-x0),224/Math.max(1,z1-z0));ox=280-(x0+x1)*scale/2;oz=135-(z0+z1)*scale/2;
  maxAlt=Math.max(1,...bounds(track.points.map(p=>p.y+airport.elevationM)));
  el('name').textContent=track.type+' · '+(historical?'Frya':'IGC');
  el('date').textContent=track.day+'   /   '+clock(track.first)+' UTC   /   '+km(track.points.reduce((s,p,i,a)=>i?s+Math.hypot(p.x-a[i-1].x,p.z-a[i-1].z):0,0));
  el('time').max=track.duration;
  el('weather').textContent=(historical?'24 May · 12 UTC station winds at Bjorli, Fokstua and Venabu with estimated upper wind and thermal profile. Fixed afternoon conditions.':'Fair weather preset. No historical profile for this date.')+' Altitude uses '+track.channel+' with '+signed(track.offset)+' m offset. Attitude is estimated. AS 33 Me visual proxy.';
  const n=score.rows.length-score.split;
  el('cal').textContent=score.before===null?'Too few independent turns to fit.':
   'Net climb error over '+n+' later circles · '+score.before.toFixed(2)+' → '+score.after.toFixed(2)+' m/s MAE. Thermal multiplier '+score.gain.toFixed(2)+'× from '+score.split+' earlier circles. Assumes 0.8 m/s sink. Trial only.';
  const list=el('chapter');list.replaceChildren(new Option('Jump to climb',''),new Option('Start of log','0'));
  highlights=[];
  for(const c of track.cores){
   const prev=highlights.at(-1);
   if(!prev||c.t-prev.end>45)highlights.push({start:c.t-45,end:c.t+45,peak:c});
   else{prev.end=c.t+45;if(c.climb>prev.peak.climb)prev.peak=c;}
  }
  highlights.forEach((h,i)=>list.add(new Option('Climb '+(i+1)+' · '+signed(h.peak.climb)+' m/s',h.start)));
  time=highlights[0]?.start??0;playing=true;seek=true;last=-1;
  preview();note('Replay · AS 33 Me visual proxy');drawProfile();
 }
 function drawProfile(){
  const ctx=el('profile').getContext('2d');
  ctx.clearRect(0,0,1600,104);ctx.fillStyle='#235753';
  for(const h of highlights)ctx.fillRect(h.start/track.duration*1600,0,(h.end-h.start)/track.duration*1600,104);
  ctx.beginPath();
  for(const p of track.points)ctx.lineTo(p.t/track.duration*1600,98-90*(p.y+airport.elevationM)/maxAlt);
  ctx.lineWidth=3;ctx.strokeStyle='#67dcd4';ctx.stroke();
 }
 function drawMap(){
  const ctx=el('map').getContext('2d');
  ctx.clearRect(0,0,560,270);ctx.strokeStyle='#253f51';ctx.lineWidth=1;
  for(let i=0;i<560;i+=54){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,270);ctx.moveTo(0,i);ctx.lineTo(560,i);ctx.stroke();}
  const xy=p=>[ox+p.x*scale,oz+p.z*scale];
  const line=(a,color,width)=>{ctx.beginPath();for(const p of a)ctx.lineTo(...xy(p));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
  line(track.points,'#7894a6',2);
  if(live)line(comparison,'#ffbd69',4);
  function dot(p,color,size){ctx.beginPath();ctx.arc(...xy(p),size,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();}
  for(const h of highlights)dot(h.peak,'#45ad99',6);
  dot({x:0,z:0},'#fff',5);
  if(!live||el('ghost').checked)dot(point,'#62f7fa',10);
  if(live)dot(position,'#ffbd69',7);
  ctx.font='bold 20px system-ui';ctx.fillStyle='#9db8c9';ctx.fillText('N ↑',14,28);
  ctx.fillText('ENRI',ox+10,oz+7);
 }
 function go(t){time=clamp(t,0,track.duration);seek=true;last=-1;playing=false;el('play').textContent='Play';}
 el('time').oninput=e=>go(+e.target.value);
 el('chapter').onchange=e=>{if(e.target.value!=='')go(+e.target.value);e.target.value='';};
 el('view').onclick=()=>{overhead=!overhead;el('view').textContent=overhead?'Chase':'Overhead';};
 el('play').onclick=()=>{if(!track)return;if(time>=track.duration)time=0;playing=!playing;el('play').textContent=playing?'Pause':'Play';};
 el('fold').onclick=()=>{el('body').hidden=!el('body').hidden;el('fold').textContent=el('body').hidden?'+':'−';};
 el('mode').onchange=e=>{
  model=e.target.value;
  note(model==='cores'?'Training · estimated lift follows the recorded circles.':model==='fit'?'Trial · changes thermal strength only. Check the later-circle errors.':'Independent air · no inferred lift added.');
  focus();
 };
 el('file').onchange=async e=>{
  const file=e.target.files[0];if(!file||live||loading)return;
  loading=true;el('fly').disabled=true;
  try{if(file.size>16e6)throw Error('File exceeds 16 MB');load(await file.text());el('play').textContent='Pause';}
  catch(error){note(error.message);}finally{loading=false;el('fly').disabled=false;e.target.value='';}
 };
 function air(p,a,t){
  if(!live||model==='model')return a;
  const delta=model==='fit'?a.thermal*(report.gain-1):Math.max(0,reconstructedAir(track.cores,start+t,p)-Math.max(0,a.thermal));
  return {...a,thermal:a.thermal+delta,up:clamp(a.up+delta,-7.5,8.5)};
 }
 function fly(){
  if(!track||live||loading)return;
  const p=track.at(time);
  // Give the reference an initial lead so the cockpit starts looking at it.
  p.x-=85*Math.sin(p.heading);p.z+=85*Math.cos(p.heading);
  const floor=ground(p);
  if(p.gap||p.gs<12||!Number.isFinite(floor)||p.y-floor<150||time>track.duration-15){
   go(time);note('Select an airborne point at least 150 m above terrain.');return;
  }
  live=true;start=time;comparison=[];last=-1;
  panel.classList.add('live');el('file').disabled=el('mode').disabled=true;el('file').parentElement.hidden=true;
  el('fly').hidden=true;el('return').hidden=false;el('deck').hidden=true;
  launch({...p,headingDeg:(p.heading*180/Math.PI+360)%360,groundMslM:floor+airport.elevationM});
  note('AS 33 Me · 85 m behind at start. R restarts the leg. Replay ends your attempt.');
 }
 el('fly').onclick=fly;
 el('return').onclick=()=>{
  if(!live)return;
  live=false;ghost.visible=false;pointer.hidden=true;el('file').parentElement.hidden=false;preview();go(time);panel.classList.remove('live');
  el('file').disabled=el('mode').disabled=el('fly').hidden=el('deck').hidden=false;
  el('return').hidden=true;note('Attempt retained until next flight. Save under Weather & calibration.');
 };
 el('return').hidden=true;
 el('save').onclick=()=>{
  if(!track)return;
  const data={units:'metres, seconds, m/s; x east, y above Frya, z south',day:track.day,type:track.type,referenceStartUTC:track.first,airfield:airport.icao,
   calibration:report,cores:track.cores,comparison};
  const a=document.createElement('a');a.download='M69-comparison.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 };
 function update(dt,elapsed,own,paused){
  if(!track){if(!requested){
   requested=loading=true;
   fetch('/tmp/m69-compare/778.igc').then(r=>{if(!r.ok)throw Error();return r.text();}).then(load)
    .catch(()=>note('Import the Frya ASG 29E flight or another local IGC.')).finally(()=>{loading=false;el('file').disabled=false;});
   el('file').disabled=true;
  }return;}
  if(live)time=Math.min(track.duration,start+elapsed);
  else if(playing&&!paused){
   time=Math.min(track.duration,time+dt*Number(el('rate').value));
   if(time>=track.duration)go(time);
  }
  point=track.at(time);
  const {x,y,z,bank,vs,gs}=point;
  const vehicle=live?ghost:aircraft;
  ghost.visible=live&&el('ghost').checked&&!point.gap&&start+elapsed<=track.duration;
  vehicle.position.set(x,y,z);
  vehicle.rotation.set(-Math.atan2(vs,Math.max(gs,10))-.035,Math.PI-point.heading,bank,'YXZ');
  if(!live){
   position.set(x,y,z);
   heading=seek?point.heading:heading+Math.atan2(Math.sin(point.heading-heading),Math.cos(point.heading-heading))*(1-Math.exp(-dt*4));
   seek=false;
   camera.position.set(x-Math.sin(heading)*34,y+8,z+Math.cos(heading)*34);
   if(overhead)camera.position.set(x,y+490,z+120);
   camera.lookAt(x,y,z);camera.updateMatrixWorld();
   el('time').value=time;el('clock').textContent=clock(time)+' / '+clock(track.duration);
  }
  if(Math.abs(time-last)<.2&&last>=0)return;
  last=time;
  const msl=y+airport.elevationM;
  const row=(label,a,b='')=>'<span>'+label+'</span><b>'+a+'</b><em>'+b+'</em>';
  el('stats').innerHTML=row('At '+clock(time),'IGC',live?'YOU':'')+
   row('MSL · m',Math.round(msl),live?Math.round(position.y+airport.elevationM):'')+
   row('Ground · km/h',Math.round(gs*3.6),live?Math.round(own.gs*3.6):'')+
   row('Climb · m/s',signed(vs),live?signed(own.vs):'');
  if(live){
   const distance=Math.hypot(x-position.x,z-position.z);
   el('offset').textContent=time===track.duration?'Reference finished':km(distance)+' apart · '+signed(position.y-y)+' m altitude Δ';
   if(!comparison.length||time-comparison.at(-1).t>=1)comparison.push({t:time,x:position.x,y:position.y,z:position.z,msl:position.y+airport.elevationM,
    gs:own.gs,vs:own.vs,reference:point,distance,air:model});
  }else{
   const c=track.cores.filter(c=>Math.abs(time-c.t)<=45).sort((a,b)=>Math.abs(time-a.t)-Math.abs(time-b.t))[0];
   el('offset').textContent=point.gap?'GPS gap · interpolated':c?'Orbit ≈ '+Math.round(c.radius)+' m · drift '+Math.hypot(c.east,c.south).toFixed(1)+' m/s':'Green marks · inferred climbs';
  }
  drawMap();
 }
 return {panel,update,guide,air,get live(){return live;},get loaded(){return !!track;},get start(){return start;},
  restart(){comparison=[];last=-1;},dispose(){ghost.removeFromParent();ghost.traverse(n=>{n.geometry?.dispose();n.material?.dispose();});panel.remove();}};
}
