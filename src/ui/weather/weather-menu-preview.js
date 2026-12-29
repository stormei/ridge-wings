import {createFlightRenderer} from '../../rendering/babylon/renderer.js';
import * as THREE from 'three';
import {createEnvironment} from '../../app/environment.js';
import {createRain,rainVisibility} from '../../rendering/clouds/rain.js';
import {conditionInstant,CONDITION_SITES} from '../../atmosphere/soaring-condition-data.js';
import {atmosphericCloudLayer} from '../../atmosphere/atmosphere-profile.js';

// Geographic inputs match the flight locations; no terrain or aircraft loading.
const sites={aubenasson:[44.69531,5.15479,246,2],schanis:[47.1717,9.03944,416,2],oppdal:[62.651323,9.851646,559,2],voss:[60.6381,6.4998,91,2],frya:[61.545441,10.061588,174,2],bjorli:[62.235,8.245278,583,2],molde:[62.745594,7.267617,3,2],vaga:[61.8759,9.0432,363,2],sisteron:[44.2866,5.9308,542,2],omarama:[-44.4867,169.9857,421,12],starmoen:[60.879,11.672,222,2]};
export async function createWeatherMenuPreview(host){
 host.innerHTML='<div class="weather-preview-stage"></div><div class="weather-preview-caption"><span role="status">Preparing in-flight atmosphere…</span><span class="weather-preview-readout"></span></div><small>WebGPU clouds with your condition layers. View: 900 m above the airfield, looking north. Terrain is shown separately in the ridge study below.</small>';
 const stage=host.firstElementChild,readout=host.querySelector('.weather-preview-readout'),status=host.querySelector('[role=status]');
 const renderer=await createFlightRenderer({antialias:true,stencil:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 renderer.domElement.setAttribute('aria-label','In-flight sky and volumetric cloud preview');stage.append(renderer.domElement);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,1,.5,500000);scene.fog=new THREE.FogExp2(0xa9cbe2,1.7/95000);camera.position.set(0,900,0);camera.lookAt(0,4500,-8000);
 const rain=createRain({scene,camera}),velocity=new THREE.Vector3(),worldPosition=camera.position;
 const site={lat:62.235,lon:8.245278,elevationM:583,utcOffsetHours:2};
 let environment,active=false,disposed=false,ready=false,frame=0,last=0,elapsed=0,settings={},siteId='',prior={},pending=true;
 const value=(key,fallback)=>Number.isFinite(Number(settings[key]))?Number(settings[key]):fallback;
 function resize(){const {width,height}=stage.getBoundingClientRect();if(!width||!height)return;renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();environment?.resize(width,height);}
 resize();environment=await createEnvironment(scene,renderer,site,camera);environment.water.isVisible=false;environment.setCloudComparisonMode('conditions');
 environment.ready.then(ok=>{if(disposed)return;ready=!!ok;status.textContent=ok?'WebGPU cloud preview':'WebGPU preview unavailable';pending=true;});
 function update(next,locationId='bjorli'){
  settings=next;const locationChanged=locationId!==siteId;
  if(locationChanged){const [lat,lon,elevationM,utcOffsetHours]=sites[locationId]||sites.bjorli;Object.assign(site,{lat,lon,elevationM,utcOffsetHours});siteId=locationId;}
  const changed=(key,fn)=>{if(locationChanged||prior[key]!==settings[key])fn();};
  if(locationChanged||prior['time-of-day']!==settings['time-of-day']||prior['condition-date']!==settings['condition-date'])environment.setTimeOfDay(value('time-of-day',14),true,conditionInstant(settings['condition-date'],value('time-of-day',14),locationId));
  changed('cloud-cover',()=>environment.setCloudCover(value('cloud-cover',38)/100));
  const model=settings['atmosphere-model']||'fair',cloudLayer=model==='legacy'?{base:value('cloud-base',1600),depth:value('cloud-depth',1450)}:atmosphericCloudLayer(model,value('cloud-depth',1450));
  if(locationChanged||['cloud-base','cloud-depth','atmosphere-model'].some(k=>prior[k]!==settings[k]))environment.setCloudLayer(cloudLayer.base,cloudLayer.depth);
  if(locationChanged||['high-cloud-cover','high-cloud-base'].some(k=>prior[k]!==settings[k]))environment.setHighCloudLayer(value('high-cloud-cover',18)/100,value('high-cloud-base',6500));
  changed('wind-direction-setting',()=>environment.setWindDirection(value('wind-direction-setting',260)));
  changed('wind-speed-setting',()=>environment.setWindSpeed(value('wind-speed-setting',12)));
  changed('cloud-quality',()=>environment.setCloudQuality(settings['cloud-quality']||'cinematic'));
  environment.setCloudRendering('volumetric');
  environment.setVisibility(rainVisibility(value('visibility-setting',95),value('rain-setting',0)/100));
  environment.setCloudRealism(.86);prior={...settings};pending=true;
  const hour=value('time-of-day',14);readout.textContent=`${settings['condition-date']} · ${String(Math.floor(hour)).padStart(2,'0')}:${String(Math.round(hour%1*60)).padStart(2,'0')} ${CONDITION_SITES[locationId]?.[3]||''} / ${cloudLayer.depth>0?`Base ${Math.round(cloudLayer.base)} m above airfield`:'Blue thermals: no convective cloud layer'} / Wind ${value('wind-direction-setting',260)}° at ${value('wind-speed-setting',12)} kt`;
 }
 const observer=new ResizeObserver(resize);observer.observe(stage);
 function loop(now){frame=requestAnimationFrame(loop);if(!active||document.hidden){last=now;return;}if(now-last<33&&!pending)return;const dt=Math.min((now-last)/1000,.05);last=now;elapsed+=dt;pending=false;
  const direction=value('wind-direction-setting',260)*Math.PI/180,speed=value('wind-speed-setting',12)*.514444;
  rain.update({dt,intensity:value('rain-setting',0)/100,windX:-Math.sin(direction)*speed,windZ:Math.cos(direction)*speed,velocity});
  environment.update(worldPosition,elapsed);environment.render(dt);
  if(ready)status.textContent='WebGPU cloud preview';
 }
 frame=requestAnimationFrame(loop);
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('pagehide',dispose);
  // Finish async LUT generation before releasing its renderer.
  environment.ready.finally(()=>{rain.dispose();environment.dispose();const geometries=new Set(),materials=new Set(),textures=new Set();scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.dispose();renderer.domElement.remove();});
 }
 window.addEventListener('pagehide',dispose);if(import.meta.hot)import.meta.hot.dispose(dispose);
 return {update,setActive(v){active=v;if(v){resize();pending=true;}},dispose};
}
