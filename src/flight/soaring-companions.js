import {bindDiscusGear} from '../aircraft/discus/discus2b-systems.js';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createWingFlex} from '../aircraft/wing-flex.js';

export const CALLSIGNS=['LIMA 1','LIMA 2','LIMA 3','LIMA 4','LIMA 5'];
const clamp=THREE.MathUtils.clamp;
export const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export function selectThermal(position,thermals,ground,skip=null){
 return thermals.filter(t=>t.id!==skip&&t.base>ground(t.x,t.z)+350&&t.base>position.y+120)
  .sort((a,b)=>(Math.hypot(a.x-position.x,a.z-position.z)/a.strength)-(Math.hypot(b.x-position.x,b.z-position.z)/b.strength))[0]??null;
}
// A lightweight, coordinated-turn soaring autopilot, not five additional WASM
// FDMs. Net climb comes from the SAME lift field as the player's aircraft.
export function advanceCompanion(p,dt,{thermal,lift,ground,wind}){
 const radius=thermal?clamp(thermal.radius*.23,110,230):180;
 let desired=p.heading;p.mode='SEARCHING';
 if(thermal){const dx=thermal.x-p.position.x,dz=thermal.z-p.position.z,d=Math.hypot(dx,dz),bearing=Math.atan2(dx,-dz);
  p.circling=d<radius*1.7||(p.circling&&d<radius*2.8);
  desired=p.circling?bearing-Math.PI/2+Math.atan((d-radius)/radius):bearing;
  p.mode=p.circling?'CIRCLING':'SEEKING LIFT';
 }else {p.circling=false;desired+=.025*dt;}
 const speed=p.circling?23:28,maxTurn=9.80665*Math.tan(.62)/speed;
 const turn=clamp(angleDelta(desired,p.heading)*.75,-maxTurn,maxTurn);
 p.heading+=turn*dt;p.bank+= (Math.atan(speed*turn/9.80665)-p.bank)*(1-Math.exp(-dt*3));
 const sink=.6+Math.pow((speed-25)/16,2)+.4*Math.abs(p.bank);
 p.vario+=(lift(p.position)-sink-p.vario)*(1-Math.exp(-dt*1.8));
 const aheadX=p.position.x+Math.sin(p.heading)*speed*10,aheadZ=p.position.z-Math.cos(p.heading)*speed*10;
 const floor=Math.max(ground(p.position.x,p.position.z),ground(aheadX,aheadZ))+130;
 let vertical=p.vario;
 if(p.position.y<floor){vertical=Math.max(vertical,clamp((floor-p.position.y)*.15,0,7));p.mode='TERRAIN CLEARANCE';}
 p.position.x+=(Math.sin(p.heading)*speed+wind.x)*dt;p.position.z+=(-Math.cos(p.heading)*speed+wind.z)*dt;
 p.position.y=Math.max(ground(p.position.x,p.position.z)+55,p.position.y+vertical*dt);
 p.pitch=Math.atan2(vertical,speed);return p;
}

export function createSoaringCompanions({scene,environment,ground,canvas}){
 const group=new THREE.Group();group.name='AI_SOARING_COMPANIONS';group.visible=false;scene.add(group);
 let template=null,source=null,loading=null,active=false,disposed=false,scan=0,thermals=[];
 const pilots=[],projected=new THREE.Vector3(),view=new THREE.Vector3(),wind=new THREE.Vector3();
 const badge=document.createElement('div');badge.className='companions-badge';badge.hidden=true;badge.textContent='5 AI Discus gliders · Follow circling pilots to lift';document.body.append(badge);
 async function load(){if(template)return;if(loading)return loading;
  loading=(async()=>{const gltf=await new GLTFLoader().loadAsync('/models/discus-2b/discus-2b-lod2.glb');source=gltf.scene;if(disposed){releaseSource();return;}
   template=source.clone(true);
   bindDiscusGear(template).setGear(0);
   template.updateMatrixWorld(true);
   const size=new THREE.Box3().setFromObject(template).getSize(new THREE.Vector3()),scale=15/size.x;
   const cg=template.getObjectByName('PHYSICS_CG')?.getWorldPosition(new THREE.Vector3())??new THREE.Vector3();
   template.scale.setScalar(scale);template.position.copy(cg.multiplyScalar(-scale));
  })().catch(error=>{loading=null;throw error});return loading;
 }
 function releaseSource(){if(!source)return;const geometries=new Set(),materials=new Set(),textures=new Set();source.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());source=null;}
 function clear(){for(const p of pilots){p.flex.dispose();p.label.remove();}pilots.length=0;group.clear();}
 function reset(position,heading){if(!active||!template)return;clear();scan=0;
  CALLSIGNS.forEach((callsign,i)=>{const mesh=new THREE.Group();mesh.add(template.clone(true));group.add(mesh);
   const forward=280+i*145,lateral=(i-2)*125;
   const pos=new THREE.Vector3(position.x+Math.sin(heading)*forward+Math.cos(heading)*lateral,position.y+50+i*45,position.z-Math.cos(heading)*forward+Math.sin(heading)*lateral);
   pos.y=Math.max(pos.y,ground(pos.x,pos.z)+220);
   const label=document.createElement('div');label.className='companion-label';label.hidden=true;document.body.append(label);
   pilots.push({callsign,position:pos,heading,bank:0,pitch:0,vario:0,circling:false,mode:'SEARCHING',target:null,departed:null,departedUntil:0,weakLiftTime:0,mesh,label,flex:createWingFlex(mesh.children[0])});
  });
 }
 return {load,
  getTraffic(){return active?pilots.map(p=>({x:p.position.x,y:p.position.y,z:p.position.z,callsign:p.callsign})):[];},
  getRadioReports:()=>pilots.filter(p=>p.mesh.visible&&group.visible).map(p=>({callsign:p.callsign,mode:p.mode,vario:p.vario})),
  start(position,heading){if(!template||disposed)return;active=true;group.visible=true;badge.hidden=false;reset(position,heading);},
  stop(){active=false;group.visible=false;badge.hidden=true;clear();canvas.dataset.companions='[]';},
  reset,
  update(dt,camera,player,windFrom,speedKts){if(!active)return;
   scan-=dt;if(scan<=0){scan=1;for(const p of pilots){thermals=environment.getThermals(p.position);p.departedUntil-=1;const old=thermals.find(t=>t.id===p.target);
    p.weakLiftTime=p.circling&&p.vario<.2?p.weakLiftTime+1:0;
    if(old&&(p.position.y>old.base-150||p.weakLiftTime>35)){p.departed=old.id;p.departedUntil=90;p.target=null;p.circling=false;p.weakLiftTime=0;}
    if(!old||p.target===null){const offset=p.position.clone();offset.x+=(pilots.indexOf(p)-2)*180;const next=selectThermal(offset,thermals,ground,p.departedUntil>0?p.departed:null);p.target=next?.id??null;}
    p.currentThermal=thermals.find(t=>t.id===p.target);
   }}
   const toward=THREE.MathUtils.degToRad(windFrom+180);wind.set(Math.sin(toward)*speedKts*.514444,0,-Math.cos(toward)*speedKts*.514444);
   camera.updateMatrixWorld();const rect=canvas.getBoundingClientRect();
   for(const p of pilots){
    p.airSampleAge=(p.airSampleAge??0)-dt;
    if(environment.getAirMotion){if(!p.airSample||p.airSampleAge<=0){p.airSample=environment.getAirMotion(p.position);p.airSampleAge=.1;}wind.set(p.airSample.east,0,-p.airSample.north);}
    if(dt>0)advanceCompanion(p,dt,{thermal:p.currentThermal,lift:p.airSample?()=>p.airSample.up:environment.getThermalLift,ground,wind});
    p.mesh.position.copy(p.position);p.mesh.rotation.set(-p.pitch,Math.PI-p.heading,p.bank,'YXZ');
    p.flex.update(dt,{load:1/Math.max(.6,Math.cos(p.bank)),speed:p.circling?23:28,roll:p.bank});
    projected.copy(p.position);projected.y+=8;view.copy(projected).applyMatrix4(camera.matrixWorldInverse);projected.project(camera);
    const distance=p.position.distanceTo(player);let occluded=false;
    for(let f=.2;f<1;f+=.2){const x=THREE.MathUtils.lerp(camera.position.x,p.position.x,f),z=THREE.MathUtils.lerp(camera.position.z,p.position.z,f);if(ground(x,z)>THREE.MathUtils.lerp(camera.position.y,p.position.y,f)+10){occluded=true;break;}}
    p.label.hidden=occluded||view.z>=0||Math.abs(projected.x)>1||Math.abs(projected.y)>1||projected.z>1||distance>14000;
    p.label.style.left=`${rect.left+(projected.x+1)*rect.width/2}px`;p.label.style.top=`${rect.top+(1-projected.y)*rect.height/2}px`;
    p.label.textContent=`${p.callsign} · ${(distance/1000).toFixed(1)} km\n${p.mode} · ${p.vario>=0?'+':''}${p.vario.toFixed(1)} m/s`;
    p.label.classList.toggle('climbing',p.vario>.2&&p.mode==='CIRCLING');
   }
   canvas.dataset.companions=JSON.stringify(pilots.map(p=>({callsign:p.callsign,mode:p.mode,target:p.target,x:p.position.x,y:p.position.y,z:p.position.z,vario:p.vario})));
  },
  dispose(){disposed=true;active=false;clear();badge.remove();group.removeFromParent();releaseSource();}
 };
}
