import {loadConditionProfiles,saveConditionProfile,CONDITION_SITES} from '../../atmosphere/soaring-condition-data.js';
import {createConditionMap} from './soaring-condition-map.js';
import './soaring-condition-editor.css';

export function createConditionEditor(host,{getState,apply}){
 const root=document.createElement('section');root.className='condition-editor';
 root.innerHTML=`<h2>Soaring conditions</h2><p class="condition-location"></p>
 <div class="condition-profiles"><label>Saved conditions for this airfield<select aria-label="Saved soaring conditions"></select></label><button type="button" data-load>Load profile</button><label>Profile name<input maxlength="60" placeholder="e.g. Afternoon westerly" aria-label="Soaring condition name"></label><button type="button" data-save>Save as new profile</button><button type="button" data-update>Update selected</button></div>
 <p class="condition-status" role="status">Profiles are saved in this browser, separately for each airfield.</p>
 <details open><summary>Terrain and ridge-lift preview</summary><div class="condition-map"></div></details>
 <p class="condition-explanation">Wind is the direction it comes FROM. Gold slopes are promising for ridge soaring; red lee areas may sink or be turbulent. The air mass supplies cloud base, depth and regional coverage. Terrain, sun and wind influence local lift. No manual cloud settings are needed.</p><p class="condition-derived" role="status"></p>`;
 host.prepend(root);
 const select=root.querySelector('select'),name=root.querySelector('input'),status=root.querySelector('.condition-status'),map=createConditionMap(root.querySelector('.condition-map'));let current='';
 function list(chosen){const state=getState();select.replaceChildren();const profiles=loadConditionProfiles(localStorage,state.location);select.add(new Option(profiles.length?'Choose saved conditions':'No saved profiles yet',''));for(const p of profiles)select.add(new Option(p.name,p.name));select.value=chosen||'';root.querySelector('[data-load]').disabled=!select.value;root.querySelector('[data-update]').disabled=!select.value;}
 select.onchange=()=>{name.value=select.value;root.querySelector('[data-load]').disabled=!select.value;root.querySelector('[data-update]').disabled=!select.value;};
 root.querySelector('[data-load]').onclick=()=>{const state=getState(),p=loadConditionProfiles(localStorage,state.location).find(p=>p.name===select.value);if(!p){status.textContent='Profile unavailable. Please choose again.';list();return;}const {dropoff,'dropoff-height-ft':height,...conditions}=p.weather;apply(conditions);name.value=p.name;status.textContent=`Loaded “${p.name}”. Controls, terrain study and cloud preview now use this profile.`;};
 function save(update){try{const state=getState(),requested=update?select.value:name.value.trim();if(!update&&loadConditionProfiles(localStorage,state.location).some(p=>p.name.toLowerCase()===requested.toLowerCase()))throw Error('That name exists here. Use Update selected, or choose a new name.');const p=saveConditionProfile(localStorage,state.location,requested,state.weather);list(p.name);name.value=p.name;status.textContent=`Saved “${p.name}” for ${state.location}. Available in this browser next time.`;}catch(error){status.textContent=error.message||'Could not save. Browser storage may be unavailable.';}}
 root.querySelector('[data-save]').onclick=()=>save(false);root.querySelector('[data-update]').onclick=()=>save(true);
 return {update(active){const state=getState();if(current!==state.location){current=state.location;name.value='';list();status.textContent='Profiles are saved in this browser, separately for each airfield.';}root.querySelector('.condition-location').textContent=`Editing ${state.location.toUpperCase()} · conditions apply when you Load flight`;
 const base=Number(state.weather['cloud-base']),depth=Number(state.weather['cloud-depth']),elevation=CONDITION_SITES[state.location]?.[2]||0;
 root.querySelector('.condition-derived').textContent=depth>0?`Derived sky: base ${Math.round(base)} m above airfield / ${Math.round(base+elevation)} m MSL. Maximum layer top ${Math.round(base+depth+elevation)} m MSL. Local terrain clearance varies.`:'Derived sky: no cumulus. Blue thermals may develop where sunlight heats the terrain.';
 if(active)map.update(state.weather,state.location,state);},dispose(){map.dispose();}};
}
