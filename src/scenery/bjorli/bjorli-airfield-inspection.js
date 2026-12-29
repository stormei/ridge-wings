import {m76} from './m76.js';
import {fieldComparison} from './m78.js';
import {BJORLI_RUNWAY} from './bjorli-airfield-layout.js';
import {airfieldPoint} from './bjorli-airfield-surfaces.js';
export function createBjorliInspection({camera,sampleHeight,canvas,setSceneryVisible=()=>{},setTreesVisible=()=>{},measurePerformance=()=>{},cancelPerformance=()=>{}}){
 const style=document.createElement('style');style.textContent=`body.bjorli-inspection>:not(#game):not(#bjorli-inspection){display:none!important}#bjorli-inspection{position:fixed;z-index:9999;left:24px;bottom:24px;max-width:650px;padding:18px 22px;background:#122029e8;color:#eee;border:1px solid #83948e55;border-radius:12px;font:14px system-ui;backdrop-filter:blur(12px)}#bjorli-inspection strong{font-size:20px;display:block;margin-bottom:5px}#bjorli-inspection p{margin:7px 0 12px;color:#b9c5c6}#bjorli-inspection button{padding:8px 13px;margin-right:6px;background:#34494c;color:white;border:1px solid #778d8c;border-radius:6px;cursor:pointer}#bjorli-inspection button[aria-pressed=true]{background:#b6ccbd;color:#172524}#bjorli-inspection output{display:block;font-size:12px;margin-top:10px;color:#c4d1ce}`;document.head.append(style);document.body.classList.add('bjorli-inspection');
 const panel=document.createElement('aside');panel.id='bjorli-inspection';panel.innerHTML='<strong>Bjorli · Club airfield</strong><p>Apron, sailplanes and community facilities</p><nav></nav><output>Loading scenery…</output>';document.body.append(panel);
 const views=[{name:'Map alignment',eye:[8,30,200],target:[8,30,0],top:true},{name:'Overview',eye:[65,115,48],target:[0,24,2]},{name:'On the apron',eye:[12,55,1.75],target:[0,23,2]},{name:'Clubhouse',eye:[-42,43,1.75],target:[-27,22,1.8]},{name:'Trailer row',eye:[10,31,1.6],target:[19,19,1.45]},{name:'Club parking',eye:[-10,29,2.1],target:[-24,17,1.75]},{name:'Drop zone',eye:[30,49,2.2],target:[2,19,1.8]},{name:'Terrace',eye:[-46,19,1.8],target:[-37,10,1.9]},{name:'Hangar',eye:[0,22,1.75],target:[0,0,3]},{name:'Packing area',eye:[4,6,1.65],target:[3,-5,1.7]},{name:'Runway',world:true,eye:[-337,-213,1.35],target:[-324,-204,-.15]},{name:'Apron paint',eye:[8,59,1.65],target:[1,51,-.45]},{name:'Field edge',world:true,eye:[130,110,1.7],target:[205,157,1.]},{name:'Access road',eye:[-53,-44,3.4],target:[-33,-20,1.2]},{name:'Forest edge',eye:[10,-65,1.7],target:[-15,-130,3.]},{name:'Woodland canopy',world:true,eye:[-150,355,125],target:[-680,805,9]},{name:'Approach',world:true,eye:[BJORLI_RUNWAY.centerX-Math.sin(BJORLI_RUNWAY.headingDeg*Math.PI/180)*650,BJORLI_RUNWAY.centerZ+Math.cos(BJORLI_RUNWAY.headingDeg*Math.PI/180)*650,65],target:[BJORLI_RUNWAY.centerX,BJORLI_RUNWAY.centerZ,.2]}];let view=views.find(item=>item.name===new URLSearchParams(location.search).get('view'))??(new URLSearchParams(location.search).get('view')==='woodland'?views.find(item=>item.name==='Woodland canopy'):null)??views[0];
 for(const item of views){const b=document.createElement('button');b.textContent=item.name;b.type='button';b.setAttribute('aria-pressed',String(item===view));b.onclick=()=>{view=item;for(const button of panel.querySelectorAll('nav button'))button.setAttribute('aria-pressed',String(button===b));};panel.querySelector('nav').append(b);}
 const photoButton=document.createElement('button');photoButton.textContent='Show map photo';let photoOnly=false,treesVisible=true;photoButton.onclick=()=>{photoOnly=!photoOnly;setSceneryVisible(!photoOnly);setTreesVisible(!photoOnly&&treesVisible);photoButton.textContent=photoOnly?'Show scenery':'Show map photo';};panel.append(photoButton);
 if(m76){
  const compare=document.createElement('button');
  compare.textContent=fieldComparison(location.href).label;
  compare.onclick=()=>{
   const url=new URL(fieldComparison(location.href).href);
   url.searchParams.set('view',view.name);
   location.assign(url.href);
  };
  panel.append(compare);
 }
 const treeButton=document.createElement('button');treeButton.textContent='Hide trees';treeButton.onclick=()=>{treesVisible=!treesVisible;setTreesVisible(treesVisible&&!photoOnly);treeButton.textContent=treesVisible?'Hide trees':'Show trees';};panel.append(treeButton);
 const measure=document.createElement('button');measure.textContent='Measure FPS';measure.onclick=()=>measurePerformance({view:view.name,trees:treesVisible,photo:photoOnly});panel.append(measure);
 const save=document.createElement('button');save.textContent='Save FPS results';save.disabled=true;save.onclick=()=>{const raw=canvas.dataset.flightBenchmark;if(!raw)return;const result=JSON.parse(raw);if(result.invalid)return;const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`bjorli-fps-${result.context.width}x${result.context.height}-${Date.now()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};panel.append(save);
 const cancel=document.createElement('button');cancel.textContent='Cancel FPS check';cancel.hidden=true;cancel.onclick=cancelPerformance;panel.append(cancel);
 const benchmarkOutput=document.createElement('div');benchmarkOutput.style.cssText='font-size:12px;margin-top:8px;color:#c4d1ce';panel.append(benchmarkOutput);
 const minimize=document.createElement('button');minimize.textContent='Hide controls';let minimized=false;minimize.onclick=()=>{minimized=!minimized;for(const child of panel.children)if(child!==minimize)child.hidden=minimized;minimize.textContent=minimized?'Review views':'Hide controls';};panel.append(minimize);
 camera.fov=55;camera.updateProjectionMatrix();
 let previousView=null,previousStatus='',previousBenchmark='';
 const setText=(element,text)=>{if(element.textContent!==text)element.textContent=text;};
 const setData=(key,value)=>{value=String(value);if(canvas.dataset[key]!==value)canvas.dataset[key]=value;};
 function update(status){
  const phase=canvas.dataset.flightBenchmarkState;
  const busy=['preparing','warming','measuring'].includes(phase);
  for(const button of panel.querySelectorAll('button'))if(button!==cancel&&button!==minimize&&button!==save&&button.disabled!==busy)button.disabled=busy;
  const saveDisabled=busy||phase!=='complete';if(save.disabled!==saveDisabled)save.disabled=saveDisabled;
  if(cancel.hidden===busy)cancel.hidden=!busy;
  if(phase==='preparing')setText(benchmarkOutput,'FPS check: settling cloud sampling for 30 seconds; view held steady…');
  else if(phase==='warming')setText(benchmarkOutput,'FPS check: waiting for scenery and 5 seconds of warm-up…');
  else if(phase==='measuring')setText(benchmarkOutput,'FPS check: measuring 12 seconds; keep this view open…');
  else if((phase==='complete'||phase==='invalid')&&canvas.dataset.flightBenchmark!==previousBenchmark){
   previousBenchmark=canvas.dataset.flightBenchmark;
   const result=JSON.parse(canvas.dataset.flightBenchmark||'null');
   benchmarkOutput.textContent=result?.invalid?`FPS check stopped: ${result.reason}`:result?`${result.fps.toFixed(1)} FPS · 1% low ${result.low1.toFixed(1)} FPS · 95% of frames under ${result.p95.toFixed(1)} ms · ${result.frames} frames at ${result.context.width} × ${result.context.height}`:'';
  }

  if(previousView!==view){previousView=view;
  panel.style.top=view.top?'16px':'';panel.style.bottom=view.top?'auto':'24px';panel.style.left=view.top?'auto':'24px';panel.style.right=view.top?'16px':'';panel.style.maxWidth=view.top?'310px':'650px';}
  const p=view.world?{x:view.eye[0],z:view.eye[1]}:airfieldPoint(view.eye[0],view.eye[1]),t=view.world?{x:view.target[0],z:view.target[1]}:airfieldPoint(view.target[0],view.target[1]),h=sampleHeight(p.x,p.z);
  camera.position.set(p.x,h+view.eye[2],p.z);camera.up.set(0,view.top?0:1,view.top?-1:0);camera.lookAt(t.x,sampleHeight(t.x,t.z)+view.target[2],t.z);
  setData('bjorliAirfield',JSON.stringify(status||{}));setData('bjorliInspection',view.name);setData('bjorliTreesVisible',treesVisible&&!photoOnly);setData('bjorliPhotoOnly',photoOnly);
  const statusText=status?`${status.loaded}/${status.total} scene elements · ${status.errors.length?status.errors.length+' asset errors':status.loaded===status.total?'assets loaded':'loading assets'} · ${status.grounded?'terrain placement active':'waiting for terrain'}`:'Loading scenery…';
  if(statusText!==previousStatus){previousStatus=statusText;setText(panel.querySelector('output'),statusText);}
 }
 return {update,dispose(){panel.remove();style.remove();document.body.classList.remove('bjorli-inspection');}};
}
