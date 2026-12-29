import {Vector3,Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp,SmoothStep} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {linearSwatch} from '../rendering/clouds/sky-colour.js';
import {createCockpitPicker} from './instruments/cockpit-picking.js';
import {loadBallastLoading,saveBallastLoading} from './ballast-settings.js';
import {bendAt} from '../aircraft/wing-bending.js';
import {createWaterSpray} from '../scenery/water/water-spray-material.js';

const LB=2.20462262185;
// Imported LS8 model: four wing point masses, then the fin tank.
export class WaterBallast {
 constructor(){this.tanks=[0,0,0,0,0];this.flow=[0,0,0,0,0];this.open=false;}
 load(wing,tail){wing=Clamp(wing,0,190);tail=Clamp(tail,0,12);this.tanks=[wing*40/190,wing*55/190,wing*55/190,wing*40/190,tail];this.open=false;this.flow.fill(0);}
 step(dt,set){for(let i=0;i<5;i++){const amount=this.open?Math.min(this.tanks[i],dt*(i===4?.05:.25)):0;this.tanks[i]-=amount;this.flow[i]=dt>0?amount/dt:0;set(`inertia/pointmass-weight-lbs[${i+5}]`,this.tanks[i]*LB);}set('fcs/water-ballast-valve-cmd',this.open?1:0);if(this.total<1e-6)this.open=false;}
 get total(){return this.tanks.reduce((a,b)=>a+b,0);}
}

function aircraftVisible(model){
 for(let p=model;p;p=p.parent)if(!p.visible)return false;
 return true;
}

export function createBallastSystem({renderer,canvas,enabled,keyboard=true,get,set,getFlex=()=>null,sunlight=null}){
 const state=new WaterBallast();let selectedWing=0,selectedTail=0,dryMass=353,handle=null,grip=null,lever=0,active=false,sourceModel=null;
 ({wing:selectedWing,tail:selectedTail}=loadBallastLoading());
 const panel=document.createElement('dialog');panel.className='ballast-setup';
 panel.innerHTML=`<header><h2>LS8 · Glider setup</h2><button data-close aria-label="Close glider setup">×</button></header><p>Water ballast increases wing loading. Use less in weak lift.</p><label>Wing water <output data-wing-value>0 L</output><input data-wing type="range" min="0" max="190" step="1" value="0"></label><label>Tail water <output data-tail-value>0 L</output><input data-tail type="range" min="0" max="12" step="0.1" value="0"></label><p data-mass></p><p class="ballast-note">Symmetric wing loading. Tail water changes CG; this setup is a simulator approximation, not a real-aircraft loading chart. Maximum simulated launch mass: 525 kg.</p><p data-message role="status"></p><button data-save>Save for next launch / reset</button>`;
 document.body.append(panel);
 const toolbar=document.createElement('div');toolbar.className='ballast-toolbar';toolbar.hidden=true;toolbar.innerHTML='<span data-water>WATER 0.0 L</span><button data-dump title="Open/close water dump valve · B">DUMP · B</button>';(document.querySelector('#flight-telemetry')||document.body).append(toolbar);
 const setupButton=document.createElement('button');setupButton.type='button';setupButton.textContent='Aircraft loading';setupButton.hidden=!enabled;document.querySelector('.weather-actions')?.prepend(setupButton);
 const handleButton=document.createElement('button');handleButton.className='ballast-handle-label';handleButton.hidden=true;handleButton.title='Water ballast dump · Click or press B to open/close';document.body.append(handleButton);
 const wing=panel.querySelector('[data-wing]'),tail=panel.querySelector('[data-tail]'),message=panel.querySelector('[data-message]');
 function refresh(){const mass=dryMass+Number(wing.value)+Number(tail.value);panel.querySelector('[data-wing-value]').textContent=`${wing.value} L`;panel.querySelector('[data-tail-value]').textContent=`${tail.value} L`;panel.querySelector('[data-mass]').textContent=`Launch mass: ${mass.toFixed(1)} / 525 kg`;panel.querySelector('[data-save]').disabled=mass>525;message.textContent=mass>525?'Reduce water to stay below the launch weight limit.':'';}
 wing.oninput=tail.oninput=refresh;
 setupButton.onclick=()=>{wing.value=selectedWing;tail.value=selectedTail;refresh();panel.showModal();};panel.querySelector('[data-close]').onclick=()=>panel.close();
 panel.querySelector('[data-save]').onclick=()=>{try{const loading=saveBallastLoading({wing:Number(wing.value),tail:Number(tail.value)});selectedWing=loading.wing;selectedTail=loading.tail;panel.close();}catch{message.textContent='Could not save loading. Browser storage is unavailable.';}};
 function toggle(){if(active&&state.total>0)state.open=!state.open;}
 const picker=createCockpitPicker(),pose=Matrix.Identity(),light=new Vector3();
 let viewCamera=null,inCockpit=false,downX=0,downY=0;
 function hits(e){
  if(!active||!inCockpit||!handle||!viewCamera)return false;
  const ray=picker.aim(e,canvas.getBoundingClientRect(),viewCamera);
  return !!ray&&handle.getChildMeshes().some(mesh=>ray.intersectsMesh(mesh,true).hit);
 }
 const down=e=>{downX=e.clientX;downY=e.clientY;},up=e=>{if(e.button===0&&Math.hypot(e.clientX-downX,e.clientY-downY)<6&&hits(e))toggle();};
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointerup',up);
 toolbar.querySelector('[data-dump]').onclick=handleButton.onclick=toggle;
 const key=e=>{if(!enabled||!keyboard||e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)||e.target?.isContentEditable)return;if(e.key.toLowerCase()==='b'&&!e.repeat&&!panel.open){e.preventDefault();toggle();}};addEventListener('keydown',key);
 for(const element of [panel,toolbar,handleButton])for(const type of ['pointerdown','pointerup','wheel'])element.addEventListener(type,e=>e.stopPropagation());
 for(const type of ['keydown','keyup'])panel.addEventListener(type,e=>e.stopPropagation());
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();panel.close();}});

 // World-space droplets, not a trail attached to the aircraft. Fixed pool,
 // aerodynamic drag and gravity; soft coverage avoids square point sprites.
 const count=4000,particles=enabled?Array.from({length:count},()=>({p:new Vector3(),v:new Vector3(),age:9,life:1,drag:2})):[];
 const spray=enabled?createWaterSpray(renderer.scene,count):null;
 const lastCamera=new Vector3(),cameraVelocity=new Vector3();
 let cameraReady=false,cursor=0,outletReady=false;
 const credits=[0,0,0,0,0],point=new Vector3(),wind=new Vector3(),velocity=new Vector3(),outlet=new Vector3();
 const previousOutlets=Array.from({length:5},()=>new Vector3());
 // FlightGear model coordinates (nose -Z), transformed through its rotated,
 // CG-offset root, not directly through the aircraft's opposite forward axis.
 const outlets=[[-3.5,.12,.2],[-.6,-.02,.16],[.6,-.02,.16],[3.5,.12,.2],[0,-.3,4.5]];
 function resetSpray(){for(const p of particles)p.age=9;credits.fill(0);outletReady=cameraReady=false;spray.submit();}
 function sprayStep(dt){
  if(dt<=0)return;wind.set(get('atmosphere/wind-east-fps')*.3048,-get('atmosphere/wind-down-fps')*.3048,-get('atmosphere/wind-north-fps')*.3048);velocity.set(get('velocities/v-east-fps')*.3048,-get('velocities/v-down-fps')*.3048,-get('velocities/v-north-fps')*.3048);
  if(!sourceModel)return;sourceModel.updateWorldMatrix(true,false);
  Matrix.FromArrayToRef(sourceModel.matrixWorld.elements,0,pose);
  const flex=getFlex();for(let j=0;j<4;j++)outlets[j][1]=(j===0||j===3?.12:-.02)+(flex?bendAt(outlets[j][0],flex.left,flex.right).height:0);
  for(let j=0;j<5;j++){outlet.set(...outlets[j]);Vector3.TransformCoordinatesToRef(outlet,pose,outlet);if(!outletReady)previousOutlets[j].copyFrom(outlet);credits[j]+=state.flow[j]*dt*1500;const births=Math.floor(credits[j]);credits[j]-=births;for(let n=0;n<births;n++){const p=particles[cursor++%count],f=(n+Math.random())/births;Vector3.LerpToRef(previousOutlets[j],outlet,f,p.p);p.v.copyFrom(velocity);p.v.y-=1.5;p.v.x+=(Math.random()-.5)*1.2;p.v.z+=(Math.random()-.5)*1.2;p.age=(1-f)*dt;p.v.scaleAndAddToRef(p.age,p.p);p.life=1.1+Math.random()*1.1;p.drag=1.5+Math.random()*2;}previousOutlets[j].copyFrom(outlet);}outletReady=true;
  for(let i=0;i<count;i++){const p=particles[i];p.age+=dt;if(p.age>=p.life){continue;}const drag=1-Math.exp(-dt*(p.drag+p.age));Vector3.LerpToRef(p.v,wind,drag,p.v);p.v.y-=9.81*dt;p.v.scaleAndAddToRef(dt,p.p);
   const breakup=SmoothStep(0,1,(p.age-.12)/.73),variation=(p.drag-1.5)/2;
   // Small, high-drag droplets become mist sooner; larger drops retain momentum.
   const mist=breakup*(.4+.6*variation);const size=(.014+(1-variation)*.014)+breakup*p.age*(.035+.065*variation);
   const opacity=(.48-.22*mist)*Math.min(1,p.age*50)*Math.pow(1-p.age/p.life,1.4);
   spray.append(p.p,p.v,cameraVelocity,size,mist,opacity);
  }
  if(sunlight){
   sunlight.position.subtractToRef(sunlight.target.position,light);
   light.normalize();
   spray.submit(light,SmoothStep(0,1,(light.y+.03)/.18));
  }else spray.submit();
 }
 return {
  state,
  bind(model){
   if(!enabled)return;
   handle?.dispose(false,true);
   sourceModel=model;
   const {scene}=renderer;
   handle=new TransformNode('WATER_BALLAST_DUMP_HANDLE',scene);
   handle.rotationQuaternion=Quaternion.Identity();
   const mount=CreateBox('Ballast mount',{width:.028,height:.018,depth:.10},scene);
   grip=CreateCylinder('Ballast grip',{diameter:.028,height:.045,tessellation:16},scene);
   grip.position.y=.025;
   for(const mesh of [mount,grip]){
    mesh.parent=handle;
    mesh.receiveShadows=true;
    const material=mesh.material=new PBRMaterial(mesh.name,scene);
    material.imageProcessingConfiguration=renderer.materials.processing;
    material.albedoColor=linearSwatch(mesh===grip?0xeeeecc:0x30383c);
    material.roughness=mesh===grip?.38:.7;
    material.metallic=0;
   }
  },
  reset(){if(!enabled)return;const measured=get('inertia/weight-lbs')/LB-state.total;if(Number.isFinite(measured)&&measured>300)dryMass=measured;const available=Math.max(0,525-dryMass-selectedTail);state.load(Math.min(selectedWing,available),selectedTail);state.step(0,set);resetSpray();},
  step(dt){if(enabled)state.step(dt,set);},
  update(dt,camera,running,cockpit){if(!enabled)return;viewCamera=camera;inCockpit=cockpit;active=running&&!panel.open;toolbar.hidden=!(state.total>.001||state.open);toolbar.querySelector('[data-water]').textContent=`WATER ${state.total.toFixed(1)} L${state.open?' · DUMPING':''}`;const dump=toolbar.querySelector('[data-dump]');dump.textContent=state.open?`CLOSE DUMP${keyboard?' · B':''}`:`DUMP${keyboard?' · B':''}`;dump.disabled=!active||state.total<.001;
   lever+=((state.open?1:0)-lever)*(1-Math.exp(-8*dt));
   handleButton.hidden=true;
   if(handle){
    sourceModel.updateWorldMatrix(true,false);
    Matrix.FromArrayToRef(sourceModel.matrixWorld.elements,0,pose);
    pose.decompose(handle.scaling,handle.rotationQuaternion);
    Vector3.TransformCoordinatesFromFloatsToRef(.29,-.12,-.65,pose,handle.position);
    grip.position.z=lever*.055;
    handle.setEnabled(aircraftVisible(sourceModel));
    handle.computeWorldMatrix(true);
    for(const mesh of handle.getChildMeshes())mesh.computeWorldMatrix(true);
   }
   if(handle&&cockpit&&active){
    point.set(.29,-.12,-.65);
    if(picker.project(sourceModel,camera,point)&&Math.abs(point.x)<.94&&Math.abs(point.y)<.9){const r=canvas.getBoundingClientRect();handleButton.hidden=false;handleButton.style.left=`${r.left+(point.x+1)*r.width/2}px`;handleButton.style.top=`${r.top+(1-point.y)*r.height/2}px`;handleButton.textContent=state.open?'CLOSE WATER':'DUMP WATER';}}
   const {x,y,z}=camera.position;
   if(cameraReady&&dt>0){
    cameraVelocity.set(x-lastCamera.x,y-lastCamera.y,z-lastCamera.z).scaleInPlace(1/dt);
    if(cameraVelocity.length()>150)cameraVelocity.normalize().scaleInPlace(150);
   }else cameraVelocity.set(0,0,0);
   lastCamera.set(x,y,z);cameraReady=true;
   sprayStep(active?Math.min(dt,.05):0);canvas.dataset.ballast=JSON.stringify({litres:state.total,tanks:state.tanks,dumping:state.open});
  },
  get paused(){return panel.open;},
  dispose(){removeEventListener('keydown',key);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',up);panel.remove();setupButton.remove();toolbar.remove();handleButton.remove();spray?.dispose();handle?.dispose(false,true);}
 };
}
