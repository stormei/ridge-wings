import {secondarySites} from '../../scenery/bjorli/secondary-landmarks.js';
import {presets,reviewPose} from './presets.js';
import {lookCamera,panCamera,translate,zoomCamera} from './explorer-camera.js';

function landmarkPose({name,x,z,kind}){
 if(kind==='tunnel')return {label:'P2 · '+name,x:x-3,z:z+28,agl:13,heading:6,pitch:-21};
 const distance=({terrain:1050,ice:860,shore:170,cascade:240,station:132,
  village:162,marsh:210,island:220,school:128,farm:104,pier:215,walk:100,museum:135})[kind]??65;
 const steep=['terrain','ice','cascade'].includes(kind);
 return {label:'P2 · '+name,x:x-distance*.6,z:z+distance*.8,
  agl:distance*(steep?1.32:.76),heading:37,pitch:steep?-52:-36};
}

const locations={
 home:{label:'Bjorli airfield',x:0,z:0,agl:850,heading:300,pitch:-24},
 kylling:{label:'Kyllingbrua · Rauma',x:-9591,z:-11361,agl:75,heading:342,pitch:-16},
 rail:{label:'Kyllingbrua · rail approach',x:-9717,z:-11441,agl:30,heading:69,pitch:-17},
 station:{label:'Bjorli station',x:-2289,z:-2600,agl:9,heading:36,pitch:-9},
 bjorliheimen:{label:'Bjorliheimen',x:-1590,z:-1850,agl:43,heading:55,pitch:-23},
 forecourt:{label:'YX Bjorli',x:-2090,z:-2580,agl:19,heading:37,pitch:-17},
 ski:{label:'Bjorli ski lifts',x:-1690,z:-3320,agl:67,heading:20,pitch:-7},
 einbu:{label:'Einbubrue',x:1398,z:-135,agl:38,heading:109,pitch:-21},
 lesjaChurch:{label:'Lesjaskog kyrkje',x:5180,z:300,agl:47,heading:48,pitch:-19},
 lake:{label:'Lesjaskogsvatnet',x:8150,z:1420,agl:130,heading:65,pitch:-23},
 slettafossen:{label:'Slettafossen',x:-8610,z:-10015,agl:74,heading:245,pitch:-42},
 overdal:{label:'Øverdalen kirke',x:-9060,z:-11132,agl:58,heading:302,pitch:-23},
 vermafossen:{label:'Vermafossen',x:-10150,z:-12570,agl:250,heading:230,pitch:-8},
 mardalsfossen:{label:'Mardalsfossen',x:-5950,z:-27330,agl:755,heading:207,pitch:-22},
 trollstigen:{label:'Trollstigen and Stigfossen',x:-29420,z:-25350,agl:450,heading:205,pitch:-17},
 nesaksla:{label:'Nesaksla',x:-27530,z:-36332,agl:126,heading:110,pitch:-17},
 horn:{label:'Romsdalshornet',x:-24900,z:-29600,agl:1740,heading:135,pitch:-14},
 ranakollen:{label:'Rånåkollen',x:-3430,z:-1100,agl:570,heading:280,pitch:-15},
 eikesdalHeath:{label:'Eikesdal · heath',x:3120.27,z:-22631.51,agl:6,heading:320,pitch:-24},
 eikesdalValley:{label:'Eikesdal · valley',x:3045.21,z:-22575.70,agl:187,heading:303,pitch:-10},
 fjordNorth:{label:'Vinjefjorden · E39',x:16140,z:-101080,agl:165,heading:350,pitch:-22},
 valleyRiver:{label:'Gudbrandsdalslågen',x:67330,z:53500,agl:118,heading:165,pitch:-25},
 forestLake:{label:'Forest lake · north',x:32004,z:-89042,agl:112,heading:0,pitch:-32},
 highLake:{label:'Alpine tarn · east',x:37590,z:-58333,agl:165,heading:18,pitch:-32},
 rana:{label:'Rånåvegen bridge',x:-1509,z:-1193,agl:32,heading:247,pitch:-36},
 raumaRoad:{label:'E136 · Rauma bru',x:-29201,z:-35901,agl:36,heading:202,pitch:-22},
 valsoy:{label:'E39 · Valsøybrua',x:15961,z:-101401,agl:55,heading:115,pitch:-19},
 farmstead:{label:'Lesja farm',x:31755,z:13252,agl:33,heading:312,pitch:-26},
 cabins:{label:'Lesjaverk cabins',x:15164,z:5057,agl:33,heading:340,pitch:-45},
 houses:{label:'Dombås houses',x:45262,z:18083,agl:36,heading:35,pitch:-29},
 lesjaverk:{label:'Lesjaverk',x:15150,z:5070,agl:210,heading:54,pitch:-25},
 lesja:{label:'Lesja',x:31750,z:13250,agl:260,heading:55,pitch:-27},
 dombas:{label:'Dombås',x:45400,z:18100,agl:300,heading:49,pitch:-29},
 verma:{label:'Verma',x:-9390,z:-11750,agl:240,heading:317,pitch:-25},
 ...Object.fromEntries(Object.entries(secondarySites).map(([id,s])=>[id,landmarkPose(s)])),
 ...Object.fromEntries(['trollveggen','romsdalen','andalsnes','romsdal','eikesdal','rapids','moldefjord','north50','east50','south50','west50'].map(id=>[id,presets[id]]))
};

export function mountExplorer(canvas,terrain,alpine){
 const panel=document.createElement('aside');
 panel.id='scenery-review';
 panel.className='explorer';
 panel.setAttribute('aria-label','Terrain Explorer');
 panel.innerHTML=`
  <header><strong>Terrain Explorer</strong><a href="/">Exit</a></header>
  <select aria-label="Go to viewpoint">${Object.entries(locations).map(([id,p])=>`<option value="${id}">${p.label}</option>`).join('')}</select>
  <output></output>
  <div class="tools"><button data-home>Reset view</button><button data-move aria-pressed="false">Move forward</button></div>
  <p>Drag to move · Right-drag to look<br>Scroll for height · H to hide<br>L for Thermal Vision</p>
  <small><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></small>`;
 document.body.classList.remove('explorer-loading');
 document.body.classList.add('scenery-review-active','exploring');
 document.body.append(panel);
 const select=panel.querySelector('select'),readout=panel.querySelector('output'),move=panel.querySelector('[data-move]');
 const cloudMode=document.getElementById('cloud-comparison');
 if(cloudMode){
  const label=document.createElement('label');
  label.textContent='Cloud mode';
  const modes=cloudMode.cloneNode(true);
  modes.removeAttribute('id');
  modes.value=cloudMode.value;
  modes.onchange=()=>{
   cloudMode.value=modes.value;
   cloudMode.dispatchEvent(new Event('change',{bubbles:true}));
  };
  label.append(modes);
  readout.before(label);
 }
 const viewpoint=new URLSearchParams(globalThis.location?.search).get('viewpoint');
 if(Object.hasOwn(locations,viewpoint))select.value=viewpoint;
 const state={...locations[select.value],view:'landscape'};
 const abort=new AbortController();
 const options={signal:abort.signal,capture:true};
 let drag,raf,previous,auto=false,ground=null,lastReadout=0;
 function advance(value){
  auto=value;
  move.textContent=value?'Stop':'Move forward';
  move.setAttribute('aria-pressed',String(value));
 }
 function jump(){
  advance(false);
  Object.assign(state,locations[select.value]);
  ground=null;
 }
 select.onchange=jump;
 panel.querySelector('[data-home]').onclick=jump;
 move.onclick=()=>advance(!auto);
 function draw(now){
  const dt=Math.min(.08,(now-(previous??now))/1000);
  previous=now;
  if(auto)translate(state,0,Math.min(450,state.agl*.45)*dt);
  const {x,z}=state;
  // A viewpoint jump may precede the first terrain response. Start above
  // the mountains and settle onto the local surface as the rings arrive.
  const base=terrain.elevationMsl(x,z)??2600;
  const target=alpine?.sample(x,z,base)??base;
  ground=ground===null?target:Math.max(target-state.agl*.5,ground+(target-ground)*(1-Math.exp(-dt*10)));
  const pose=reviewPose(state,{frame:terrain.frame,elevationMsl:()=>ground});
  canvas.flightViewTrack.load([pose]);
  if(now-lastReadout>100){
   lastReadout=now;
   const {lat,lon}=terrain.frame.toGeographic(x,z);
   readout.textContent=lat.toFixed(4)+'° N   '+lon.toFixed(4)+'° E\n'+Math.round(state.agl)+' m AGL   '+Math.round(state.heading)%360+'°   '+(Math.hypot(x,z)/1000).toFixed(1)+' km from Bjorli';
  }
  raf=requestAnimationFrame(draw);
 }
 function release(){drag=null;canvas.style.cursor='grab';}
 function stop(){advance(false);release();}
 release();
 canvas.addEventListener('pointerdown',e=>{
  if(drag||![0,2].includes(e.button))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!e.button)advance(false);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,look:e.button===2||e.shiftKey};
  canvas.setPointerCapture(e.pointerId);
  canvas.style.cursor=drag.look?'crosshair':'grabbing';
 },options);
 canvas.addEventListener('pointermove',e=>{
  e.stopImmediatePropagation();
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  drag.x=e.clientX;drag.y=e.clientY;
  if(drag.look)lookCamera(state,dx,dy);
  else panCamera(state,dx,dy,canvas.clientHeight);
 },options);
 for(const event of ['pointerup','dblclick'])canvas.addEventListener(event,e=>e.stopImmediatePropagation(),options);
 canvas.addEventListener('lostpointercapture',release,options);
 canvas.addEventListener('contextmenu',e=>e.preventDefault(),options);
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();e.stopImmediatePropagation();
  zoomCamera(state,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1),select.value==='eikesdalHeath'?3:30);
 },{...options,passive:false});
 window.addEventListener('blur',stop,options);
 window.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()==='l')return;
  e.stopImmediatePropagation();
  if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key.toLowerCase()==='h')panel.hidden=!panel.hidden;
  if(e.key==='Escape'){stop();panel.hidden=false;}
 },options);
 window.addEventListener('keyup',e=>e.stopImmediatePropagation(),options);
 window.addEventListener('pagehide',e=>{
  stop();
  if(e.persisted)return;
  abort.abort();cancelAnimationFrame(raf);panel.remove();
  document.body.classList.remove('scenery-review-active','exploring');
 },{once:true});
 raf=requestAnimationFrame(draw);
}
