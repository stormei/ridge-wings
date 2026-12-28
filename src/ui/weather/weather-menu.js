import './weather-menu.css';

// Move existing controls rather than duplicating their state or event handlers.
export function createWeatherMenu({open,close,regional=false,met=false,legacySnapshots=false}) {
 const q=s=>document.querySelector(s);
 const panel=document.createElement('section');
 panel.id='conditions-panel';panel.className='hidden';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','conditions-title');
 panel.innerHTML=`<div class="weather-card"><h2 id="conditions-title">Weather conditions</h2>
 <p>Flight is paused. Choose custom conditions or import weather.</p>
 <p id="conditions-active" role="status"></p>
 <div class="conditions-tabs"><button id="conditions-custom" type="button">CUSTOM WEATHER</button><button id="conditions-import" type="button">IMPORT WEATHER</button></div>
 <div id="conditions-import-controls" hidden><h3>Import conditions</h3><p>Press Load to replace the active conditions.</p></div>
 <div id="conditions-custom-controls"><button id="conditions-unlock" type="button" hidden>SWITCH TO CUSTOM WEATHER</button><p id="conditions-lock-note" hidden>Imported conditions are protected. Switch to custom to edit them.</p><fieldset id="conditions-fields"><legend>Custom conditions</legend></fieldset></div>
 <p>${regional?'Route weather follows position and flight time. Nearby reports supplement MET Norway forecasts when available.':'Snapshots apply to this session only.'}</p>
 <div class="weather-actions"><button id="conditions-close" type="button">RESUME</button></div></div>`;
 document.body.append(panel);
 const imports=q('#conditions-import-controls');
 for(const id of ['weather-source','weather-date','weather-hour'])imports.append(q('#'+id).closest('.weather-row'));
 for(const id of ['weather-load','weather-source-status'])imports.append(q('#'+id));
 const attribution=q('#weather-credits');
 imports.append(attribution);
 if(!met&&legacySnapshots)attribution.innerHTML='<a href="https://open-meteo.com/">Open-Meteo</a> · Non-commercial evaluation only.';
 if(!met&&!legacySnapshots){
  q('#conditions-import').disabled=true;
  q('#conditions-active').after('Regional forecasts currently cover the Bjorli area. Custom conditions are available here.');
 }
 if(met)q('#weather-source option[value="historical"]').textContent='Historical snapshot · cached dates';
 q('#weather-source option[value="manual"]').remove();
 if(regional){
  const source=q('#weather-source');
  source.add(new Option('Bjorli route · start now','route'));
  source.add(new Option('Bjorli route · today at hour','today'));
  const hint=document.createElement('p');
  hint.textContent='Norwegian local time. Station reports via MET Norway Frost when configured. Lift and cloud development are simulated.';
  imports.append(hint);
  function sync(){
   const mode=source.value;
   q('#weather-date').closest('.weather-row').style.display=mode==='historical'?'':'none';
   q('#weather-hour').closest('.weather-row').style.display=['today','historical'].includes(mode)?'':'none';
   q('#weather-load').textContent=['route','today'].includes(mode)?'Load route weather':'Load snapshot';
   hint.hidden=!['route','today'].includes(mode);
  }
  source.addEventListener('change',sync);sync();
 }
 const fields=q('#conditions-fields');
 for(const id of ['weather-preset','condition-date','time-of-day','cloud-cover','cloud-base','cloud-depth','high-cloud-cover','high-cloud-base','visibility-setting','rain-setting','wind-direction-setting','wind-speed-setting','turbulence-setting','ridge-setting','atmosphere-model']) {
  const input=q('#'+id);if(input)fields.append(input.closest('.weather-row'));
 }
 const mastWind=document.createElement('p');
 mastWind.id='mast-weather-wind';
 q('#wind-speed-setting').closest('.weather-row').after(mastWind);
 if(q('#atmosphere-status'))fields.append(q('#atmosphere-status'));
 // Keep legacy nodes for imported-weather adapters, but remove manual cloud
 // authoring and arbitrary ridge gain from the normal weather interface.
 for(const id of ['weather-preset','cloud-cover','cloud-base','cloud-depth','high-cloud-cover','high-cloud-base','ridge-setting','rain-setting','cloud-realism']){
  const row=q('#'+id)?.closest('.weather-row');if(row){row.hidden=true;row.style.display='none';}
 }
 const button=document.createElement('button');button.id='conditions-toggle';button.type='button';button.textContent='WEATHER · O · CUSTOM';button.onclick=()=>open();q('.flight-controls-row').append(button);
 const shortcut=event=>{if(event.key.toLowerCase()!=='o'||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target.closest?.('input,select,textarea,[contenteditable="true"]'))return;event.preventDefault();event.stopImmediatePropagation();if(panel.classList.contains('hidden'))open();else close();};
 addEventListener('keydown',shortcut,true);
 const dispose=()=>removeEventListener('keydown',shortcut,true);
 addEventListener('pagehide',dispose,{once:true});if(import.meta.hot)import.meta.hot.dispose(dispose);
 q('#weather-toggle').textContent='SETTINGS · P';q('#weather-panel h2').textContent='In-flight settings';
 q('#weather-panel h2 + p').textContent='Flight paused. Resume when you’re ready.';
 for(const section of q('#weather-panel').querySelectorAll('.weather-section'))if(['WEATHER TYPE','AIR MASS','SOARING ATMOSPHERE · A/B'].includes(section.textContent.trim()))section.remove();
 q('#conditions-close').onclick=close;
 function tab(imported){imports.hidden=!imported;q('#conditions-custom-controls').hidden=imported;q('#conditions-custom').setAttribute('aria-pressed',String(!imported));q('#conditions-import').setAttribute('aria-pressed',String(imported));}
 q('#conditions-custom').onclick=()=>tab(false);q('#conditions-import').onclick=()=>tab(true);
 function active(snapshot){
  const label=snapshot?.routeLabel??(snapshot?`IMPORTED · ${snapshot.mode==='live'?'LATEST SNAPSHOT':'HISTORICAL'} · ${new Date(snapshot.timestamp).toLocaleString('en-GB',{timeZone:snapshot.timezone||'UTC'})} · ${snapshot.timezone}`:'CUSTOM WEATHER · No API snapshot active');
  q('#conditions-active').textContent=label;button.textContent=snapshot?.routeLabel?'WEATHER · O · '+snapshot.shortLabel:snapshot?'WEATHER · O · IMPORTED':'WEATHER · O · CUSTOM';button.title=label;
  fields.disabled=!!snapshot;q('#conditions-unlock').hidden=!snapshot;q('#conditions-lock-note').hidden=!snapshot;
 }
 tab(false);active(null);
 return {panel,active,onCustom(fn){q('#conditions-unlock').onclick=fn;}};
}
