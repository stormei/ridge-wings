import {VIDEO_WATER_TUNING} from './summer/profile.js';
import {InspectionOrbit} from '../../rendering/babylon/inspection.js';
import {WATER_CONTROLS,normalizeWaterTuning,loadWaterDefault,WATER_DEFAULT_KEY,syncSharedWaterPresets} from './WaterTuning.ts';
import './water-editor.css';
import {createEditorToolbar} from '../../ui/editors/editor-toolbar.js';

export function createWaterEditor({camera,canvas,environment,elevation}){
 document.body.classList.add('water-editor-active');
 const toolbar=createEditorToolbar({active:'water'});
 const panel=document.createElement('aside');panel.className='water-editor';
 panel.innerHTML=`<h1>Molde · Water studio</h1><p>Drag to orbit · right-drag to pan · wheel to zoom. Altitude is above sea level.</p>
 <label>Shader <select id="we-mode"><option value="summer">Summer fjord</option><option value="reference">Photo reference</option><option value="advanced">Advanced</option><option value="realistic">Realistic</option><option value="standard">Standard (comparison only)</option></select></label>
 <button id="we-load-default">Load saved game-default profile</button>
 <fieldset id="we-tuning"><legend>Surface · live adjustments</legend></fieldset>
 <fieldset id="we-view"><legend>Camera & weather · preview only</legend></fieldset>
 <button id="we-home">Reset camera</button><button id="we-baseline">Compare baseline</button>
 <hr><label>Preset name <input id="we-name" maxlength="80" value="My fjord water"></label>
 <label>Saved presets <select id="we-presets"></select></label>
 <div class="we-buttons"><button id="we-save">Save preset</button><button id="we-load">Load preset</button><button id="we-default">Use as game default</button><button id="we-reset">Reset sliders</button><button id="we-clear">Clear game default</button><button id="we-export">Export JSON</button><button id="we-import">Import JSON</button></div>
 <input id="we-file" type="file" accept="application/json,.json" hidden>
 <p id="we-status" role="status">Changes are preview-only until saved or made default.</p>
 <a href="/?location=molde&aircraft=as33me&setup=1">Flight setup</a>`;
 document.body.append(panel);
 const find=id=>panel.querySelector('#we-'+id),controls=new InspectionOrbit(camera,canvas);
 controls.enableDamping=true;controls.minDistance=8;controls.maxDistance=18000;controls.maxPolarAngle=Math.PI*.49995;
 const home=()=>{controls.stop();controls.target.set(0,-elevation,2200);camera.position.set(0,600*.3048-elevation,900);camera.up.set(0,1,0);controls.update();};home();
 const saved=loadWaterDefault();
 find('mode').value=saved?.mode||'summer';
 const defaults=()=>normalizeWaterTuning(find('mode').value==='summer'?VIDEO_WATER_TUNING:null);
 let tuning=saved?normalizeWaterTuning(saved.tuning):defaults(),comparing=false;
 const status=text=>find('status').textContent=text;
 const apply=()=>{environment.setWaterRealism(find('mode').value);environment.setWaterTuning(comparing?normalizeWaterTuning(null):tuning);find('tuning').disabled=find('mode').value==='standard';};
 const inputs={};
 function slider(parent,label,min,max,step,value,onChange){
  const row=document.createElement('label'),text=document.createElement('span'),out=document.createElement('output'),input=document.createElement('input');
  text.textContent=label;input.type='range';input.setAttribute('aria-label',label);Object.assign(input,{min,max,step,value});out.value=String(value);
  input.oninput=()=>{out.value=Number(input.value).toFixed(step<1?2:0);onChange(Number(input.value));};row.append(text,out,input);parent.append(row);return {input,out};
 }
 for(const [key,c] of Object.entries(WATER_CONTROLS))inputs[key]=slider(find('tuning'),c.label,c.min,c.max,c.step,tuning[key],v=>{tuning[key]=v;apply();});
 const note=document.createElement('p');note.textContent='Wave size changes the sampled wavelength, not mesh displacement. Optical depth is a shading approximation—not mapped bathymetry. Shore blending reveals existing imagery where mask coverage is available. Wind drift/evolution at 0 keeps the approved motion.';find('tuning').append(note);
 const view=find('view');
 const altitude=slider(view,'Altitude (ft ASL)',30,10000,10,600,v=>{camera.position.y=v*.3048-elevation;controls.update();});
 slider(view,'Field of view (degrees)',30,90,1,58,v=>{camera.fov=v;camera.updateProjectionMatrix();});
 slider(view,'Wind speed (kt)',0,40,1,12,v=>environment.setWindSpeed(v));
 slider(view,'Wind direction (degrees)',0,360,1,260,v=>environment.setWindDirection(v));
 slider(view,'Time of day (local hours)',4,23,.05,14,v=>environment.setTimeOfDay(v));
 slider(view,'Cloud cover (%)',0,100,1,38,v=>environment.setCloudCover(v/100));
 environment.setWindSpeed(12);environment.setWindDirection(260);environment.setTimeOfDay(14);environment.setCloudCover(.38);
 const storageKey='ridgewings-water-presets-v1';
 const read=()=>{try{const x=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(x)?x.filter(p=>p?.version===1&&typeof p.name==='string'):[];}catch{return [];}};
 function refresh(){const saved=loadWaterDefault();find('presets').replaceChildren(new Option('Choose a profile…',''),...(saved?[new Option(`Game default — ${saved.name}`,'default')]:[]),...read().map((p,i)=>new Option(p.name,String(i))));find('load-default').disabled=!saved;}
 const snapshot=()=>({version:1,name:find('name').value.trim()||'Untitled water',mode:find('mode').value,tuning:{...tuning}});
 const share=async change=>{try{await syncSharedWaterPresets(change);refresh();status('Saved to the project. Available in Scenery across browsers on this server.');}catch{status('Saved in this browser only. Project sharing failed; export JSON for backup.');}};
 const sync=()=>{for(const [k,{input,out}] of Object.entries(inputs)){input.value=tuning[k];out.value=tuning[k];}apply();};
 const restore=p=>{if(p?.version!==1||!['summer','reference','advanced','realistic','standard'].includes(p.mode))throw Error('Unsupported preset');find('mode').value=p.mode;find('name').value=String(p.name||'Imported water').slice(0,80);tuning=normalizeWaterTuning(p.tuning);comparing=false;find('baseline').textContent='Compare baseline';sync();};
 find('mode').onchange=apply;find('home').onclick=home;
 find('baseline').onclick=()=>{comparing=!comparing;find('baseline').textContent=comparing?'Return to edits':'Compare baseline';apply();};
 find('reset').onclick=()=>{tuning=defaults();sync();};
 find('save').onclick=()=>{try{const p=snapshot(),all=read(),i=all.findIndex(x=>x.name===p.name);if(i<0)all.push(p);else all[i]=p;localStorage.setItem(storageKey,JSON.stringify(all));refresh();void share({presets:[p]});}catch{status('Could not save: browser storage is unavailable.');}};
 const loadSelected=()=>{try{const value=find('presets').value;if(value==='')return;const p=value==='default'?loadWaterDefault():read()[Number(value)];restore(value==='default'?{...p,version:1}:p);status(value==='default'?'Saved game-default profile loaded.':'Preset loaded.');}catch{status('Choose a valid saved preset.');}};
 find('load').onclick=loadSelected;find('presets').onchange=loadSelected;
 find('load-default').onclick=()=>{refresh();find('presets').value='default';loadSelected();};
 find('default').onclick=()=>{try{if(find('mode').value==='standard'){status('Standard is unchanged; use Clear game default to restore normal selection.');return;}const p=snapshot();localStorage.setItem(WATER_DEFAULT_KEY,JSON.stringify(p));refresh();find('presets').value='default';void share({presets:[],default:p});}catch{status('Could not save default.');}};
 find('clear').onclick=()=>{try{localStorage.removeItem(WATER_DEFAULT_KEY);refresh();void share({presets:[],default:null});}catch{status('Could not clear default.');}};
 find('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='ridgewings-water.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 find('import').onclick=()=>find('file').click();find('file').onchange=async()=>{try{const f=find('file').files[0];if(!f||f.size>100000)throw Error();restore(JSON.parse(await f.text()));status('Imported for preview. Save or make default to retain it.');}catch{status('Invalid preset file.');}find('file').value='';};
 // Prevent simulator shortcuts from handling panel input or editor keystrokes.
 const block=event=>event.stopImmediatePropagation();window.addEventListener('keydown',block,true);window.addEventListener('keyup',block,true);
 refresh();apply();
 return {update(){controls.update();const ft=Math.round((camera.position.y+elevation)/.3048);altitude.input.value=ft;altitude.out.value=String(ft);},dispose(){toolbar.dispose();controls.dispose();panel.remove();document.body.classList.remove('water-editor-active');window.removeEventListener('keydown',block,true);window.removeEventListener('keyup',block,true);}};
}
