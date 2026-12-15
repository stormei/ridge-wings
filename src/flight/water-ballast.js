import * as T from 'three';
import {loadBallastLoading,saveBallastLoading} from './ballast-settings.js';
import {bendAt} from '../aircraft/wing-flex.js';
import {createWaterSprayMaterial} from '../scenery/water/water-spray-material.js';

const LB=2.20462262185;
// Imported LS8 model: four wing point masses, then the fin tank.
export class WaterBallast {
 constructor(){this.tanks=[0,0,0,0,0];this.flow=[0,0,0,0,0];this.open=false;}
 load(wing,tail){wing=T.MathUtils.clamp(wing,0,190);tail=T.MathUtils.clamp(tail,0,12);this.tanks=[wing*40/190,wing*55/190,wing*55/190,wing*40/190,tail];this.open=false;this.flow.fill(0);}
 step(dt,set){for(let i=0;i<5;i++){const amount=this.open?Math.min(this.tanks[i],dt*(i===4?.05:.25)):0;this.tanks[i]-=amount;this.flow[i]=dt>0?amount/dt:0;set(`inertia/pointmass-weight-lbs[${i+5}]`,this.tanks[i]*LB);}set('fcs/water-ballast-valve-cmd',this.open?1:0);if(this.total<1e-6)this.open=false;}
 get total(){return this.tanks.reduce((a,b)=>a+b,0);}
}

export function createBallastSystem({scene,aircraft,canvas,enabled,keyboard=true,get,set,getFlex=()=>null,sunlight=null}){
 const state=new WaterBallast();let selectedWing=0,selectedTail=0,dryMass=353,handle=null,handleBase=null,lever=0,active=false,sourceModel=null;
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
 const ray=new T.Raycaster(),mouse=new T.Vector2();let viewCamera=null,inCockpit=false,downX=0,downY=0;
 function hits(e){if(!active||!inCockpit||!handle||!viewCamera)return false;const r=canvas.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(mouse,viewCamera);ray.layers.set(1);return ray.intersectObject(handle,true).length>0;}
 const down=e=>{downX=e.clientX;downY=e.clientY;},up=e=>{if(e.button===0&&Math.hypot(e.clientX-downX,e.clientY-downY)<6&&hits(e))toggle();};
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointerup',up);
 toolbar.querySelector('[data-dump]').onclick=handleButton.onclick=toggle;
 const key=e=>{if(!enabled||!keyboard||e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)||e.target?.isContentEditable)return;if(e.key.toLowerCase()==='b'&&!e.repeat&&!panel.open){e.preventDefault();toggle();}};addEventListener('keydown',key);
 for(const element of [panel,toolbar,handleButton])for(const type of ['pointerdown','pointerup','wheel'])element.addEventListener(type,e=>e.stopPropagation());
 for(const type of ['keydown','keyup'])panel.addEventListener(type,e=>e.stopPropagation());
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();panel.close();}});

 // World-space droplets, not a trail attached to the aircraft. Fixed pool,
 // aerodynamic drag and gravity; soft coverage avoids square point sprites.
 const count=4000,positions=new Float32Array(count*3),sizes=new Float32Array(count),opacity=new Float32Array(count),velocities=new Float32Array(count*3),mist=new Float32Array(count),particles=Array.from({length:count},()=>({p:new T.Vector3(),v:new T.Vector3(),age:9,life:1,drag:2}));
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3));geometry.setAttribute('aSize',new T.BufferAttribute(sizes,1));geometry.setAttribute('aOpacity',new T.BufferAttribute(opacity,1));
 geometry.setAttribute('aVelocity',new T.BufferAttribute(velocities,3));geometry.setAttribute('aMist',new T.BufferAttribute(mist,1));
 for(const attribute of Object.values(geometry.attributes))attribute.setUsage(T.DynamicDrawUsage);
 const material=createWaterSprayMaterial();const lastCamera=new T.Vector3(),cameraVelocity=new T.Vector3();let cameraReady=false;
 const spray=new T.Points(geometry,material);spray.name='LS8_WATER_SPRAY';spray.frustumCulled=false;spray.layers.set(1);scene.add(spray);let cursor=0;const credits=[0,0,0,0,0],point=new T.Vector3(),wind=new T.Vector3(),velocity=new T.Vector3(),outlet=new T.Vector3(),previousOutlets=Array.from({length:5},()=>new T.Vector3());let outletReady=false;
 // FlightGear model coordinates (nose -Z), transformed through its rotated,
 // CG-offset root, not directly through the aircraft's opposite forward axis.
 const outlets=[[-3.5,.12,.2],[-.6,-.02,.16],[.6,-.02,.16],[3.5,.12,.2],[0,-.3,4.5]];
 function resetSpray(){for(const p of particles)p.age=9;opacity.fill(0);credits.fill(0);outletReady=false;geometry.attributes.aOpacity.needsUpdate=true;}
 function sprayStep(dt){
  if(dt<=0)return;wind.set(get('atmosphere/wind-east-fps')*.3048,-get('atmosphere/wind-down-fps')*.3048,-get('atmosphere/wind-north-fps')*.3048);velocity.set(get('velocities/v-east-fps')*.3048,-get('velocities/v-down-fps')*.3048,-get('velocities/v-north-fps')*.3048);
  if(!sourceModel)return;sourceModel.updateWorldMatrix(true,false);
  const flex=getFlex();for(let j=0;j<4;j++)outlets[j][1]=(j===0||j===3?.12:-.02)+(flex?bendAt(outlets[j][0],flex.left,flex.right).height:0);
  for(let j=0;j<5;j++){outlet.set(...outlets[j]);sourceModel.localToWorld(outlet);if(!outletReady)previousOutlets[j].copy(outlet);credits[j]+=state.flow[j]*dt*1500;const births=Math.floor(credits[j]);credits[j]-=births;for(let n=0;n<births;n++){const p=particles[cursor++%count],f=(n+Math.random())/births;p.p.lerpVectors(previousOutlets[j],outlet,f);p.v.copy(velocity);p.v.y-=1.5;p.v.x+=(Math.random()-.5)*1.2;p.v.z+=(Math.random()-.5)*1.2;p.age=(1-f)*dt;p.p.addScaledVector(p.v,p.age);p.life=1.1+Math.random()*1.1;p.drag=1.5+Math.random()*2;}previousOutlets[j].copy(outlet);}outletReady=true;
  for(let i=0;i<count;i++){const p=particles[i];p.age+=dt;if(p.age>=p.life){opacity[i]=0;continue;}const drag=1-Math.exp(-dt*(p.drag+p.age));p.v.lerp(wind,drag);p.v.y-=9.81*dt;p.p.addScaledVector(p.v,dt);
   const breakup=T.MathUtils.smoothstep(p.age,.12,.85),variation=(p.drag-1.5)/2;
   // Small, high-drag droplets become mist sooner; larger drops retain momentum.
   mist[i]=breakup*(.4+.6*variation);sizes[i]=(.014+(1-variation)*.014)+breakup*p.age*(.035+.065*variation);
   opacity[i]=(.48-.22*mist[i])*Math.min(1,p.age*50)*Math.pow(1-p.age/p.life,1.4);
   p.p.toArray(positions,i*3);velocities[i*3]=p.v.x-cameraVelocity.x;velocities[i*3+1]=p.v.y-cameraVelocity.y;velocities[i*3+2]=p.v.z-cameraVelocity.z;
  }
  for(const key of ['position','aSize','aOpacity','aMist','aVelocity'])geometry.attributes[key].needsUpdate=true;
 }
 return {
  state,
  bind(model){if(!enabled)return;sourceModel=model;handle=new T.Group();handle.name='WATER_BALLAST_DUMP_HANDLE';handle.position.set(.29,-.12,-.65);handleBase=handle.position.clone();const mount=new T.Mesh(new T.BoxGeometry(.028,.018,.10),new T.MeshStandardMaterial({color:0x30383c,roughness:.7}));const grip=new T.Mesh(new T.CylinderGeometry(.014,.014,.045,16),new T.MeshStandardMaterial({color:0xeeeecc,roughness:.38}));grip.position.y=.025;handle.add(mount,grip);handle.traverse(o=>{o.layers.set(1);if(o.isMesh){o.receiveShadow=true;o.userData.foregroundCastsShadow=true;}});model.add(handle);},
  reset(){if(!enabled)return;const measured=get('inertia/weight-lbs')/LB-state.total;if(Number.isFinite(measured)&&measured>300)dryMass=measured;const available=Math.max(0,525-dryMass-selectedTail);state.load(Math.min(selectedWing,available),selectedTail);state.step(0,set);resetSpray();},
  step(dt){if(enabled)state.step(dt,set);},
  update(dt,camera,running,cockpit){if(!enabled)return;viewCamera=camera;inCockpit=cockpit;active=running&&!panel.open;toolbar.hidden=!(state.total>.001||state.open);toolbar.querySelector('[data-water]').textContent=`WATER ${state.total.toFixed(1)} L${state.open?' · DUMPING':''}`;const dump=toolbar.querySelector('[data-dump]');dump.textContent=state.open?`CLOSE DUMP${keyboard?' · B':''}`:`DUMP${keyboard?' · B':''}`;dump.disabled=!active||state.total<.001;
   lever=T.MathUtils.damp(lever,state.open?1:0,8,dt);if(handle){handle.position.copy(handleBase);handle.children[1].position.z=lever*.055;handle.updateWorldMatrix(true,true);}
   handleButton.hidden=true;if(handle&&cockpit&&active){handle.getWorldPosition(point);point.project(camera);if(point.z>-1&&point.z<1&&Math.abs(point.x)<.94&&Math.abs(point.y)<.9){const r=canvas.getBoundingClientRect();handleButton.hidden=false;handleButton.style.left=`${r.left+(point.x+1)*r.width/2}px`;handleButton.style.top=`${r.top+(1-point.y)*r.height/2}px`;handleButton.textContent=state.open?'CLOSE WATER':'DUMP WATER';}}
   if(cameraReady&&dt>0)cameraVelocity.subVectors(camera.position,lastCamera).divideScalar(dt).clampLength(0,150);else cameraVelocity.set(0,0,0);lastCamera.copy(camera.position);cameraReady=true;
   if(sunlight){material.uniforms.uSunDirection.value.subVectors(sunlight.position,sunlight.target.position).normalize();material.uniforms.uSunStrength.value=T.MathUtils.smoothstep(material.uniforms.uSunDirection.value.y,-.03,.15);}
   material.uniforms.uScale.value=canvas.height/(2*Math.tan(T.MathUtils.degToRad(camera.fov)/2));sprayStep(active?Math.min(dt,.05):0);canvas.dataset.ballast=JSON.stringify({litres:state.total,tanks:state.tanks,dumping:state.open});
  },
  get paused(){return panel.open;},
  dispose(){removeEventListener('keydown',key);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',up);panel.remove();setupButton.remove();toolbar.remove();handleButton.remove();spray.removeFromParent();geometry.dispose();material.dispose();handle?.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});handle?.removeFromParent();}
 };
}
