import {showTrials} from '../pilot-trials.js';
import {fryaDay} from '../../atmosphere/frya-day.js';
import {VEGETATION_AIRPORTS} from '../../scenery/vegetation/vegetation-studio-data.js';
import {createAirfieldDropoff} from '../../scenery/airfield-dropoff.js';
import {developerInterface,displayLabels} from '../simulator-presentation.js';
import './flight-planner.css';
import './flight-planner-professional.css';
import {loadWaterDefault,populateWaterPresets,syncSharedWaterPresets} from '../../scenery/water/WaterTuning.ts';
import {addFlightlineEmblem} from '../landing/flightline-brand.js';
import {renderFlightHelp} from '../flight-help.js';
import {createControlsMenu} from '../controller-menu.js';
import {createConditionEditor} from '../weather/soaring-condition-editor.js';
import {normalizeConditions} from '../../atmosphere/soaring-condition-data.js';
import {atmosphericCloudLayer} from '../../atmosphere/atmosphere-profile.js';
const developer=developerInterface(location.search);
const sections=[
 ['aircraft','Aircraft'],
 ['location','Airfield'],
 ['weather','Weather'],
 ['terrain','Scenery'],
 ['realism','Assistance'],
 ['controls','Controls'],
 ['mode','Flight type'],
 ['pilots','Pilot trials'],
 ['help','Help'],
 ['about','About']
];
const modes={free:['Free flight','No route or time limit.','Unrestricted'],home:['Return to airfield','Start short of gliding range. Find lift, then return through the airfield gate.','Gliders / about 3–5 min'],task:['Cross-country','Complete the marked course. Time and penalties are recorded.','Timed task'],companions:['Group soaring','Five AI-controlled gliders search for and circle in lift.','AI traffic']};
export function createFlightPlanner(params){
 const root=document.querySelector('#location-menu');root.classList.remove('hidden');root.classList.add('flight-planner');
 const aircraftCards=[...root.querySelectorAll('[data-aircraft]')],locationCards=[...root.querySelectorAll('[data-destination]')];
 let saved={};try{saved=JSON.parse(localStorage.getItem('flightline-plan-v1')||'{}');}catch{}
 const valid=(cards,key,v,fallback)=>cards.some(c=>c.dataset[key]===v)?v:fallback;
 const state={aircraft:valid(aircraftCards,'aircraft',params.get('aircraft')||saved.aircraft,'as33me'),location:valid(locationCards,'destination',params.get('location')||saved.location,'bjorli'),mode:Object.hasOwn(modes,saved.mode)?saved.mode:'free',realism:['0','1','2'].includes(saved.realism)?saved.realism:'1',weather:{...saved.weather}};
 let page=['controls','pilots'].includes(params.get('section'))?params.get('section'):'aircraft',preview,previewPromise,weatherPreview,weatherPreviewPromise,conditionEditor;
 const locationWeather={...saved.locationWeather};let weatherLocation=state.location;
 Object.assign(state.weather,normalizeConditions(locationWeather[state.location]||state.weather));
 root.innerHTML=`<header class="planner-header"><a class="planner-brand" href="/">RidgeWings</a><span class="planner-header-title">Flight setup</span><a class="planner-log" href="/flight-analysis.html">Flight analysis</a></header><nav class="planner-nav" aria-label="Flight setup sections"></nav><div class="planner-layout"><main class="planner-main"><h1></h1><div class="planner-panels"></div></main><aside class="planner-summary" aria-label="Flight summary"><img alt="Selected departure scenery"><div class="summary-body"><h2></h2><p class="summary-aircraft"></p><dl></dl><p class="planner-note"></p><button class="planner-fly">Load flight</button><p class="planner-feedback" role="status"></p></div></aside></div>`;
 addFlightlineEmblem(root.querySelector('.planner-brand'));
 const nav=root.querySelector('nav'),panels=root.querySelector('.planner-panels');
 for(const [id,label] of sections){
  const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.section=id;
  button.setAttribute('aria-controls',`plan-${id}`);
  button.onclick=()=>{page=id;render();root.scrollTop=0;};nav.append(button);
  const section=document.createElement('section');section.id=`plan-${id}`;section.setAttribute('aria-label',label);panels.append(section);
 }
 const panel=id=>root.querySelector(`#plan-${id}`);
 createControlsMenu(panel('controls'));
 showTrials(panel('pilots'));
 renderFlightHelp(panel('help'));
 panel('about').innerHTML='<p class="planner-info">RidgeWings is a soaring simulator and development portfolio by Eivind Stormyr.</p><p><a href="/">Showcase films and credits</a></p><p><a href="/behind-the-scenes.html">Behind the scenes</a></p>'; 
 const weatherPreviewHost=document.createElement('div');weatherPreviewHost.className='weather-menu-preview';weatherPreviewHost.hidden=true;weatherPreviewHost.textContent='Loading weather preview…';panel('weather').before(weatherPreviewHost);
 function updateWeatherPreview(){
  weatherPreviewHost.hidden=page!=='weather';weatherPreview?.setActive(page==='weather');
  if(weatherPreview){weatherPreview.update(state.weather,state.location);return;}
  if(page==='weather'&&!weatherPreviewPromise)weatherPreviewPromise=import('../weather/weather-menu-preview.js').then(async({createWeatherMenuPreview})=>{weatherPreview=await createWeatherMenuPreview(weatherPreviewHost);weatherPreview.update(state.weather,state.location);weatherPreview.setActive(page==='weather');}).catch(error=>{console.error('Weather preview initialization',error);weatherPreviewHost.textContent=`Weather preview unavailable: ${error.message}. Settings still apply to your flight.`;});
 }
 const previewHost=document.createElement('div');previewHost.className='aircraft-menu-preview';previewHost.textContent='Loading aircraft preview…';panel('aircraft').before(previewHost);
 const airfieldPreview=document.createElement('figure');airfieldPreview.className='airfield-menu-preview';airfieldPreview.hidden=true;
 const airfieldImage=document.createElement('img'),airfieldCaption=document.createElement('figcaption');airfieldImage.decoding='async';airfieldPreview.append(airfieldImage,airfieldCaption);
 function updatePreview(){
  previewHost.hidden=page!=='aircraft';
  if(page!=='aircraft')return;
  if(preview){preview.select(state.aircraft);return;}
  if(!previewPromise)previewPromise=import('./aircraft-menu-preview.js').then(({createAircraftMenuPreview})=>{preview=createAircraftMenuPreview(previewHost);preview.select(state.aircraft);}).catch(()=>{previewHost.textContent='3D preview unavailable. Aircraft selection is still available.';});
 }
 panel('aircraft').className='planner-card-grid';
 for(const c of aircraftCards){panel('aircraft').append(c);const meta=c.querySelector('.destination-copy small');if(meta)meta.textContent=meta.textContent.replaceAll(' · ',' / ');c.onclick=()=>{state.aircraft=c.dataset.aircraft;render();};}
 const countryNames={NORWAY:'Norway',GERMANY:'Germany',SWITZERLAND:'Switzerland',FRANCE:'France','NEW ZEALAND':'New Zealand'};
 const fields=locationCards.map(c=>{const countryText=c.querySelector('.destination-country').textContent;return {id:c.dataset.destination,name:c.querySelector('strong').textContent,country:Object.entries(countryNames).find(([key])=>countryText.includes(key))?.[1]||'Unknown',region:c.querySelector('.destination-copy small').textContent,description:c.querySelector('.destination-copy i').textContent,credit:countryText.includes('SWISSTOPO')?'© swisstopo':countryText.includes('IGN')?'© IGN · Licence Ouverte 2.0':''};}).sort((a,b)=>a.country.localeCompare(b.country)||a.name.localeCompare(b.name));
 panel('location').innerHTML='<div class="airfield-selector"><label for="plan-airfield">Airfield</label><div class="airfield-browse"><button type="button" aria-label="Previous airfield">‹</button><select id="plan-airfield"></select><button type="button" aria-label="Next airfield">›</button></div></div><dl class="airfield-details"><dt>Country</dt><dd class="airfield-country"></dd><dt>Area / reference</dt><dd class="airfield-region"></dd></dl><p class="airfield-description"></p>';
 const airfieldSelect=panel('location').querySelector('select');
 for(const country of [...new Set(fields.map(f=>f.country))]){const group=document.createElement('optgroup');group.label=country;for(const field of fields.filter(f=>f.country===country)){const option=document.createElement('option');option.value=field.id;option.textContent=`${field.name} — ${field.country}`;group.append(option);}airfieldSelect.append(group);}
 airfieldSelect.onchange=()=>{state.location=airfieldSelect.value;render();};
 panel('location').querySelectorAll('button').forEach((button,index)=>{button.onclick=()=>{const current=fields.findIndex(f=>f.id===state.location);state.location=fields[(current+(index===0?-1:1)+fields.length)%fields.length].id;render();};});
 const townFlight=document.createElement('a');
 townFlight.textContent='Start over Åndalsnes harbour';
 panel('location').append(townFlight);
 const dropoffEditor=createAirfieldDropoff(panel('location'),patch=>{Object.assign(state.weather,patch);render();});
 panel('location').querySelector('.airfield-selector').after(panel('location').querySelector('.dropoff-editor'));
 panel('location').append(airfieldPreview);
 const controls=(section,ids)=>{for(const id of ids){const original=document.querySelector(`#${id}`),row=document.createElement('div');row.className='planner-control';const label=document.createElement('label');label.htmlFor=`plan-control-${id}`;const text=document.querySelector(`label[for="${id}"]`)?.textContent||id;label.textContent=displayLabels[id]?.label||text.charAt(0)+text.slice(1).toLowerCase();const input=original.cloneNode(true);input.id=label.htmlFor;if(input.tagName==='SELECT')for(const o of input.options)if(o.textContent===o.textContent.toUpperCase())o.textContent=o.textContent.charAt(0)+o.textContent.slice(1).toLowerCase();for(const option of input.options??[])if(displayLabels[id]?.options[option.value])option.textContent=displayLabels[id].options[option.value];if(id==='water-sky-detail'&&!developer)row.hidden=true;input.value=state.weather[id]??original.value;state.weather[id]=input.value;const output=document.createElement('output');
  const format=()=>{const v=input.value;if(input.tagName==='BUTTON'){input.textContent=v==='0'?'Off':'On';input.setAttribute('aria-pressed',String(v!=='0'));output.textContent='';return;}output.textContent=input.tagName==='SELECT'||input.type==='date'?'':id==='time-of-day'?`${String(Math.floor(+v)).padStart(2,'0')}:${String(Math.round((+v%1)*60)).padStart(2,'0')}`:`${v}${/speed/.test(id)?' kt':/direction/.test(id)?'°':/visibility/.test(id)?' km':/base|depth/.test(id)?' m':'%'}`;};format();input.addEventListener('condition-sync',format);
  if(input.tagName==='BUTTON')input.addEventListener('click',()=>{input.value=input.value==='0'?'1':'0';input.dispatchEvent(new Event('input'));});
  input.addEventListener(input.tagName==='SELECT'?'change':'input',()=>{state.weather[id]=input.value;format();render();});row.append(label,input,output);panel(section).append(row);}};
 controls('weather',['condition-date','time-of-day','atmosphere-model','wind-direction-setting','wind-speed-setting','turbulence-setting','terrain-flow-setting','visibility-setting']);
 document.querySelector('label[for="plan-control-atmosphere-model"]').textContent='Soaring air mass';
 for(const option of document.querySelector('#plan-control-atmosphere-model').options)option.textContent={fair:'Fair-weather convection',strong:'Strong cumulus day',blue:'Dry air / blue thermals',stable:'Stable air / weak convection'}[option.value]||option.textContent;
 const airMass=document.querySelector('#plan-control-atmosphere-model');
 const fryaOption=new Option('Frya · 24 May 2026','frya');
 airMass.add(fryaOption);
 airMass.addEventListener('change',()=>{
  if(airMass.value==='frya'){
   Object.assign(state.weather,fryaDay);
   syncConditionControls();render();
  }
 });
 const syncConditionControls=()=>{for(const [id,value] of Object.entries(state.weather)){const input=document.getElementById(`plan-control-${id}`);if(input){input.value=value;input.dispatchEvent(new Event('condition-sync'));}}};
 conditionEditor=createConditionEditor(panel('weather'),{getState:()=>state,apply:weather=>{Object.assign(state.weather,weather);syncConditionControls();render();}});
 for(const id of ['atmosphere-model','condition-date','time-of-day'])panel('weather').querySelector('.condition-editor details').before(document.getElementById(`plan-control-${id}`).closest('.planner-control'));
 const ridgePreview=panel('weather').querySelector('.condition-map');
 for(const id of ['wind-direction-setting','wind-speed-setting'])ridgePreview.before(document.getElementById(`plan-control-${id}`).closest('.planner-control'));
 addEventListener('pagehide',()=>{conditionEditor.dispose();dropoffEditor.dispose();},{once:true});
 controls('terrain',['cloud-renderer','cloud-quality','trees-setting','place-names-setting','lens-flare-setting','molde-traffic-setting']);
 const waterHeading=document.createElement('h2');waterHeading.textContent='Water surface';panel('terrain').append(waterHeading);
 const savedWater=loadWaterDefault(),savedOption=document.querySelector('#water-realism option[value="saved"]');
 populateWaterPresets(document.querySelector('#water-realism'));
 if(savedWater&&state.weather['water-realism']!=='fjord-tuned'&&!String(state.weather['water-realism']||'').startsWith('preset:'))state.weather['water-realism']='saved';
 controls('terrain',['water-realism','water-sky-detail']);
 const waterSelect=document.querySelector('#plan-control-water-realism');
 const waterCopy=()=>{for(const option of waterSelect.options)if(displayLabels['water-realism'].options[option.value])option.textContent=displayLabels['water-realism'].options[option.value];};waterCopy();
 waterSelect.addEventListener('pointerdown',()=>{populateWaterPresets(waterSelect);waterCopy();});
 const refreshWaterList=()=>{populateWaterPresets(waterSelect);waterCopy();syncSharedWaterPresets().then(()=>{populateWaterPresets(waterSelect);waterCopy();}).catch(()=>{});};
 addEventListener('focus',refreshWaterList);
 addEventListener('storage',event=>{if(event.key?.startsWith('ridgewings-water-'))refreshWaterList();});
 const waterEditorLink=document.createElement('a');waterEditorLink.href='/?location=molde&aircraft=as33me&watereditor=1';waterEditorLink.textContent='Open Molde water studio';waterEditorLink.className='planner-info';if(developer)panel('terrain').append(waterEditorLink);
 const vegetationEditorLink=document.createElement('a');vegetationEditorLink.textContent='Open vegetation studio';vegetationEditorLink.className='planner-info';vegetationEditorLink.href='/?location=molde&aircraft=as33me&vegetationeditor=1';vegetationEditorLink.onclick=()=>{const id=VEGETATION_AIRPORTS[state.location]?state.location:'molde';vegetationEditorLink.href='/?location='+id+'&aircraft=as33me&vegetationeditor=1';};if(developer)panel('terrain').append(vegetationEditorLink);
 const aroOption=document.createElement('label');
 aroOption.className='planner-info';
 const aroBuildings=document.createElement('input');
 aroBuildings.type='checkbox';
 aroBuildings.checked=params.get('aroBuildings')==='1';
 aroOption.append(aroBuildings,' Preview three reconstructed Årø buildings');
 panel('terrain').append(aroOption);
 const waterNote=document.createElement('p');waterNote.className='planner-info';waterNote.textContent='Choose the water appearance for your flight. Detailed waves may require more graphics performance.';panel('terrain').append(waterNote);
 // Only an explicit choice in this plan should enable the guide.
 state.weather['lift-guide-setting']='off';
 controls('realism',['lift-guide-setting']);
 const sourceNote=document.createElement('p');sourceNote.className='planner-info';panel('terrain').prepend(sourceNote);
 const route=document.createElement('div');route.className='planner-control';
 route.innerHTML='<label for="plan-route">Weather source</label><select id="plan-route"><option value="">Custom</option><option value="route">Live · Norway now</option><option value="today">Today · Norwegian hour</option></select><input aria-label="Norwegian start hour" type="number" min="0" max="23" value="12">';
 const source=route.querySelector('select'),hour=route.querySelector('input');
 source.onchange=hour.onchange=()=>{if(!hour.checkValidity()||!hour.value)hour.value=12;render();};
 const weatherNote=document.createElement('p');weatherNote.className='planner-info';weatherNote.textContent='Custom conditions, not live weather. Home challenge uses repeatable wind and lift; visual sky settings still apply.';panel('weather').prepend(route,weatherNote);
 const customNote=weatherNote.textContent;
 for(const [value,title,desc] of [['1','Beginner','Lift direction cues and a flight trail help you learn to soar.'],['0','Realistic','Find lift using the instruments. Visual soaring aids are disabled.'],['2','Assisted','Use the simulator’s assisted-flight setting.']]){const b=document.createElement('button');b.className='planner-option';b.innerHTML=`<strong>${title}</strong><p>${desc}</p>`;b.dataset.realism=value;b.onclick=()=>{state.realism=value;render();};panel('realism').append(b);}
 const realNote=document.createElement('p');realNote.className='planner-info';realNote.textContent='All settings use the existing flight model. Home challenge supplies navigation markers and disables free-flight lift aids.';panel('realism').append(realNote);
 for(const [id,[title,desc,time]] of Object.entries(modes)){const b=document.createElement('button');b.className='planner-option';b.dataset.mode=id;b.innerHTML=`<small>${time}</small><strong>${title}</strong><p>${desc}</p>`;b.onclick=()=>{state.mode=id;render();};panel('mode').append(b);}
 const label=(cards,key,id)=>cards.find(c=>c.dataset[key]===id)?.querySelector('strong').textContent||id;
 function render(){
  const available=state.location==='bjorli'&&state.mode!=='home';
  route.style.display=available?'':'none';
  state.liveWeather=available?source.value:'';
  state.liveHour=Number(hour.value);
  hour.hidden=state.liveWeather!=='today';
  weatherNote.textContent=state.liveWeather?'Weather loads at launch and follows the flight clock and position. Nearby reports supplement forecasts close to real time. The preview and controls below show the custom fallback.':customNote;
  townFlight.hidden=state.location!=='molde';
  aroOption.hidden=state.location!=='molde';
  townFlight.href='/?location=molde&arrival=andalsnes&aircraft='+state.aircraft;
  document.getElementById('plan-control-molde-traffic-setting').closest('.planner-control').style.display=state.location==='molde'?'':'none';
  fryaOption.hidden=fryaOption.disabled=state.location!=='bjorli';
  if(weatherLocation!==state.location){locationWeather[weatherLocation]=normalizeConditions(state.weather);Object.assign(state.weather,normalizeConditions(locationWeather[state.location]||{}));weatherLocation=state.location;syncConditionControls();}
  Object.assign(state.weather,normalizeConditions(state.weather));
  root.querySelector('.planner-layout').classList.toggle('testing',page==='pilots');
  const [,title]=sections.find(section=>section[0]===page);root.querySelector('h1').textContent=title;
  for(const [id] of sections)panel(id).hidden=id!==page;
  updatePreview();
  updateWeatherPreview();
  conditionEditor?.update(page==='weather');
  if(page==='location')dropoffEditor.update(state);
  airfieldPreview.hidden=page!=='location';
  const aircraftLabel=label(aircraftCards,'aircraft',state.aircraft),locationLabel=label(locationCards,'destination',state.location),realLabel={'0':'Realistic','1':'Beginner','2':'Assisted'}[state.realism];
  const summary={weather:`${state.weather['wind-speed-setting']} kt · ${{frya:'Frya · 24 May',fair:'Fair-weather cumulus',strong:'Strong cumulus day',blue:'Blue thermals',stable:'Stable air'}[state.weather['atmosphere-model']]}`,terrain:state.weather['trees-setting']==='off'?'Trees off':'Trees on',mode:modes[state.mode][0]};
  if(state.liveWeather)summary.weather=state.liveWeather==='route'?'Live · Norway now':'Today · '+state.liveHour+':00 Norway';
  for(const button of nav.children)button.setAttribute('aria-current',button.dataset.section===page?'page':'false');
  for(const c of aircraftCards){c.classList.toggle('selected',c.dataset.aircraft===state.aircraft);c.setAttribute('aria-pressed',String(c.dataset.aircraft===state.aircraft));}
  for(const c of locationCards){c.classList.toggle('selected',c.dataset.destination===state.location);c.setAttribute('aria-pressed',String(c.dataset.destination===state.location));}
  for(const b of panel('realism').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.realism===state.realism));
  for(const b of panel('mode').querySelectorAll('button')){b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode));}
  const img=locationCards.find(c=>c.dataset.destination===state.location).querySelector('img');root.querySelector('.planner-summary>img').src=img.getAttribute('src');root.querySelector('.planner-summary h2').textContent=locationLabel;root.querySelector('.summary-aircraft').textContent=aircraftLabel;
  const previewSrc=img.getAttribute('src');if(airfieldImage.getAttribute('src')!==previewSrc)airfieldImage.src=previewSrc;
  const field=fields.find(f=>f.id===state.location);airfieldSelect.value=field.id;
  panel('location').querySelector('.airfield-country').textContent=field.country;panel('location').querySelector('.airfield-region').textContent=field.region;panel('location').querySelector('.airfield-description').textContent=field.description;
  airfieldImage.alt=img.alt||`${locationLabel} scenery`;airfieldCaption.textContent=`${locationLabel} / ${field.country}${field.credit?' / '+field.credit:''}`;
  const dl=root.querySelector('.planner-summary dl');dl.replaceChildren();for(const [title,value] of [['Country',field.country],['Mode',summary.mode],['Conditions',summary.weather],['Realism',realLabel],['Scenery',summary.terrain]]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=title;dd.textContent=value;dl.append(dt,dd);}
  root.querySelector('.planner-note').textContent=state.mode==='home'?'Airborne start, 4 km from the airfield. Fixed wind and lift for repeatable attempts.':'Airborne start.';
  sourceNote.textContent=state.location==='schanis'?'Schänis: SWISSIMAGE imagery and Swiss terrain service. Detail streams automatically.':state.location==='bjorli'?'Bjorli: Kartverket DTM terrain and aerial imagery. High-detail terrain is available in the local test area; distant detail streams automatically.':'Terrain and aerial imagery stream automatically. These controls adjust rendering, not source-data resolution.';
  locationWeather[state.location]=normalizeConditions(state.weather);state.locationWeather=locationWeather;state.soaringEditorVersion=1;
  const savedAircraft=state.aircraft==='as33-stall-10'?'as33':state.aircraft;
  try{localStorage.setItem('flightline-plan-v1',JSON.stringify(state));}catch{}
 }
 root.querySelector('.planner-fly').onclick=()=>{try{sessionStorage.setItem('flightline-launch-plan',JSON.stringify(state));const url=new URL(location.href);url.search='';url.searchParams.set('location',state.location);url.searchParams.set('aircraft',state.aircraft);url.searchParams.set('plan','1');if(state.location==='molde'&&aroBuildings.checked)url.searchParams.set('aroBuildings','1');location.assign(url);}catch{root.querySelector('.planner-feedback').textContent='Browser storage is unavailable. Enable session storage to prepare this flight.';}};
 render();
}
