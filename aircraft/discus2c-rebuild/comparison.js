import {zebraMaterial} from './zebra.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createInspectionRenderer,setInspectionLight} from '../inspection-renderer.js';

const panes=[document.querySelector('#reference-pane'),document.querySelector('#rebuilt-pane')];
const renderers=await Promise.all(panes.map(async pane=>{
 const renderer=await createInspectionRenderer();
 setInspectionLight(renderer,[4,8,6],2.4,1.3);
 pane.prepend(renderer.domElement);
 return renderer;
}));
const scenes=panes.map(()=>{const s=new T.Scene();s.background=new T.Color('#34434e');return s;});
const cameras=panes.map(()=>{const c=new T.OrthographicCamera(-10,10,7,-7,.01,250);c.position.set(12,8,14);return c;});
const controls=panes.map((p,i)=>{const c=new OrbitControls(cameras[i],p);c.enableDamping=false;c.minZoom=.2;c.maxZoom=50;return c;});
let synchronizing=false;
function synchronize(from){if(synchronizing)return;synchronizing=true;const to=1-from,a=cameras[from],b=cameras[to];b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.up.copy(a.up);b.zoom=a.zoom;controls[to].target.copy(controls[from].target);b.updateProjectionMatrix();controls[to].update();synchronizing=false;document.querySelector('main').dataset.synchronized='true';}
controls.forEach((c,i)=>c.addEventListener('change',()=>synchronize(i)));

const assets=[{url:'/reference-only/discus-msfs/imported-reference-preview.glb',status:'#reference-status',label:'Imported reference'},{url:'/aircraft/discus2c-rebuild/discus2c-rebuilt.glb',status:'#rebuilt-status',label:'NURBS rebuild'}];
const models=[null,null],originals=new Map(),centre=new T.Vector3();
const clay=new T.MeshPhysicalMaterial({color:0xc6cdd1,roughness:.22,metalness:0,clearcoat:.20,clearcoatRoughness:.12});
const dark=new T.MeshStandardMaterial({color:0x35434b,roughness:.85});
const glazing=new T.MeshPhysicalMaterial({color:0xe6eff3,transmission:.96,ior:1.47,thickness:.002,roughness:.06,metalness:0});
const wire=new T.MeshBasicMaterial({color:0xb0d9e8,wireframe:true});
const stripes=zebraMaterial(...renderers);
let selectedView='whole',surface='neutral',canopies=true,loading=false,revision='',viewHeight=12.5,viewWidth=18;
const status=document.querySelector('#status'),progress=document.querySelector('#progress'),error=document.querySelector('#error');
function isCanopy(o){return o.userData.reference_role==='canopy'||/CANOPY.*GLASS.*CLEAR|Canopy.*acrylic.*surface/i.test(o.name);}
function isSkin(o){return o.userData.reference_role==='skin'||o.userData.modelling_revision==='nurbs-faired'||/fuselage|wing|aileron|fin.*loft|rudder.*heel/i.test(o.name);}
function appearance(){for(const model of models){if(!model)continue;model.traverse(o=>{if(!o.isMesh)return;const glass=isCanopy(o);if(glass){o.visible=canopies;o.material=surface==='wire'?wire:glazing;return;}const skin=isSkin(o),soft=/tyre|tire|coushin|cushion|padding|harness|seat|rubber/i.test(o.name);o.material=surface==='wire'?wire:surface==='zebra'&&skin?stripes:skin&&!soft?clay:dark;});}}
function native(x,y,z){return new T.Vector3(x,z,-y).sub(centre);}
function resize(){const rects=panes.map(p=>p.getBoundingClientRect());const aspect=Math.min(...rects.map(r=>r.width/r.height));const height=Math.max(viewHeight,viewWidth/aspect);cameras.forEach((camera,i)=>{renderers[i].setSize(rects[i].width,rects[i].height,false);const a=rects[i].width/rects[i].height;camera.left=-height*a/2;camera.right=height*a/2;camera.top=height/2;camera.bottom=-height/2;camera.updateProjectionMatrix();});}
function view(name){selectedView=name;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));let eye=new T.Vector3(12,8,14),target=new T.Vector3(),up=new T.Vector3(0,1,0);viewHeight=12.5;viewWidth=18;
 if(name==='fuselage'){eye=native(2.9,-3,1.65);target=native(0,-.15,.08);viewHeight=2.65;viewWidth=3.6;}
 if(name==='wings'){eye=native(7.5,-3.5,3);target=native(4.4,.36,.54);viewHeight=4.2;viewWidth=10;}
 if(name==='tail'){eye=native(2.6,6.1,2);target=native(0,4,.60);viewHeight=2.4;viewWidth=3;}
 if(name==='top'){eye.set(0,25,0);up.set(0,0,-1);viewHeight=12.7;viewWidth=19;}
 if(name==='side'){eye.set(24,0,0);viewHeight=5.2;viewWidth=7.6;}
 if(name==='front'){eye.set(0,0,24);viewHeight=12.7;viewWidth=19;}
 synchronizing=true;cameras.forEach((c,i)=>{c.up.copy(up);c.position.copy(eye);c.zoom=1;controls[i].target.copy(target);controls[i].update();});synchronizing=false;resize();document.querySelector('main').dataset.synchronized='true';}
function dispose(model){model.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();const m=originals.get(o);for(const material of Array.isArray(m)?m:[m])material?.dispose();originals.delete(o);});}
async function load(keepView=false){if(loading)return;loading=true;error.style.display='none';status.textContent='Loading both models…';progress.style.width='4%';
 try{const loads=await Promise.all(assets.map(a=>new GLTFLoader().loadAsync(`${a.url}?compare=${Date.now()}`)));const next=loads.map(g=>g.scene),bounds=next.map(m=>new T.Box3().setFromObject(m));
 // One shared reference-space translation. Neither model is scaled or centered independently.
 const anchor=bounds[0].getCenter(new T.Vector3());centre.copy(anchor);
 next.forEach((model,i)=>{if(models[i]){scenes[i].remove(models[i]);dispose(models[i]);}model.position.sub(anchor);model.traverse(o=>{if(o.isMesh)originals.set(o,o.material);});scenes[i].add(model);models[i]=model;const size=bounds[i].getSize(new T.Vector3());document.querySelector(assets[i].status).textContent=`${i===0?'Imported geometry':'NURBS exterior'} · ${size.x.toFixed(2)} m span`;});appearance();if(!keepView)view(selectedView);status.textContent='Linked cameras · Equal scale · Identical lighting';document.querySelector('main').dataset.loaded='true';progress.style.width='100%';setTimeout(()=>progress.style.width='0',800);
 }catch(e){status.textContent='Comparison could not be loaded';error.style.display='block';error.textContent=e.message;document.querySelector('main').dataset.loaded='false';}finally{loading=false;}}
document.querySelector('#views').addEventListener('click',e=>{if(e.target.dataset.view)view(e.target.dataset.view);});
document.querySelector('#surface').addEventListener('change',e=>{surface=e.target.value;appearance();});
document.querySelector('#canopy').addEventListener('click',e=>{canopies=!canopies;e.currentTarget.textContent=`Canopies ${canopies?'on':'off'}`;e.currentTarget.setAttribute('aria-pressed',String(canopies));appearance();});
document.querySelector('#reload').addEventListener('click',()=>load(true));
addEventListener('resize',resize);resize();
renderers.forEach((renderer,i)=>renderer.setAnimationLoop(()=>renderer.render(scenes[i],cameras[i])));
await load();
async function checkRevision(){try{const response=await fetch(assets[1].url,{method:'HEAD',cache:'no-store'});if(!response.ok)return;const stamp=[response.headers.get('last-modified'),response.headers.get('content-length')].join(':');if(revision&&revision!==stamp)await load(true);revision=stamp;}catch{}}
await checkRevision();setInterval(checkRevision,4000);
