import {scenery17} from '../../scenery/water/scenery17.js';
import {presets,ranges,reviewState,viewURL,reviewPose} from './presets.js';
import './viewer.css';

const pad=n=>String(n).padStart(2,'0');
const format={
 wind:v=>v+' kt',
 agl:v=>v+' m',heading:v=>String(v).padStart(3,'0')+'°',
 pitch:v=>(v>0?'+':'')+v+'°',time:v=>pad(Math.floor(v))+':'+pad(v%1*60)
};

export function mountSceneryReview(canvas,terrain,alpine){
 if(!canvas.flightViewTrack||!terrain)return;
 const intro=document.querySelector('#intro');
 if(!intro.classList.contains('hidden')){
  const observer=new MutationObserver(()=>{
   if(!intro.classList.contains('hidden'))return;
   observer.disconnect();
   mountSceneryReview(canvas,terrain,alpine);
  });
  observer.observe(intro,{attributeFilter:['class']});
  return;
 }
 if(document.querySelector('#scenery-review'))return;
 const params=new URLSearchParams(location.search);
 if(params.get('sceneryreview')==='explorer'){
  import('./explorer.js').then(({mountExplorer})=>mountExplorer(canvas,terrain,alpine));
  return;
 }
 const state=reviewState(params);
 const panel=document.createElement('aside');
 panel.id='scenery-review';
 panel.setAttribute('aria-label','Bjorli scenery review');
 panel.innerHTML=`
 <header>
  <svg viewBox="0 0 38 32" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
   <path d="M1 27 13 7l5 8 6-11 13 23H1ZM11 27l7-12m2-3 3 2 2-3 4 2M8 16l4 1 3-3"/>
  </svg>
  <div><strong>Bjorli</strong><small>ENLB · SCENERY REVIEW</small></div>
  <button data-hide title="Hide controls (H)" aria-label="Hide controls">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 12Q12-2 22 12Q12 26 2 12ZM3 3l18 18"/><circle cx="12" cy="12" r="3"/></svg>
  </button>
 </header>
 <div class="review-presets">${Object.entries(presets).map(([id,p])=>`<button data-preset="${id}">${p.label}</button>`).join('')}</div>
 <div class="review-caption"><span data-height></span><span data-coords></span></div>
 <div class="review-stations"><button data-view="landscape">Landscape</button><button data-view="cockpit">Cockpit</button></div>
 <div class="review-ranges">${Object.entries(ranges).map(([key,r])=>`
  <label for="review-${key}">${r.label}</label>
  <input id="review-${key}" type="range" min="${r.min}" max="${r.max}" step="${r.step}">
  <output for="review-${key}"></output>`).join('')}
 </div>
 <div class="review-switches">
  <button data-layer="scenery21" title="Toggle regional elevation, mesh refinement and cliff colour">M21 · Alpine</button>
  <button data-layer="scenery20" title="Toggle Norwegian cliff surfaces and Trollveggen elevation detail">M20 · Mountains</button>
  <button data-layer="scenery19" title="Toggle atmospheric depth, mountain lighting and solar illumination">M19 · Atmosphere</button>
  <button data-layer="scenery18" title="Toggle the regional coastline, fjords and spectral lake waves">M18 · Fjords</button>
  <button data-layer="scenery17" title="Toggle shoreline detail, depth, reflections and wet banks">M17 · Shorelines</button>
  <button data-layer="scenery16" title="Toggle Rauma banks, carved bed, rapids and reflections">M16 · Rauma</button>
  <button data-layer="scenery15" title="Toggle lake reflections, shoreline optics and directional currents">M15 · Water</button>
  <button data-layer="scenery14" title="Reload with or without regional terrain, lakes, streams and land cover">M14 · Regional scenery</button>
  <button data-layer="scenery13" title="Reload with or without M13 photographic detail, water and terrain shadows">M13 · Landscape depth</button>
  <button data-trees>Trees</button>
  <button data-layer="scenery12" title="Reload with or without M12 landscape detail">M12 detail</button>
  <button data-layer="terrainRealism" title="Reload with or without terrain detail">Terrain detail</button>
  <button data-layer="forestRealism" title="Reload with or without forest detail">Forest detail</button>
 </div>
 <footer><button data-reset>Reset view</button><button data-copy>Copy link</button><span>Hide <kbd>H</kbd></span></footer>
 <div data-message role="status"></div>`;
 const find=selector=>panel.querySelector(selector);
 const pressed=(button,value)=>button.setAttribute('aria-pressed',String(value));
 const settings=(id,value)=>{
  const input=document.getElementById(id);
  input.value=String(value);
  input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input'));
 };
 let timer;
 function notify(message){
  clearTimeout(timer);
  find('[data-message]').textContent=message;
  timer=setTimeout(()=>{find('[data-message]').textContent='';},3200);
 }
 function draw(){
  // Remote reviews use surveyed water levels or the local z10 DEM sample
  // so finer online elevation arriving later cannot shift the camera.
  const datum={north50:636.8,east50:1382.2,south50:1820.7,west50:228.3,crest:624.2,upland:768,eikesdal:22,andalsnes:0,romsdal:0,moldefjord:0,offshore:0,trollveggen:22,romsdalen:152}[state.preset];
  const row=reviewPose(state,datum!=null?{frame:terrain.frame,elevationMsl:()=>datum}:terrain);
  if(!row){notify('Terrain unavailable at this view');return;}
  canvas.flightViewTrack.load([row]);
  canvas.dataset.sceneryReview=state.preset;
  canvas.dataset.sceneryStation=state.view;
  for(const key of Object.keys(ranges)){
   const input=find('#review-'+key);
   input.value=state[key];
   const label=format[key](state[key]);
   input.setAttribute('aria-valuetext',label);
   input.nextElementSibling.value=label;
  }
  const {lat,lon}=terrain.frame.toGeographic(state.x,state.z);
  find('[data-coords]').textContent=lat.toFixed(4)+'° N  '+lon.toFixed(4)+'° E';
  find('[data-height]').textContent=Math.round(terrain.frame.toMsl(row[8]))+' m MSL';
  for(const b of panel.querySelectorAll('[data-preset]'))pressed(b,b.dataset.preset===state.preset);
  for(const b of panel.querySelectorAll('[data-view]'))pressed(b,b.dataset.view===state.view);
  pressed(find('[data-trees]'),state.trees);
  find('[data-layer="forestRealism"]').disabled=!state.trees;
 }
 const url=()=>viewURL(location.href,state);
 const save=()=>history.replaceState(history.state,'',url());
 function selectPreset(id){
  Object.assign(state,presets[id],{preset:id});
  draw();save();
 }
 for(const b of panel.querySelectorAll('[data-preset]'))b.onclick=()=>selectPreset(b.dataset.preset);
 for(const b of panel.querySelectorAll('[data-view]'))b.onclick=()=>{
  state.view=b.dataset.view;draw();save();
 };
 for(const key of Object.keys(ranges)){
  const input=find('#review-'+key);
  input.oninput=()=>{
   state[key]=input.valueAsNumber;
   if(key==='wind')settings('wind-speed-setting',state.wind);
   if(key==='time')settings('time-of-day',state.time);
   draw();
  };
  input.onchange=save;
 }
 find('[data-reset]').onclick=()=>{
  state.wind=12;settings('wind-speed-setting',state.wind);
  state.time=14;settings('time-of-day',14);selectPreset(state.preset);
 };
 const trees=()=>settings('trees-setting',state.trees?'high':'off');
 find('[data-trees]').onclick=()=>{
  state.trees=!state.trees;trees();draw();save();
 };
 for(const b of panel.querySelectorAll('[data-layer]')){
  const key=b.dataset.layer,enabled=params.get(key)!=='0';
  pressed(b,enabled);
  if(key==='scenery18'&&!scenery17(params)){
   b.disabled=true;pressed(b,false);b.title='Enable M12–M17 and regional streaming first';
  }
  if(key==='scenery17'){
   const dependencies=new URLSearchParams(params);
   dependencies.delete(key);
   if(!scenery17(dependencies)){b.disabled=true;pressed(b,false);b.title='Enable M12–M16 and regional streaming first';}
  }
  if(key==='scenery13'&&params.get('scenery12')==='0'){
   b.disabled=true;pressed(b,false);b.title='Enable M12 detail first';
  }
  b.onclick=()=>{
   const next=url();
   next.searchParams.set(key,enabled?'0':'1');
   location.replace(next);
  };
 }
 find('[data-copy]').onclick=async()=>{
  try{await navigator.clipboard.writeText(url().href);notify('View link copied');}
  catch{save();notify('Copy the link from your address bar');}
 };
 const toggle=()=>{panel.hidden=!panel.hidden;};
 find('[data-hide]').onclick=toggle;
 const abort=new AbortController();
 const options={capture:true,signal:abort.signal};
 function keyEvent(e){
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  e.stopImmediatePropagation();
  if(e.type==='keydown'&&!e.repeat&&e.key.toLowerCase()==='h')toggle();
 }
 window.addEventListener('keydown',keyEvent,options);
 window.addEventListener('keyup',keyEvent,options);
 canvas.addEventListener('dblclick',toggle,options);
 window.addEventListener('pagehide',()=>{
  abort.abort();clearTimeout(timer);panel.remove();
  document.body.classList.remove('scenery-review-active');
 },{once:true});
 document.body.classList.add('scenery-review-active');
 panel.hidden=params.get('clean')==='1';
 document.body.append(panel);
 settings('wind-speed-setting',state.wind);
 settings('condition-date','2026-06-21');
 settings('time-of-day',state.time);
 settings('cloud-quality','low');
 settings('lift-guide-setting','off');
 trees();draw();
}
