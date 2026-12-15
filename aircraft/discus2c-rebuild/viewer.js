import {zebraMaterial} from './zebra.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createInspectionRenderer,setInspectionLight} from '../inspection-renderer.js';

const renderer=await createInspectionRenderer();
renderer.setSize(innerWidth,innerHeight);
document.body.prepend(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color('#34434e');
setInspectionLight(renderer,[4,8,6],2.4,1.3);
const camera=new T.OrthographicCamera(-10,10,7,-7,.01,250);camera.position.set(12,8,14);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.09;controls.minZoom=.35;controls.maxZoom=35;
const grid=new T.GridHelper(30,60,0x6d8794,0x526470);grid.material.transparent=true;grid.material.opacity=.3;grid.visible=false;scene.add(grid);
const modelURL='/aircraft/discus2c-rebuild/discus2c-rebuilt.glb';
const status=document.querySelector('#status'),progress=document.querySelector('#progress'),error=document.querySelector('#error');
let model=null,centre=new T.Vector3(),revision='',loading=false,selectedView='whole',surfaceMode='original',canopyVisible=true;
const originals=new Map();
const wire=new T.MeshBasicMaterial({color:0xb3dbe9,wireframe:true});
const stripes=zebraMaterial(renderer);
const isCanopy=o=>/Canopy.*acrylic.*surface/i.test(o.name);
const isSkin=o=>o.userData.modelling_revision==='nurbs-faired';
function applyAppearance(){if(!model)return;model.traverse(o=>{if(!o.isMesh)return;const original=originals.get(o);o.material=surfaceMode==='wire'?wire:surfaceMode==='zebra'&&isSkin(o)&&!isCanopy(o)?stripes:original;if(isCanopy(o))o.visible=canopyVisible;});}
function at(x,y,z){return new T.Vector3(x,z,-y).sub(centre);}
function view(name){selectedView=name;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));camera.up.set(0,1,0);let height=12.5,target=new T.Vector3(),eye=new T.Vector3(12,8,14);
 if(name==='fuselage'){height=2.65;target=at(0,-.15,.08);eye=at(2.9,-3,1.65);}
 if(name==='tail'){height=2.4;target=at(0,4,.60);eye=at(2.6,6.1,2);}
 if(name==='cockpit'){height=1.65;target=at(0,-.72,-.02);eye=at(.9,.3,.95);}
 if(name==='top'){height=12.7;target.set(0,0,0);eye.set(0,25,0);camera.up.set(0,0,-1);}
 if(name==='side'){height=5.2;target.set(0,0,0);eye.set(24,0,0);}
 if(name==='front'){height=12.7;target.set(0,0,0);eye.set(0,0,24);}
 camera.userData.viewHeight=height;camera.userData.viewWidth=({whole:18,fuselage:3.6,tail:3,cockpit:2.2,top:19,side:7.6,front:19})[name];camera.zoom=1;camera.position.copy(eye);controls.target.copy(target);resize();controls.update();}
function resize(){const aspect=innerWidth/innerHeight,h=Math.max(camera.userData.viewHeight||12.5,(camera.userData.viewWidth||18)/aspect);camera.left=-h*aspect/2;camera.right=h*aspect/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
function disposeModel(old){old.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();const materials=originals.get(o);for(const m of Array.isArray(materials)?materials:[materials])m?.dispose();originals.delete(o);});}
async function load(keepView=false){if(loading)return;loading=true;error.style.display='none';status.textContent='Loading latest model…';progress.style.width='2%';
 try{const gltf=await new GLTFLoader().loadAsync(`${modelURL}?revision=${Date.now()}`,e=>{if(e.total)progress.style.width=`${Math.min(96,e.loaded/e.total*96)}%`;});const next=gltf.scene;const bounds=new T.Box3().setFromObject(next),size=bounds.getSize(new T.Vector3());const nextCentre=bounds.getCenter(new T.Vector3());next.position.sub(nextCentre);
 if(model){scene.remove(model);disposeModel(model);}model=next;centre.copy(nextCentre);model.traverse(o=>{if(o.isMesh)originals.set(o,o.material);});scene.add(model);grid.position.y=bounds.min.y-nextCentre.y-.025;applyAppearance();status.textContent=`Latest NURBS model · ${size.x.toFixed(2)} m span`;progress.style.width='100%';setTimeout(()=>progress.style.width='0',900);if(!keepView)view(selectedView);window.__modelEvaluation={loaded:true,model:modelURL,span:size.x,revision:'NURBS-faired'};
 }catch(e){status.textContent='Model could not be loaded';error.style.display='block';error.textContent=e.message;window.__modelEvaluation={loaded:false,error:e.message};}finally{loading=false;}}
document.querySelector('#views').addEventListener('click',e=>{if(e.target.dataset.view)view(e.target.dataset.view);});
document.querySelector('#surface').addEventListener('change',e=>{surfaceMode=e.target.value;applyAppearance();});
document.querySelector('#canopy').addEventListener('click',e=>{canopyVisible=!canopyVisible;e.currentTarget.textContent=`Canopy ${canopyVisible?'on':'off'}`;e.currentTarget.setAttribute('aria-pressed',String(canopyVisible));applyAppearance();});
document.querySelector('#grid').addEventListener('click',e=>{grid.visible=!grid.visible;e.currentTarget.textContent=`Grid ${grid.visible?'on':'off'}`;e.currentTarget.setAttribute('aria-pressed',String(grid.visible));});
document.querySelector('#reload').addEventListener('click',()=>load(true));
addEventListener('resize',resize);renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
await load();
async function checkRevision(){try{const response=await fetch(modelURL,{method:'HEAD',cache:'no-store'});const stamp=[response.headers.get('last-modified'),response.headers.get('content-length')].join(':');if(revision&&stamp!==revision)await load(true);revision=stamp;}catch{}}
await checkRevision();setInterval(checkRevision,4000);
