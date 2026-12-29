import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {InspectionOrbit,inspectionRay} from '../../rendering/babylon/inspection.js';
import {GroundPart,groundGeometry,groundStyle,attachGround} from '../../scenery/airfield/ground.js';
import {VEGETATION_AIRPORTS,loadVegetation,normalizeVegetation,vegetationKey,vegetationAreaContains} from '../../scenery/vegetation/vegetation-studio-data.js';
import '../../scenery/water/water-editor.css';
import {createEditorToolbar} from './editor-toolbar.js';
export function createVegetationEditor({camera,canvas,scene,terrainRoot,layer,locationId,sampleHeight,renderer}){
 document.body.classList.add('water-editor-active');
 const toolbar=createEditorToolbar({active:'vegetation',locationId});
 const panel=document.createElement('aside');panel.className='water-editor';
 panel.innerHTML=`<h1>Vegetation studio</h1><label>Airport <select id="ve-airport"></select></label><p>Drag to orbit · right-drag to pan · wheel to zoom. Shift-click ground to place an area, or move the selected area.</p><button id="ve-new">New area</button><button id="ve-top">Top view</button><button id="ve-home">Reset camera</button><button id="ve-compare">Hide vegetation</button><label>Areas <select id="ve-areas"></select></label><label>Name <input id="ve-name" maxlength="60"></label><label>Type <select id="ve-type"><option value="mixed">Mixed woodland</option><option value="conifer">Conifers</option><option value="deciduous">Deciduous</option><option value="scrub">Low scrub</option><option value="exclude">Exclusion — no trees</option></select></label><fieldset id="ve-sliders"><legend>Selected area</legend></fieldset><button id="ve-delete">Delete area</button><button id="ve-undo">Undo</button><button id="ve-redo">Redo</button><hr><label><input id="ve-enabled" type="checkbox"> Use saved areas in gameplay</label><button id="ve-save">Save airport</button><button id="ve-export">Export JSON</button><button id="ve-import">Import JSON</button><input id="ve-file" type="file" accept=".json" hidden><p id="ve-status" role="status"></p><p id="ve-perf"></p><p>Maximum 2,500 lightweight trees. Water and runway excluded automatically; draw exclusion areas for roads/buildings. Saves are browser-local. Existing scenery trees are hidden during editing.</p><a id="ve-exit">Flight setup</a>`;
 document.body.append(panel);const $=id=>panel.querySelector('#ve-'+id);
 const brushPanel=document.createElement('fieldset');brushPanel.innerHTML='<legend>Ground brush</legend><label>Tool <select id="ve-tool"><option value="orbit">Navigate</option><option value="select">Select area</option><option value="paint">Paint selected area</option><option value="erase">Erase selected area</option></select></label><label>Brush radius (m) <output id="ve-brush-value">50</output><input id="ve-brush" aria-label="Brush radius (m)" type="range" min="5" max="250" step="5" value="50"></label><p>Paint/erase: hold left mouse and drag. Navigate to move the camera. New area starts a separate tree type.</p>';
 $('areas').parentElement.before(brushPanel);
 $('type').replaceChildren(...[['mixed','Mixed woodland'],['spruce','Norway spruce'],['pine','Scots pine'],['birch','Birch'],['scrub','Low scrub'],['exclude','Exclusion — no trees'],['conifer','Conifers (legacy)'],['deciduous','Deciduous (legacy)']].map(([v,t])=>new Option(t,v)));
 panel.querySelector('p').textContent='Set radius, tree type and density first. Shift-click always creates a NEW area with those settings. Repeat Shift-click to place more. Drag normally to navigate, or use Paint for strokes.';
 const warning=document.createElement('div');warning.hidden=true;warning.setAttribute('role','alert');warning.innerHTML='<p>Unsaved edits. Discard them and switch airport?</p><button type="button">Discard and switch</button><button type="button">Keep editing</button>';panel.querySelector('#ve-airport').parentElement.after(warning);
 const controls=new InspectionOrbit(camera,canvas);controls.enableDamping=true;controls.minDistance=10;controls.maxDistance=20000;controls.maxPolarAngle=Math.PI*.49;
 const home=()=>{controls.stop();const y=sampleHeight(0,0)??0;controls.target.set(0,y,0);camera.position.set(350,y+300,450);camera.up.set(0,1,0);controls.update();};home();
 let data=loadVegetation(locationId),selected=-1,dirty=false,hidden=false,past=[],future=[],last=performance.now(),elapsed=0,frames=0;
 const preset=normalizeVegetation({areas:[{radius:50}]}).areas[0];
 const line=(color,order,fillMode,geometry)=>{
  const part=attachGround(scene,new GroundPart(geometry,groundStyle({unlit:true,color,depthTest:false})));
  part.renderOrder=order;part.fillMode=fillMode;part.visible=false;
  return part;
 };
 const outline=line(0x73e0d4,999,Material.LineListDrawMode);

 const status=t=>$('status').textContent=t;
 const snapshot=()=>JSON.stringify(data);
 function checkpoint(){past.push(snapshot());if(past.length>40)past.shift();future=[];}
 function apply(){layer.setData(data);dirty=true;refresh();status('Unsaved changes — preview only.');}
 const fields={};
 for(const [key,label,min,max,step] of [['radius','Radius (m)',10,1000,10],['density','Trees / hectare',0,250,5],['height','Height (m)',2,30,1],['variation','Height variation',0,.7,.05],['seed','Random seed',1,9999,1]]){
  const row=document.createElement('label'),out=document.createElement('output'),input=document.createElement('input');row.textContent=label;Object.assign(input,{type:'range',min,max,step});input.setAttribute('aria-label',label);row.append(out,input);$('sliders').append(row);fields[key]={input,out};
  input.onchange=()=>{preset[key]=Number(input.value);if(key==='radius'){$('brush').value=preset.radius;$('brush-value').value=preset.radius;}if(selected>=0){checkpoint();data.areas[selected][key]=preset[key];apply();}else status('Settings ready — Shift-click to create an area.');};input.oninput=()=>out.value=input.value;
 }
 function refresh(){
  $('areas').replaceChildren(new Option('Select an area','-1'),...data.areas.map((a,i)=>new Option(a.name,String(i))));$('areas').value=String(selected);
  const a=data.areas[selected];$('name').value=a?.name??'';$('type').value=a?.type??preset.type;$('enabled').checked=data.enabled;
  $('sliders').querySelector('legend').textContent=a?'Selected area · also used for next Shift-click':'New area settings';
  for(const [key,{input,out}] of Object.entries(fields)){input.disabled=key==='radius'&&!!a?.stamps;input.value=a?.[key]??preset[key];out.value=String(a?.[key]??preset[key]);}
  $('name').disabled=$('delete').disabled=!a;$('type').disabled=false;outline.visible=!!a;
 }
 $('airport').replaceChildren(...Object.entries(VEGETATION_AIRPORTS).map(([id,name])=>new Option(name,id)));$('airport').value=locationId;
 let pendingAirport=locationId;
 const switchAirport=()=>{dirty=false;location.assign('/?location='+pendingAirport+'&aircraft=as33me&vegetationeditor=1');};
 $('airport').onchange=()=>{pendingAirport=$('airport').value;if(dirty){warning.hidden=false;$('airport').value=locationId;return;}switchAirport();};
 warning.querySelectorAll('button')[0].onclick=switchAirport;warning.querySelectorAll('button')[1].onclick=()=>warning.hidden=true;
 $('exit').href='/?location='+locationId+'&aircraft=as33me&setup=1';
 $('new').onclick=()=>{selected=-1;refresh();status('Set parameters, then Shift-click to create an area, or choose Paint and drag.');};
 const selectPreset=()=>{const a=data.areas[selected];if(a){for(const key of ['radius','density','height','variation','seed','type'])preset[key]=a[key];$('brush').value=Math.min(250,preset.radius);$('brush-value').value=$('brush').value;}};
 $('areas').onchange=()=>{selected=Number($('areas').value);selectPreset();refresh();};
 for(const key of ['name','type'])$(key).onchange=()=>{if(key==='type')preset.type=$('type').value;if(selected<0)return;checkpoint();data.areas[selected][key]=$(key).value;apply();};
 $('delete').onclick=()=>{if(selected<0)return;checkpoint();data.areas.splice(selected,1);selected=-1;apply();};
 function travel(from,to){if(!from.length)return;to.push(snapshot());data=normalizeVegetation(JSON.parse(from.pop()));selected=-1;apply();}
 $('undo').onclick=()=>travel(past,future);$('redo').onclick=()=>travel(future,past);
 $('enabled').onchange=()=>{checkpoint();data.enabled=$('enabled').checked;apply();};
 $('compare').onclick=()=>{hidden=!hidden;layer.setEnabled(!hidden);$('compare').textContent=hidden?'Show vegetation':'Hide vegetation';};
 $('home').onclick=home;$('top').onclick=()=>{controls.stop();camera.position.set(controls.target.x,controls.target.y+600,controls.target.z+1);controls.update();};
 $('save').onclick=()=>{try{localStorage.setItem(vegetationKey(locationId),snapshot());dirty=false;status('Saved for '+VEGETATION_AIRPORTS[locationId]+(data.enabled?' — enabled in gameplay.':' — gameplay unchanged.'));}catch{status('Save failed. Export JSON for backup.');}};
 $('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({airport:locationId,...data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=locationId+'-vegetation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 $('import').onclick=()=>$('file').click();$('file').onchange=async()=>{try{const file=$('file').files[0];if(!file||file.size>200000)throw Error();const parsed=JSON.parse(await file.text());if(parsed.version!==1||!Array.isArray(parsed.areas)||(parsed.airport&&parsed.airport!==locationId))throw Error();checkpoint();data=normalizeVegetation(parsed);selected=-1;apply();}catch{status('Invalid file or different airport.');}$('file').value='';};
 // Surface bounds consume complete triples. Draw only the 65 ring vertices.
 const brushGeometry=groundGeometry(new Float32Array(66*3));
 brushGeometry.activeIndices=65;
 const brushOutline=line(0xffd166,1000,Material.LineStripDrawMode,brushGeometry);
 let painting=false,lastPoint=null,brushPoint=null,previewPending=false,lastPreview=0,strokeCheckpoint=false;
 const hitGround=e=>{
  const rect=canvas.getBoundingClientRect();
  const ray=inspectionRay(camera,(e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
  const p=terrainRoot.pick(ray);
  return p&&new Vector3(p.x,p.y,p.z);
 };
 const stamp=p=>{
  const radius=Number($('brush').value),erase=$('tool').value==='erase';
  if(erase&&selected<0){status('Select an area to erase first.');return;}
  if(!strokeCheckpoint){checkpoint();strokeCheckpoint=true;}
  if(selected<0){if(data.areas.length>=80){status('Area limit reached.');return;}const a={...preset,name:'Painted area '+(data.areas.length+1),erasers:[],stamps:[]};data.areas.push(a);selected=data.areas.length-1;}
  const a=data.areas[selected];if(!a.stamps&&!erase)a.stamps=[{x:a.x,z:a.z,radius:a.radius}];
  const target=erase?(a.erasers??=[]):a.stamps;
  if(target.length>=1000){status('Brush limit reached for this area.');return;}
  target.push({x:p.x,z:p.z,radius});if(a.stamps&&!erase){a.x=p.x;a.z=p.z;}dirty=true;previewPending=true;
 };
 function paintTo(p){const spacing=Math.max(2,Number($('brush').value)*.35);if(!lastPoint){stamp(p);lastPoint=p.clone();return;}
  const distance=Math.hypot(p.x-lastPoint.x,p.z-lastPoint.z);if(distance<spacing)return;
  const start=lastPoint.clone(),steps=Math.min(100,Math.floor(distance/spacing));for(let i=1;i<=steps;i++)stamp(Vector3.Lerp(start,p,i*spacing/distance));lastPoint=Vector3.Lerp(start,p,steps*spacing/distance);
 }
 const place=e=>{const tool=$('tool').value;if(e.button!==0||(tool==='orbit'&&!e.shiftKey))return;e.preventDefault();e.stopImmediatePropagation();const p=hitGround(e);if(!p)return;
  if(e.shiftKey){if(data.areas.length>=80){status('Area limit reached.');return;}checkpoint();data.areas.push({...preset,name:'Area '+(data.areas.length+1),x:p.x,z:p.z,erasers:[]});selected=data.areas.length-1;apply();status(`New ${preset.radius} m area created. Shift-click again to place another.`);return;}
  if(tool==='select'){selected=data.areas.findLastIndex(a=>vegetationAreaContains(a,p.x,p.z));selectPreset();refresh();status(selected<0?'No area here.':`Selected ${data.areas[selected].name}`);return;}
  painting=true;strokeCheckpoint=false;lastPoint=null;controls.enabled=false;canvas.setPointerCapture(e.pointerId);paintTo(p);
 };
 const move=e=>{if($('tool').value==='orbit'&&!painting){brushOutline.visible=false;return;}const p=hitGround(e);brushPoint=p;brushOutline.visible=!!p;if(p&&painting){e.stopImmediatePropagation();paintTo(p);}};
 const end=e=>{if(!painting)return;painting=false;controls.enabled=true;lastPoint=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(previewPending){apply();previewPending=false;}status('Stroke complete. Undo reverses the entire stroke.');};
 $('brush').oninput=()=>{$('brush-value').value=$('brush').value;preset.radius=Number($('brush').value);if(selected<0){fields.radius.input.value=preset.radius;fields.radius.out.value=preset.radius;}};
 canvas.addEventListener('pointerdown',place,true);
 canvas.addEventListener('pointermove',move,true);canvas.addEventListener('pointerup',end,true);canvas.addEventListener('pointercancel',end,true);
 const block=e=>{if(e.key!=='Shift')e.stopImmediatePropagation();};window.addEventListener('keydown',block,true);window.addEventListener('keyup',block,true);
 const unload=e=>{if(dirty){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',unload);
 layer.setData(data);layer.setEnabled(true);refresh();status('Choose New area and drag to paint, or select an existing area.');
 const updateBrush=()=>{if(previewPending&&performance.now()-lastPreview>180){layer.setData(data);refresh();previewPending=false;lastPreview=performance.now();}if(brushPoint&&brushOutline.visible){const pos=brushGeometry.attributes.position,r=Number($('brush').value);for(let i=0;i<65;i++){const x=brushPoint.x+Math.cos(i/64*Math.PI*2)*r,z=brushPoint.z+Math.sin(i/64*Math.PI*2)*r;pos.array.set([x,(sampleHeight(x,z)??0)+1,z],3*i);}pos.array.copyWithin(195,0,3);pos.needsUpdate=true;brushGeometry.computeBoundingSphere();}};
 const cleanupBrush=()=>{brushOutline.dispose();brushGeometry.dispose();canvas.removeEventListener('pointermove',move,true);canvas.removeEventListener('pointerup',end,true);canvas.removeEventListener('pointercancel',end,true);};
 let outlineKey='',outlineTime=0;
 return {update(){controls.update();updateBrush();const now=performance.now();elapsed+=now-last;last=now;frames++;if(elapsed>700){$('perf').textContent=`${Math.round(frames*1000/elapsed)} FPS · ${layer.count} candidate trees / 2,500 budget`;elapsed=0;frames=0;}
  const a=data.areas[selected],key=JSON.stringify(a);
  if(a&&(key!==outlineKey||now-outlineTime>1000)){
   outlineKey=key;outlineTime=now;
   const circles=a.stamps??[a],count=circles.length*48;
   outline.visible=count>0;
   if(!count)return;
   // Grow in powers of two. Painting only changes the active draw range
   // and position stream between capacity changes.
   if(!outline.geometry||outline.geometry.index.count<count){
    outline.geometry?.dispose();
    outline.geometry=groundGeometry(new Float32Array(48*3*2**Math.ceil(Math.log2(circles.length))));
   }
   const pos=outline.geometry.attributes.position;
   let offset=0;
   for(const circle of circles)for(let i=0;i<24;i++)for(const j of [i,i+1]){
    const x=circle.x+Math.cos(j/24*Math.PI*2)*circle.radius;
    const z=circle.z+Math.sin(j/24*Math.PI*2)*circle.radius;
    pos.array[offset++]=x;pos.array[offset++]=(sampleHeight(x,z)??0)+1;pos.array[offset++]=z;
   }
   for(;offset<pos.array.length;offset++)pos.array[offset]=pos.array[offset%3];
   pos.needsUpdate=true;
   outline.geometry.activeIndices=count;
   outline.geometry.computeBoundingSphere();
  }
 },dispose(){toolbar.dispose();cleanupBrush();controls.dispose();panel.remove();outline.dispose();canvas.removeEventListener('pointerdown',place,true);window.removeEventListener('keydown',block,true);window.removeEventListener('keyup',block,true);window.removeEventListener('beforeunload',unload);document.body.classList.remove('water-editor-active');}};
}
