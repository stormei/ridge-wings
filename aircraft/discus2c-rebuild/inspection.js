import {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera.js';
import {Camera} from '@babylonjs/core/Cameras/camera.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {ImageProcessingConfiguration} from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {CreateLineSystem} from '@babylonjs/core/Meshes/Builders/linesBuilder.js';
import {loadAircraftAsset} from '../../src/aircraft/native-aircraft.js';
import {createInspectionRenderer,setInspectionLight} from '../inspection-renderer.js';
import {zebraMaterial} from './zebra.js';

const rebuilt='/aircraft/discus2c-rebuild/discus2c-rebuilt.glb';
const reference='/reference-only/discus-msfs/imported-reference-preview.glb';
const views={
 whole:[12.5,18,[12,8,14]],top:[12.7,19,[0,25,0]],side:[5.2,7.6,[24,0,0]],front:[12.7,19,[0,0,24]],
 fuselage:[2.65,3.6,[2.9,-3,1.65],[0,-.15,.08]],tail:[2.4,3,[2.6,6.1,2],[0,4,.60]],
 wings:[4.2,10,[7.5,-3.5,3],[4.4,.36,.54]],cockpit:[1.65,2.2,[.9,.3,.95],[0,-.72,-.02]]
};
function finish(scene,name,colour,roughness){
 const m=new PBRMaterial(name,scene);
 m.albedoColor=Color3.FromHexString(colour).toLinearSpace(true);
 m.roughness=roughness;m.metallic=0;
 return m;
}
function buildGrid(scene){
 const lines=[];
 for(let i=-15;i<=15;i+=.5)lines.push(
  [new Vector3(i,0,-15),new Vector3(i,0,15)],
  [new Vector3(-15,0,i),new Vector3(15,0,i)]);
 const mesh=CreateLineSystem('50 cm reference grid',{lines},scene);
 mesh.color=Color3.FromHexString('#526470');mesh.alpha=.3;mesh.setEnabled(false);
 return mesh;
}
async function createPane(parent,paired){
 const renderer=await createInspectionRenderer();
 const {scene,domElement:canvas}=renderer;
 parent.prepend(canvas);
 renderer.setClearColor(0x34434e);
 setInspectionLight(renderer,[4,8,6],2.4,1.3);
 const processing=scene.imageProcessingConfiguration;
 processing.toneMappingEnabled=true;
 processing.toneMappingType=ImageProcessingConfiguration.TONEMAPPING_ACES;
 processing.exposure=.64;
 const camera=scene.activeCamera=new ArcRotateCamera('Inspection',.85,1,20,new Vector3(),scene);
 camera.minZ=.01;camera.maxZ=250;camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
 camera.inertia=paired?0:.91;camera.lowerBetaLimit=.00001;
 camera.inputs.removeByType('ArcRotateCameraMouseWheelInput');
 camera.attachControl(canvas,true);
 const wire=finish(scene,'Wire',paired?'#b0d9e8':'#b3dbe9',1);
 wire.wireframe=wire.unlit=true;
 const stripes=zebraMaterial(scene);
 const clay=finish(scene,'Neutral skin','#c6cdd1',.22);
 clay.clearCoat.isEnabled=true;clay.clearCoat.intensity=.20;clay.clearCoat.roughness=.12;
 const dark=finish(scene,'Trim','#35434b',.85);
 const glazing=finish(scene,'Clear acrylic','#e6eff3',.06);
 glazing.alpha=.063;glazing.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHABLEND;
 glazing.useLinearAlphaFresnel=glazing.useSpecularOverAlpha=glazing.useRadianceOverAlpha=true;
 glazing.disableDepthWrite=true;
 const grid=paired?null:buildGrid(scene);
 let asset,parts=[];
 function appearance(surface,canopies){
  for(const {mesh,original,skin,glass,soft} of parts){
   mesh.isVisible=!glass||canopies;
   mesh.material=surface==='wire'?wire:surface==='zebra'&&skin&&!glass?stripes:
    !paired?original:glass?glazing:skin&&!soft?clay:dark;
  }
 }
 async function prepare(url){
  const next=await loadAircraftAsset(scene,url+'?revision='+Date.now(),{canopy:m=>/acrylic/i.test(m.name)});
  try{
   const plane=next.instantiate('Discus evaluation'),bounds=plane.bounds();
   const span=bounds.max.x-bounds.min.x;
   plane.root.setEnabled(false);
   return {next,plane,bounds,span};
  }catch(error){next.dispose();throw error;}
 }
 function install({next,plane,bounds},centre){
  asset?.dispose();asset=next;
  plane.root.position.copyFrom(centre).negateInPlace();
  plane.root.setEnabled(true);
  if(grid)grid.position.y=bounds.min.y-centre.y-.025;
  parts=plane.meshes.map(mesh=>{
   const data=mesh.metadata?.gltf?.extras??mesh.parent?.metadata?.gltf?.extras??{};
   const glass=data.reference_role==='canopy'||/acrylic/i.test(mesh.material?.name)||/CANOPY.*GLASS.*CLEAR|Canopy.*acrylic.*surface/i.test(mesh.name);
   const skin=data.reference_role==='skin'||data.modelling_revision==='nurbs-faired'||paired&&/fuselage|wing|aileron|fin.*loft|rudder.*heel/i.test(mesh.name);
   return {mesh,original:mesh.material,glass,skin,soft:/tyre|tire|coushin|cushion|padding|harness|seat|rubber/i.test(mesh.name)};
  });
 }
 renderer.setAnimationLoop(()=>scene.render());
 return {parent,renderer,camera,canvas,grid,appearance,prepare,install};
}

export async function startInspection(paired){
 const $=selector=>document.querySelector(selector);
 const urls=paired?[reference,rebuilt]:[rebuilt];
 const parents=paired?[$('#reference-pane'),$('#rebuilt-pane')]:[document.body];
 const panes=await Promise.all(parents.map(parent=>createPane(parent,paired)));
 const status=$('#status'),progress=$('#progress'),error=$('#error');
 let selected='whole',surface=paired?'neutral':'original',canopies=true,zoom=1,centre=new Vector3();
 let revision='',loading=false,closed=false;
 const appearance=()=>panes.forEach(p=>p.appearance(surface,canopies));
 function resize(){
  const sizes=panes.map(p=>paired?p.parent.getBoundingClientRect():{width:innerWidth,height:innerHeight});
  const [height,width]=views[selected];
  const h=Math.max(height,width/Math.min(...sizes.map(s=>s.width/s.height)))/zoom/2;
  panes.forEach(({renderer,camera},i)=>{
   const size=sizes[i],w=h*size.width/size.height;
   renderer.setSize(size.width,size.height,!paired);
   camera.orthoTop=h;camera.orthoBottom=-h;camera.orthoLeft=-w;camera.orthoRight=w;
   camera.panningSensibility=size.height/(2*h);
  });
 }
 function view(name){
  selected=name;zoom=1;
  document.querySelectorAll('[data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view===name));
  const [,,eye,anchor]=views[name];
  const at=([x,y,z])=>new Vector3(x,z,-y).subtract(centre);
  for(const {camera} of panes){
   camera.inertialAlphaOffset=camera.inertialBetaOffset=camera.inertialPanningX=camera.inertialPanningY=0;
   camera.setTarget(anchor?at(anchor):new Vector3());
   camera.setPosition(anchor?at(eye):Vector3.FromArray(eye));
   if(name==='top'){camera.alpha=Math.PI/2;camera.beta=.00001;}
  }
  resize();
  if(paired)$('main').dataset.synchronized='true';
 }
 for(const pane of panes){
  pane.canvas.addEventListener('wheel',e=>{
   e.preventDefault();zoom=Math.max(paired?.2:.35,Math.min(paired?50:35,zoom*Math.exp(-e.deltaY*.0012)));resize();
  },{passive:false});
  if(paired)pane.camera.onAfterCheckInputsObservable.add(()=>{
   if(!pane.canvas.matches(':hover')&&!pane.canvas.matches(':active'))return;
   const from=pane.camera,to=panes.find(p=>p!==pane).camera;
   to.target.copyFrom(from.target);to.alpha=from.alpha;to.beta=from.beta;to.radius=from.radius;
  });
 }
 async function load(keepView=false){
  if(loading||closed)return;
  loading=true;error.style.display='none';progress.style.width='4%';
  status.textContent=paired?'Loading both models…':'Loading latest model…';
  try{
   const loads=await Promise.allSettled(panes.map((pane,i)=>pane.prepare(urls[i])));
   const failed=loads.find(r=>r.status==='rejected');
   if(failed||closed){
    for(const item of loads)if(item.status==='fulfilled')item.value.next.dispose();
    if(failed)throw failed.reason;
    return;
   }
   // One reference-space translation for both assets, with native scales.
   const {bounds,span}=loads[0].value;
   centre=Vector3.Center(bounds.min,bounds.max);
   panes.forEach((pane,i)=>{
    pane.install(loads[i].value,centre);
    if(paired)$(i?'#rebuilt-status':'#reference-status').textContent=(i?'NURBS exterior':'Imported geometry')+' · '+loads[i].value.span.toFixed(2)+' m span';
   });
   appearance();if(!keepView)view(selected);
   status.textContent=paired?'Linked cameras · Equal scale · Identical lighting':'Latest NURBS model · '+span.toFixed(2)+' m span';
   progress.style.width='100%';setTimeout(()=>progress.style.width='0',800);
   if(paired)$('main').dataset.loaded='true';
   else window.__modelEvaluation={loaded:true,model:rebuilt,span,revision:'NURBS-faired'};
  }catch(e){
   status.textContent=paired?'Comparison could not be loaded':'Model could not be loaded';
   error.style.display='block';error.textContent=e.message;
   if(paired)$('main').dataset.loaded='false';else window.__modelEvaluation={loaded:false,error:e.message};
  }finally{loading=false;}
 }
 $('#views').onclick=e=>{if(e.target.dataset.view)view(e.target.dataset.view);};
 $('#surface').onchange=e=>{surface=e.target.value;appearance();};
 $('#canopy').onclick=e=>{
  canopies=!canopies;e.currentTarget.textContent=(paired?'Canopies ':'Canopy ')+(canopies?'on':'off');
  e.currentTarget.setAttribute('aria-pressed',String(canopies));appearance();
 };
 if(!paired)$('#grid').onclick=e=>{
  const {grid}=panes[0];grid.setEnabled(!grid.isEnabled());e.currentTarget.textContent=grid.isEnabled()?'Grid on':'Grid off';
  e.currentTarget.setAttribute('aria-pressed',String(grid.isEnabled()));
 };
 $('#reload').onclick=()=>load(true);
 addEventListener('resize',resize);resize();
 async function checkRevision(){
  try{
   const response=await fetch(rebuilt,{method:'HEAD',cache:'no-store'});if(!response.ok)return;
   const stamp=[response.headers.get('last-modified'),response.headers.get('content-length')].join(':');
   if(revision&&stamp!==revision)await load(true);revision=stamp;
  }catch{}
 }
 await load();await checkRevision();
 const interval=setInterval(checkRevision,4000);
 addEventListener('pagehide',()=>{closed=true;clearInterval(interval);},{once:true});
}
