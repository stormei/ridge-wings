import {pilotFeedback} from './pilot-feedback.js';
import {createFlightRenderer} from '../rendering/babylon/renderer.js';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createReplayLine} from './replay-line.js';
import {loadFlights,flightStats,replaySample,replayRange} from '../flight/flight-recording.js';
import {airflowColor,airflowPalette} from '../flight/airflow-color.js';
import {compareThermalTurns} from '../flight/advanced-thermalling.js';
import {createThermalTurnView} from './weather/thermal-turn-view.js';
import {compareGhostCoreDistance,ghostPathSeconds} from '../flight/thermalling-replay-cues.js';
import {imageryUrl} from '../scenery/swiss-scenery.js';
import './flight-analysis.css';
document.body.innerHTML=`<header><div><small>RIDGEWINGS / DEBRIEF</small><h1>Flight analysis</h1></div><a href="/?setup=1">Back to flight setup</a></header><main><div class="review-left"><div class="replay-scene"><div class="scene-label"><b id="flight-name">Recorded flight</b><small>Drag to orbit · scroll to zoom · right-drag to pan</small></div><div class="legend"><span style="color:#ffb44b">● Climbing</span><span style="color:#65b9ee">● Sinking</span><span style="color:#b9d7d0">● Level</span></div><div class="credit">Aerial imagery: © Esri, Maxar, Earthstar & GIS User Community / © swisstopo for Schänis</div></div><div class="replay-controls"><button id="play">Play</button><output id="clock">00:00</output><input id="timeline" aria-label="Replay time" type="range" min="0" step="0.1" value="0"><select id="rate" aria-label="Playback speed"><option value="1">1×</option><option value="5" selected>5×</option><option value="10">10×</option><option value="30">30×</option></select><button id="fit">Fit flight</button></div><div class="graph-label">Altitude MSL (feet) · shaded ground elevation · click or drag to seek</div><canvas class="barogram" aria-label="Flight altitude and terrain graph"></canvas></div><aside><label for="flights">Saved flights</label><select id="flights"></select><section id="pilot-review" hidden></section><div id="stats"></div><h3>At replay cursor</h3><div id="live"></div><p class="review-note">Lift is the recorded vertical movement of the air, not the glider’s climb rate. Ridge lift and thermal lift can coexist; climb also depends on speed and glider sink.</p><p class="review-note">Last 20 flights saved on this browser. Terrain is a lightweight snapshot of the elevation data available when the flight ended; it is not a new high-resolution survey.</p><button id="export">Export flight JSON</button><p id="status" role="status"></p></aside></main>`;
const $=s=>document.querySelector(s),host=$('.replay-scene'),graph=$('.barogram');
const clock=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`;
let rows=[],flight,time=0,playing=false,terrain,path,epoch=0;
let thermalTurns=[],turnPaths=[],corePath;
const renderer=await createFlightRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(0x819eac);host.prepend(renderer.domElement);
const coreCanvas=document.createElement('canvas');coreCanvas.hidden=true;
coreCanvas.setAttribute('role','img');coreCanvas.setAttribute('aria-label','North-up comparison of both flight paths around the thermal core');
renderer.domElement.after(coreCanvas);
const coreView=createThermalTurnView(coreCanvas,{formatTime:clock,onCue:seekThermallingCue});
let coreAligned=false,coreViewAvailable=false;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,1,200000),controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
scene.add(new THREE.HemisphereLight(0xffffff,0x506147,2));const sun=new THREE.DirectionalLight(0xfff3dc,2.2);sun.position.set(-8000,16000,5000);scene.add(sun);
const marker=new THREE.Group(),body=new THREE.Mesh(new THREE.ConeGeometry(12,42,8),new THREE.MeshBasicMaterial({color:0xffffff}));body.rotation.x=-Math.PI/2;marker.add(body);const wing=new THREE.Mesh(new THREE.BoxGeometry(100,4,13),body.material);marker.add(wing);scene.add(marker);
const coreMarker=new THREE.Group();
const coreMaterial=new THREE.MeshBasicMaterial({color:0xfff1ce,side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true});
const coreRing=new THREE.Mesh(new THREE.RingGeometry(22,25,40),coreMaterial);
coreRing.rotation.x=-Math.PI/2;
const coreDot=new THREE.Mesh(new THREE.SphereGeometry(5,16,8),coreMaterial);
coreRing.renderOrder=6;coreDot.renderOrder=6;
coreMarker.add(coreRing,coreDot);coreMarker.visible=false;scene.add(coreMarker);
const hasCore=s=>Number.isFinite(s.coreX)&&Number.isFinite(s.coreZ);
const metric=(label,value)=>`<div class="metric"><small>${label}</small><b>${value}</b></div>`;
const ft=m=>Math.round(m*3.28084).toLocaleString();
function disposeObject(object){if(!object)return;scene.remove(object);object.geometry.dispose();object.material.map?.dispose();object.material.dispose();}
function makeReplayLine(points,options,order,colors){
 const line=createReplayLine(points,colors,options);
 line.material.resolution.set(host.clientWidth,host.clientHeight);
 line.renderOrder=order;
 scene.add(line);return line;
}
function fit(){if(!terrain)return;const box=new THREE.Box3().setFromObject(terrain).expandByObject(path),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),span=Math.max(size.x,size.z,3000);controls.target.copy(center);camera.position.set(center.x+span*.5,center.y+span*.85,center.z+span*.8);controls.update();}
function focusThermalTurns(turns){
 playing=false;$('#play').textContent='Play';time=turns[0].start;
 if(coreAligned){updateCursor();return;}
 const start=turns[0].start,end=turns.at(-1).end;
 const box=new THREE.Box3();
 for(const s of replayRange(flight.samples,start,end)){
  box.expandByPoint(new THREE.Vector3(s.x,s.y,s.z));
  if(hasCore(s))box.expandByPoint(new THREE.Vector3(s.coreX,s.y,s.coreZ));
 }
 const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),span=Math.max(size.x,size.z,180);
 controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(span*.15,span*1.5,span*.5));controls.update();
 updateCursor();
}
const turnsPanel=document.createElement('section');
turnsPanel.id='thermal-turns';turnsPanel.hidden=true;
$('#stats').before(turnsPanel);
const cueReadout=document.createElement('p');cueReadout.className='thermal-cue-note';cueReadout.hidden=true;
cueReadout.setAttribute('aria-live','polite');turnsPanel.after(cueReadout);
const ghostComparison=document.createElement('div');ghostComparison.className='ghost-comparison';ghostComparison.hidden=true;
ghostComparison.setAttribute('aria-live','polite');cueReadout.after(ghostComparison);
function showGhostComparison(comparison){
 ghostComparison.hidden=false;
 if(!comparison){ghostComparison.textContent=`Recorded core distance unavailable ${ghostPathSeconds} seconds after this cue.`;return;}
 const {actualDistance,ghostDistance,closerBy}=comparison;
 const difference=Math.round(Math.abs(closerBy));
 const outcome=difference?`Estimated ${difference} m ${closerBy>0?'closer to':'farther from'} the core`:'Within 1 m of the recorded core distance';
 ghostComparison.innerHTML=`<strong>${outcome}</strong><small>After ${ghostPathSeconds} s · Ghost ${ghostDistance.toFixed(1)} m · Recorded ${actualDistance.toFixed(1)} m</small>`;
}
function seekThermallingCue(cue,turn,action){
 const comparison=compareGhostCoreDistance(cue,flight.samples);
 coreView.selectCue(cue,comparison);
 const ghostKey=legend.querySelector('.ghost-key');if(ghostKey)ghostKey.hidden=false;
 const actualKey=legend.querySelector('.actual-endpoint-key');if(actualKey)actualKey.hidden=!comparison;
 playing=false;$('#play').textContent='Play';time=cue.t;updateCursor();
 const reason=cue.action==='ease'?'You were heading toward the core. Briefly easing bank could carry the circle farther into lift.':'You were moving away from the core. Tightening the turn could bring you back toward it sooner.';
 cueReadout.textContent=`${turn} turn · ${clock(cue.t)} · ${action}. ${reason} The ghost shows the next ${ghostPathSeconds} seconds at the suggested bank.`;
 showGhostComparison(comparison);
}
const turnColours=['#e8bf80','#8edcca'];
const fitTurns=document.createElement('button');fitTurns.type='button';fitTurns.textContent='Fit both turns';fitTurns.hidden=true;
fitTurns.onclick=()=>focusThermalTurns(thermalTurns);
$('#fit').before(fitTurns);
const viewButtons=document.createElement('div');
viewButtons.className='replay-views';viewButtons.setAttribute('role','group');viewButtons.setAttribute('aria-label','Thermal replay view');viewButtons.hidden=true;
viewButtons.innerHTML='<button type="button" aria-pressed="true">3D flight</button><button type="button" aria-pressed="false">Core-aligned</button>';
fitTurns.before(viewButtons);
const [worldViewButton,coreViewButton]=viewButtons.children;
worldViewButton.onclick=()=>setCoreAligned(false);coreViewButton.onclick=()=>setCoreAligned(true);
const legend=$('.legend'),standardLegend=legend.innerHTML;
const viewStart=()=>coreAligned?thermalTurns[0].start:0;
const viewEnd=()=>coreAligned?thermalTurns.at(-1).end:flight.samples.at(-1).t;
const clampViewTime=t=>Math.min(viewEnd(),Math.max(viewStart(),t));
function setCoreAligned(aligned){
 coreAligned=aligned&&coreViewAvailable;
 viewButtons.hidden=!coreViewAvailable;
 worldViewButton.setAttribute('aria-pressed',String(!coreAligned));
 coreViewButton.setAttribute('aria-pressed',String(coreAligned));
 coreView.selectCue(null);coreView.setVisible(coreAligned);renderer.domElement.hidden=coreAligned;
 cueReadout.hidden=!coreAligned;
 ghostComparison.hidden=true;
 if(coreAligned)cueReadout.textContent=coreView.cueCount?'Select a marker to see why a bank change might help.':'No clear bank correction detected in these turns.';
 $('.credit').hidden=coreAligned;
 $('.scene-label small').textContent=coreAligned?'North up · Distance from the thermal core':'Drag to orbit · scroll to zoom · right-drag to pan';
 const coreKey=legend.querySelector('.core-key');
 if(coreKey)coreKey.textContent=coreAligned?'⊙ Thermal core':'⊙ Drifting thermal core';
 const cueKey=legend.querySelector('.cue-key');
 if(cueKey)cueKey.hidden=!coreAligned||!coreView.cueCount;
 const ghostKey=legend.querySelector('.ghost-key');if(ghostKey)ghostKey.hidden=true;
 fitTurns.hidden=coreAligned||thermalTurns.length<2;$('#fit').hidden=coreAligned;
 $('#timeline').min=viewStart();$('#timeline').max=viewEnd();
 time=clampViewTime(time);updateCursor();
}
function drawTurnOverlays(lesson){
 turnPaths.forEach(disposeObject);turnPaths=[];disposeObject(corePath);corePath=null;
 coreViewAvailable=false;
 legend.innerHTML=standardLegend;
 if(!lesson)return;
 const selected=thermalTurns.length?replayRange(flight.samples,thermalTurns[0].start,thermalTurns.at(-1).end):flight.samples;
 const corePoints=selected.filter(hasCore).flatMap(s=>[s.coreX,s.y,s.coreZ]);
 if(corePoints.length>=6)corePath=makeReplayLine(corePoints,{color:0xfff1ce,linewidth:2,dashed:true,dashSize:3,gapSize:9},3);
 const tint=new THREE.Color();
 const segments=thermalTurns.map(turn=>replayRange(flight.samples,turn.start,turn.end));
 coreViewAvailable=coreView.setTracks(segments);
 turnPaths=segments.map((segment,i)=>{
  const points=segment.flatMap(s=>[s.x,s.y,s.z]);
  const colors=segment.flatMap(s=>airflowColor(tint,s.lift).toArray());
  return makeReplayLine(points,{linewidth:4,dashed:thermalTurns.length===2&&i===0,dashSize:12,gapSize:7},i===0?5:4,colors);
 });
 if(thermalTurns.length){
  const {lift,strongLift,sink,level}=airflowPalette;
  legend.innerHTML=`<div><span style="color:${lift}">● Lift</span><span style="color:${strongLift}">● Strong lift</span><span style="color:${sink}">● Sink</span><span style="color:${level}">● Near level</span></div>`;
  if(thermalTurns.length===2)legend.insertAdjacentHTML('beforeend','<div><span>– – Previous turn</span><span>━ Latest turn</span></div>');
 }
 if(corePath)legend.insertAdjacentHTML('beforeend','<div><span class="core-key">⊙ Drifting thermal core</span></div>');
 if(coreView.cueCount)legend.insertAdjacentHTML('beforeend',`<div class="cue-key" hidden><span>E · Ease bank</span><span>T · Tighten bank</span></div><div class="ghost-key" hidden><span>··· ${ghostPathSeconds} s ghost path</span><span>○ Ghost endpoint</span><span class="actual-endpoint-key" hidden>◆ Recorded endpoint</span></div>`);
}
function showTurnComparison(){
 const lesson=flight.meta.lesson==='advanced-thermalling';
 thermalTurns=lesson?compareThermalTurns(flight.samples):[];
 turnsPanel.hidden=!lesson;
 if(!lesson)return;
 turnsPanel.innerHTML='<h2>Thermal turns</h2>';
 const retry=document.createElement('a');
 retry.href=`/?${new URLSearchParams({location:flight.meta.location,aircraft:flight.meta.aircraftId??'discus2b'})}`;
 retry.textContent='Back to lesson briefing';
 if(!thermalTurns.length){
  turnsPanel.insertAdjacentHTML('beforeend','<p>No complete turn recorded. Fly two full circles to compare your climb.</p>');
  turnsPanel.append(retry);return;
 }
 if(thermalTurns.length===1)turnsPanel.insertAdjacentHTML('beforeend','<p>One complete turn recorded. Fly another full circle for a comparison.</p>');
 const labels=thermalTurns.length===2?['Previous','Latest']:['First'];
 const formatGain=value=>`${value>=0?'+':''}${Math.round(value)} m`;
 const rows=[['Net gain',turn=>formatGain(turn.gain)],['Mean climb',turn=>`${turn.climb.toFixed(2)} m/s`],
  ['Time descending',turn=>`${Math.round(turn.sinkTime)} s`],['Mean core offset',turn=>`${Math.round(turn.coreOffset)} m`],
  ['Mean airspeed',turn=>`${Math.round(turn.speed)} kt`],['Mean bank',turn=>`${Math.round(turn.bank)}°`]];
 turnsPanel.insertAdjacentHTML('beforeend',`<table><thead><tr><th scope="col">Metric</th>${labels.map((label,i)=>
  `<th scope="col"><button type="button" data-turn="${i}" style="color:${turnColours[i]}">${label}</button></th>`).join('')}</tr></thead>
  <tbody>${rows.map(([label,format])=>`<tr><th scope="row">${label}</th>${thermalTurns.map(turn=>`<td>${format(turn)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
 if(thermalTurns.length===2){
  const change=thermalTurns[1].climb-thermalTurns[0].climb;
  turnsPanel.insertAdjacentHTML('beforeend',`<p>${Math.abs(change)<.005?'Mean climb held steady.':`Mean climb ${change>0?'improved':'fell'} by ${Math.abs(change).toFixed(2)} m/s.`}</p>`);
 }
 for(const button of turnsPanel.querySelectorAll('button[data-turn]'))button.onclick=()=>focusThermalTurns([thermalTurns[Number(button.dataset.turn)]]);
 turnsPanel.append(retry);
}
function tilePoint(lat,lon,z){const n=2**z,r=lat*Math.PI/180;return {x:(lon+180)/360*n,y:(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n};}
function geo(x,z){return {lat:flight.meta.lat-z/111320,lon:flight.meta.lon+x/(111320*Math.cos(flight.meta.lat*Math.PI/180))};}
async function textureTerrain(mesh,token){
 const {bounds}=flight.terrain,a=geo(bounds.minX,bounds.minZ),b=geo(bounds.maxX,bounds.maxZ),location=flight.meta.location;
 let zoom=13,tl,br;do{tl=tilePoint(a.lat,a.lon,zoom);br=tilePoint(b.lat,b.lon,zoom);if((Math.floor(br.x)-Math.floor(tl.x)+1)*(Math.floor(br.y)-Math.floor(tl.y)+1)<=36)break;zoom--;}while(zoom>7);
 const x0=Math.floor(tl.x),y0=Math.floor(tl.y),nx=Math.floor(br.x)-x0+1,ny=Math.floor(br.y)-y0+1,canvas=document.createElement('canvas');canvas.width=nx*256;canvas.height=ny*256;const ctx=canvas.getContext('2d');ctx.fillStyle='#65745c';ctx.fillRect(0,0,canvas.width,canvas.height);
 let failures=0;const jobs=[];for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)jobs.push(new Promise(resolve=>{const img=new Image();img.crossOrigin='anonymous';img.onload=()=>{ctx.drawImage(img,x*256,y*256,256,256);resolve();};img.onerror=()=>{failures++;resolve();};img.src=imageryUrl(location,zoom,x0+x,y0+y);}));await Promise.all(jobs);
 if(token!==epoch)return;
 const uv=mesh.geometry.attributes.uv,position=mesh.geometry.attributes.position;for(let i=0;i<uv.count;i++){const p=geo(position.getX(i),position.getZ(i)),t=tilePoint(p.lat,p.lon,zoom);uv.setXY(i,(t.x-x0)/nx,1-(t.y-y0)/ny);}uv.needsUpdate=true;const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());mesh.material.map=texture;mesh.material.color.set(0xffffff);mesh.material.needsUpdate=true;$('#status').textContent=failures?'Some imagery tiles unavailable; elevation replay still works.':'';
}
function selectFlight(id){
 flight=rows.find(row=>row.id===id)||rows[0];if(!flight)return;time=0;playing=false;$('#play').textContent='Play';const token=++epoch;
 $('#flight-name').textContent=`${flight.meta.lesson==='advanced-thermalling'?'Advanced thermalling · ':''}${flight.meta.name} · ${flight.meta.aircraft} · ${new Date(flight.created).toLocaleString()}`;
 pilotFeedback(flight,clock,t=>{
  playing=false;$('#play').textContent='Play';
  time=Math.min(flight.samples.at(-1).t,t);updateCursor();
 },()=>time,downloadFlight);
 showTurnComparison();
 const stats=flightStats(flight.samples);$('#timeline').max=stats.duration;
 $('#stats').innerHTML=metric('Flight time',clock(stats.duration))+metric('Distance',`${(stats.distance/1000).toFixed(1)} km`)+metric('Height gained',`${ft(stats.gain)} ft`)+metric('Average climb',`${stats.averageClimb.toFixed(1)} m/s`)+metric('Time climbing',`${Math.round(stats.climbing/Math.max(1,stats.duration)*100)}%`);
 disposeObject(terrain);disposeObject(path);
 const {bounds,size,heights}=flight.terrain,geometry=new THREE.PlaneGeometry(bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ,size-1,size-1);geometry.rotateX(-Math.PI/2);const p=geometry.attributes.position;for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)+(bounds.minX+bounds.maxX)/2,heights[i],p.getZ(i)+(bounds.minZ+bounds.maxZ)/2);geometry.computeVertexNormals();terrain=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x718464,roughness:1}));scene.add(terrain);
 const points=flight.samples.flatMap(s=>[s.x,s.y,s.z]);
 const contextOnly=thermalTurns.length>0;
 const colors=contextOnly?null:flight.samples.flatMap(s=>new THREE.Color(s.vs>.3?0xffb44b:s.vs<-.3?0x65b9ee:0xb9d7d0).toArray());
 path=makeReplayLine(points,contextOnly?{linewidth:1.5,color:0xc4ced0,opacity:.4}:{linewidth:3},2,colors);
 drawTurnOverlays(flight.meta.lesson==='advanced-thermalling');
 setCoreAligned(coreAligned);
 if(thermalTurns.length)focusThermalTurns(thermalTurns);else fit();
 textureTerrain(terrain,token).catch(()=>{$('#status').textContent='Imagery unavailable; showing terrain relief.';});updateCursor();
}
function drawGraph(){if(!flight)return;const w=graph.clientWidth,h=graph.clientHeight,dpr=Math.min(devicePixelRatio,2);graph.width=w*dpr;graph.height=h*dpr;const ctx=graph.getContext('2d');ctx.scale(dpr,dpr);const samples=flight.samples,base=flight.meta.elevationM,low=Math.floor(Math.min(...samples.map(s=>s.ground+base))/100)*100,high=Math.max(low+100,...samples.map(s=>s.y+base))+100,duration=samples.at(-1).t,x=t=>44+t/Math.max(1,duration)*(w-60),y=alt=>h-25-(alt-low)/(high-low)*(h-40);
 ctx.fillStyle='#091b26';ctx.fillRect(0,0,w,h);ctx.font='10px system-ui';for(let i=0;i<4;i++){const alt=low+(high-low)*i/3,yy=y(alt);ctx.strokeStyle='#ffffff18';ctx.beginPath();ctx.moveTo(44,yy);ctx.lineTo(w-16,yy);ctx.stroke();ctx.fillStyle='#9cb6c1';ctx.fillText(ft(alt),3,yy+3);}
 thermalTurns.forEach((turn,i)=>{ctx.fillStyle=`${turnColours[i]}35`;ctx.fillRect(x(turn.start),10,x(turn.end)-x(turn.start),h-35);});
 ctx.beginPath();ctx.moveTo(x(0),h-25);for(const s of samples)ctx.lineTo(x(s.t),y(s.ground+base));ctx.lineTo(x(duration),h-25);ctx.closePath();ctx.fillStyle='#526d59';ctx.fill();ctx.beginPath();samples.forEach((s,i)=>ctx[i?'lineTo':'moveTo'](x(s.t),y(s.y+base)));ctx.strokeStyle='#f9b855';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.moveTo(x(time),10);ctx.lineTo(x(time),h-25);ctx.strokeStyle='#ffffff';ctx.lineWidth=1;ctx.stroke();ctx.fillStyle='#9cb6c1';ctx.fillText('00:00',44,h-7);ctx.fillText(clock(duration),w-50,h-7);
}
function updateCursor(){
 if(!flight)return;
 const s=replaySample(flight.samples,time);
 marker.position.set(s.x,s.y,s.z);marker.rotation.y=s.psi? -s.psi:0;marker.scale.setScalar(Math.max(1,camera.position.distanceTo(marker.position)/3500));
 coreMarker.visible=flight.meta.lesson==='advanced-thermalling'&&hasCore(s);
 if(coreMarker.visible)coreMarker.position.set(s.coreX,s.y,s.coreZ);
 if(coreAligned)coreView.draw(thermalTurns.some(turn=>time>=turn.start&&time<=turn.end)?s:null);
 $('#timeline').value=time;$('#clock').textContent=clock(time);
 $('#live').innerHTML=metric('Altitude MSL / AGL',`${ft(s.y+flight.meta.elevationM)} / ${ft(s.y-s.ground)} ft`)+metric('Airspeed',`${s.speed.toFixed(0)} kt`)+metric('Glider climb / air lift',`${s.vs.toFixed(1)} / ${s.lift.toFixed(1)} m/s`)+metric('Thermal / ridge air',`${s.thermal.toFixed(1)} / ${s.ridge.toFixed(1)} m/s`)+
  (flight.meta.trial?metric('Wave / rotor (m/s)',s.wave.toFixed(1)+' / '+s.rotorUp.toFixed(1))+metric('TE vario / bank',s.teVario.toFixed(1)+' m/s / '+Math.round(s.bank)+'°'):'')+
  (coreMarker.visible?metric('Distance to thermal core',`${Math.round(Math.hypot(s.x-s.coreX,s.z-s.coreZ))} m`):'');
 drawGraph();
}
$('#play').onclick=()=>{if(!flight)return;if(time>=viewEnd())time=viewStart();playing=!playing;$('#play').textContent=playing?'Pause':'Play';};$('#timeline').oninput=e=>{time=clampViewTime(+e.target.value);updateCursor();};$('#fit').onclick=fit;
function seek(e){if(!flight)return;const rect=graph.getBoundingClientRect();time=clampViewTime((e.clientX-rect.left-44)/(rect.width-60)*flight.samples.at(-1).t);updateCursor();}
graph.onpointerdown=e=>{graph.setPointerCapture(e.pointerId);seek(e);};graph.onpointermove=e=>{if(graph.hasPointerCapture(e.pointerId))seek(e);};graph.onpointerup=e=>graph.releasePointerCapture(e.pointerId);
$('#flights').onchange=e=>selectFlight(e.target.value);$('#export').onclick=()=>downloadFlight(flight);
function downloadFlight(flight){if(!flight)return;const url=URL.createObjectURL(new Blob([JSON.stringify(flight)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`ridgewings-${flight.meta.trial?.id??flight.meta.location}-${flight.created.slice(0,10)}-${flight.id.slice(0,8)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h);for(const line of [path,corePath,...turnPaths])line?.material.resolution.set(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();updateCursor();}).observe(host);
let last=performance.now(),nextCursor=0;function animate(now){requestAnimationFrame(animate);const dt=Math.min(.1,(now-last)/1000);last=now;if(playing&&flight){time=Math.min(viewEnd(),time+dt*+$('#rate').value);if(time>=viewEnd()){playing=false;$('#play').textContent='Play';}if(!playing||now>nextCursor){updateCursor();nextCursor=now+100;}}if(!coreAligned){controls.update();renderer.render(scene,camera);}}requestAnimationFrame(animate);
try{rows=await loadFlights();for(const row of rows){const option=document.createElement('option');option.value=row.id;option.textContent=`${row.meta.trial?.name??row.meta.name} · ${new Date(row.created).toLocaleString()}`;$('#flights').append(option);}if(rows.length){const id=new URLSearchParams(location.search).get('flight')||rows[0].id;$('#flights').value=id;selectFlight(id);}else{$('#status').textContent='No recorded flights yet. Fly, then use End & analyse in the game.';$('#play').disabled=true;}}catch(error){$('#status').textContent='Cannot read saved flights. Browser storage may be disabled.';console.error(error);}
