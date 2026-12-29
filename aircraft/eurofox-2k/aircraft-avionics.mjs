import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {AircraftMap} from '../../src/aircraft/gltf-materials.js';
const RAD=Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const DEFAULT={airspeedKmh:0,altitudeM:0,verticalSpeedMps:0,pitchDeg:0,bankDeg:0,headingDeg:0,slipNormalized:0,engineRPM:0,oilPressureBar:0,oilTemperatureC:40,coolantTemperatureC:50,fuelPressureBar:0,fuelLitres:86,volts:12.5,qnhHpa:1013.25,groundSpeedMps:0,gpsValid:false,latitude:0,longitude:0,activeMHz:118,standbyMHz:121.5,transponderCode:'7000',transponderMode:'STBY'};
export function bindEurofoxAvionics(model,manifest,getNode,{canvasFactory}={}){
 const config=manifest.avionics;if(!config)return null;
 const delta=Quaternion.Identity(),rest=new Map(),listeners=new Set();
 const record=name=>{if(rest.has(name))return rest.get(name);const node=getNode(name);if(!node)throw Error('Missing avionics node '+name);const a=node.userData.axis_blender??[1,0,0];const r={node,p:node.position.clone(),q:node.quaternion.clone(),axis:new Vector3(a[0],a[2],-a[1]).normalize(),visible:node.visible};rest.set(name,r);return r;};
 const rotate=(name,degrees)=>{const r=record(name);Quaternion.RotationAxisToRef(r.axis,degrees*RAD,delta);r.q.multiplyToRef(delta,r.node.quaternion);};
 const slide=(name,m)=>{const r=record(name);r.axis.scaleAndAddToRef(m,r.node.position.copyFrom(r.p));};
 for(const d of config.instruments){if(d.node)record(d.node);if(d.short_node)record(d.short_node);}
 for(const k of ['throttle','choke','ignition'])record(config[k].node);
 const solid=record(config.propeller.solid_node).node,blur=record(config.propeller.blur_node).node;
 const initialMaterials=[],ownedMaterials=new Set(),ownedTextures=new Set(),displays=[];let disposed=false;
 const state={throttle:0,choke:0,ignition:0,masterOn:false,avionicsOn:false,radioOn:true,gpsOn:true,transponderOn:true,panelLight:1,propellerRPM:0,blurFraction:0,flightData:{...DEFAULT}};
 const makeCanvas=canvasFactory??((w,h)=>{if(typeof document==='undefined')return null;const c=document.createElement('canvas');c.width=w;c.height=h;return c;});
 // Material IDs survive batching. Each display receives its own canvas and texture.
 const byName=new Map(config.instruments.map(d=>[d.material,d]));
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;const original=Array.isArray(mesh.material)?mesh.material:[mesh.material];let changed=false;
  const list=original.map(mat=>{
   if(!mat)return mat;
   if(mesh.parent===blur||isBelow(mesh,blur)){const copy=mat.clone();ownedMaterials.add(copy);copy.transparent=true;copy.depthWrite=false;copy.opacity=0;changed=true;return copy;}
   const definition=[...byName].find(([name])=>mat.name.startsWith(name))?.[1];if(!definition)return mat;
   const image=mat.map?.image.data;if(!image)return mat;
   const w=image.width||512,h=image.height||512,canvas=makeCanvas(w,h);if(!canvas)return mat;
   const ctx=canvas.getContext('2d');if(!ctx)return mat;
   const texture=new AircraftMap(canvas,{name:mat.name,srgb:true,anisotropy:mat.map.anisotropy});ownedTextures.add(texture);
   const copy=mat.clone();copy.map=texture;if(copy.emissiveMap)copy.emissiveMap=texture;ownedMaterials.add(copy);changed=true;
   displays.push({definition,canvas,ctx,image,texture,material:copy});return copy;
  });
  if(changed){initialMaterials.push([mesh,mesh.material]);mesh.material=Array.isArray(mesh.material)?list:list[0];}
 });
 function isBelow(o,p){for(let n=o;n;n=n.parent)if(n===p)return true;return false;}
 const emit=(channel,value)=>{for(const fn of listeners)fn({channel,value});};
 let dirty=true,elapsed=0,customNavTexture=null;
 function needles(){
  const d=state.flightData;
  for(const g of config.instruments){
   if(!g.node)continue;
   if(g.id==='slip'){slide(g.node,clamp(d.slipNormalized,-1,1)*g.travel_m);continue;}
   let degrees;
   if(g.id==='altitude'){
    const feet=d.altitudeM/.3048;degrees=((feet%1000)+1000)%1000*.36;
    rotate(g.short_node,((feet%10000)+10000)%10000*.036);
   }else{
    const fraction=(clamp(d[g.channel],g.minimum,g.maximum)-g.minimum)/(g.maximum-g.minimum);
    degrees=g.angle_min_deg+fraction*g.sweep_deg-(g.rest_angle_deg??g.angle_min_deg);
   }
   rotate(g.node,degrees);
  }
  model.updateMatrixWorld(true);
 }
 function propeller(rpm){
  if(Number.isFinite(rpm))state.propellerRPM=clamp(rpm,-6000,6000);
  const p=config.propeller,t=clamp((Math.abs(state.propellerRPM)-p.fade_start_rpm)/(p.fade_end_rpm-p.fade_start_rpm),0,1);
  const blend=t*t*(3-2*t);state.blurFraction=blend;solid.visible=blend<.9999;blur.visible=blend>.0001;
  solid.traverse(o=>{if(!o.isMesh)return;if(!o.userData.eurofoxSolidMaterialCloned){const originals=Array.isArray(o.material)?o.material:[o.material];const clones=originals.map(m=>{const c=m.clone();ownedMaterials.add(c);return c;});initialMaterials.push([o,o.material]);o.material=Array.isArray(o.material)?clones:clones[0];o.userData.eurofoxSolidMaterialCloned=true;}
   for(const m of Array.isArray(o.material)?o.material:[o.material]){const transparent=blend>.0001;if(m.transparent!==transparent){m.transparent=transparent;m.needsUpdate=true;}m.opacity=1-blend;m.depthWrite=!transparent;}
  });
  blur.traverse(o=>{if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material])m.opacity=blend;o.renderOrder=2;}});
 }
 function text(c,t,x,y,size,color='#dcece8',align='center'){c.fillStyle=color;c.font=`${size}px Arial, sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillText(String(t),x,y);}
 function drawAttitude(view){
  const {ctx:c,canvas}=view,w=canvas.width,h=canvas.height,k=w/512,d=state.flightData;c.save();c.scale(k,k);c.clearRect(0,0,512,512);c.beginPath();c.arc(256,256,242,0,Math.PI*2);c.clip();c.fillStyle='#071119';c.fillRect(0,0,512,512);
  if(state.masterOn&&state.avionicsOn){
   c.save();c.translate(256,256);c.rotate(-d.bankDeg*RAD);c.translate(0,d.pitchDeg*4.5);c.fillStyle='#356b99';c.fillRect(-900,-1800,1800,1800);c.fillStyle='#805136';c.fillRect(-900,0,1800,1800);c.strokeStyle='#e3ebdf';c.lineWidth=3;c.beginPath();c.moveTo(-900,0);c.lineTo(900,0);c.stroke();
   for(let angle=-30;angle<=30;angle+=5){if(angle===0)continue;const y=-angle*4.5,span=angle%10===0?95:50;c.beginPath();c.moveTo(-span/2,y);c.lineTo(span/2,y);c.stroke();if(angle%10===0)text(c,Math.abs(angle),span/2+20,y,16);}
   c.restore();c.strokeStyle='#f1d267';c.lineWidth=7;c.beginPath();c.moveTo(135,256);c.lineTo(220,256);c.lineTo(235,270);c.moveTo(277,270);c.lineTo(292,256);c.lineTo(377,256);c.stroke();
   c.fillStyle='#10212edc';c.fillRect(190,22,132,45);text(c,Math.round(d.headingDeg).toString().padStart(3,'0'),256,45,30);text(c,Math.round(d.airspeedKmh),65,264,27);text(c,Math.round(d.altitudeM/.3048),446,264,25);text(c,Math.round(d.qnhHpa)+' hPa',256,453,20);
  }
  c.restore();
 }
 function drawNavigation(view){
  const {ctx:c,canvas}=view,w=canvas.width,h=canvas.height,d=state.flightData;c.fillStyle='#071722';c.fillRect(0,0,w,h);if(!(state.masterOn&&state.avionicsOn&&state.gpsOn))return;
  c.save();c.translate(w/2,h*.48);c.rotate(-d.headingDeg*RAD);c.strokeStyle='#29434e';c.lineWidth=2;for(let n=-8;n<=8;n++){c.beginPath();c.moveTo(n*75,-900);c.lineTo(n*75,900);c.moveTo(-900,n*75);c.lineTo(900,n*75);c.stroke();}c.strokeStyle='#688b8d';c.beginPath();c.arc(0,0,h*.33,0,Math.PI*2);c.stroke();text(c,'N',0,-h*.35,24);c.restore();
  c.fillStyle='#ffdc74';c.beginPath();c.moveTo(w/2,h*.38);c.lineTo(w/2-21,h*.54);c.lineTo(w/2,h*.50);c.lineTo(w/2+21,h*.54);c.closePath();c.fill();
  c.fillStyle='#0a141f';c.fillRect(0,0,w,60);c.fillRect(0,h-125,w,125);text(c,'HDG '+Math.round(d.headingDeg).toString().padStart(3,'0')+'   GS '+Math.round(d.groundSpeedMps*3.6)+' km/h',w/2,30,29);
  text(c,d.gpsValid?`${d.latitude.toFixed(5)}   ${d.longitude.toFixed(5)}`:'NO GPS INPUT',w/2,h-90,25);text(c,'ALT '+Math.round(d.altitudeM)+' m   V/S '+d.verticalSpeedMps.toFixed(1)+' m/s',w/2,h-52,25);text(c,'NO MAP LAYER · GAME CAN SUPPLY A MAP TEXTURE',w/2,h-20,18,'#7a9ba8');
  const warning=d.fuelLitres<4?'LOW FUEL':d.volts<11.5?'LOW VOLTAGE':'';if(warning){c.fillStyle='#76262b';c.fillRect(0,65,w,40);text(c,warning,w/2,85,25,'#ffe9b0');}
 }
 function draw(force=false){
  if(!dirty&&!force)return;
  const d=state.flightData;
  for(const view of displays){
   const {ctx:c,canvas,image,definition:g,material:m}=view,w=canvas.width,h=canvas.height;
   if(g.id==='navigation'&&customNavTexture)continue;
   if(g.id==='attitude')drawAttitude(view);
   else if(g.id==='navigation')drawNavigation(view);
   else if(g.id==='radio'||g.id==='transponder'){
    c.fillStyle='#051318';c.fillRect(0,0,w,h);
    if(state.masterOn&&state.avionicsOn&&(g.id==='radio'?state.radioOn:state.transponderOn)){
     const rows=g.id==='radio'?['COM',`ACT ${d.activeMHz.toFixed(3)}`,`STBY ${d.standbyMHz.toFixed(3)}`]:['TRANSPONDER',d.transponderCode,`${d.transponderMode}   ALT ${Math.round(d.altitudeM/.3048)} ft`];
     rows.forEach((s,i)=>text(c,s,w/2,h*(.16+i*.29),i===0?24:34,i===0?'#91c5df':'#b8ee9c'));
    }
   }else{
    c.drawImage(image,0,0,w,h);
    if(g.id!=='slip'){
     c.save();c.scale(w/512,h/512);const y=g.id==='altitude'?306:300;c.fillStyle='#070c0e';c.fillRect(g.id==='altitude'?149:144,g.id==='altitude'?289:279,g.id==='altitude'?214:224,g.id==='altitude'?34:41);
     let value=d[g.channel];if(g.id==='altitude')value=d.altitudeM/.3048;
     const decimals=['vsi','oil_pressure','fuel_pressure'].includes(g.id)?1:0;text(c,Number(value).toFixed(decimals),256,y,28,'#b1e6f5');c.restore();
    }
   }
   m.emissiveIntensity=(state.masterOn ? .12 : .025)+state.panelLight*.20;view.texture.needsUpdate=true;
  }
  dirty=false;
 }
 const api={
  setFlightData(packet={}){
   if(!packet||typeof packet!=='object')throw TypeError('Flight data must be an object');
   const aliases={iasKph:'airspeedKmh',varioMps:'verticalSpeedMps'};
   for(const [key,v]of Object.entries(packet)){const k=aliases[key]??key;if(k==='gpsValid'){state.flightData.gpsValid=Boolean(v);continue;}if(['transponderCode','transponderMode'].includes(k)){if(k==='transponderCode'&&/^[0-7]{4}$/.test(String(v)))state.flightData[k]=String(v);if(k==='transponderMode'&&['OFF','STBY','ON','ALT','IDENT'].includes(v))state.flightData[k]=v;continue;}if(k in DEFAULT&&Number.isFinite(v))state.flightData[k]=v;}
   const d=state.flightData;d.airspeedKmh=clamp(d.airspeedKmh,0,400);d.engineRPM=clamp(d.engineRPM,0,8000);d.headingDeg=((d.headingDeg%360)+360)%360;d.pitchDeg=clamp(d.pitchDeg,-90,90);d.bankDeg=((d.bankDeg+180)%360+360)%360-180;d.latitude=clamp(d.latitude,-90,90);d.longitude=clamp(d.longitude,-180,180);d.altitudeM=clamp(d.altitudeM,-1000,30000);d.fuelLitres=clamp(d.fuelLitres,0,86);needles();dirty=true;
  },
  setThrottle(v){if(!Number.isFinite(v))return;state.throttle=clamp(v,0,1);slide(config.throttle.node,config.throttle.travel_m*state.throttle);model.updateMatrixWorld(true);},
  setChoke(v){if(!Number.isFinite(v))return;state.choke=clamp(v,0,1);slide(config.choke.node,config.choke.travel_m*state.choke);model.updateMatrixWorld(true);},
  setIgnition(v){if(!Number.isFinite(v))return;state.ignition=clamp(Math.round(v),0,3);rotate(config.ignition.node,config.ignition.positions_deg[state.ignition]);model.updateMatrixWorld(true);},
  setStarter(down){api.setIgnition(down?3:state.ignition===3?2:state.ignition);},
  setElectrical({masterOn=state.masterOn,avionicsOn=state.avionicsOn,radioOn=state.radioOn,gpsOn=state.gpsOn,transponderOn=state.transponderOn,panelLight=state.panelLight}={}){state.masterOn=Boolean(masterOn);state.avionicsOn=Boolean(avionicsOn);state.radioOn=Boolean(radioOn);state.gpsOn=Boolean(gpsOn);state.transponderOn=Boolean(transponderOn);if(Number.isFinite(panelLight))state.panelLight=clamp(panelLight,0,1);dirty=true;draw(true);},
  setRadioFrequencies(activeMHz,standbyMHz){api.setFlightData({activeMHz:clamp(Number.isFinite(activeMHz)?activeMHz:state.flightData.activeMHz,118,136.975),standbyMHz:clamp(Number.isFinite(standbyMHz)?standbyMHz:state.flightData.standbyMHz,118,136.975)});},
  swapRadio(){const d=state.flightData;[d.activeMHz,d.standbyMHz]=[d.standbyMHz,d.activeMHz];dirty=true;},
  setTransponder(code,mode='STBY'){if(!/^[0-7]{4}$/.test(String(code)))throw RangeError('Transponder code requires four octal digits');if(!['OFF','STBY','ON','ALT','IDENT'].includes(mode))throw RangeError('Unknown transponder mode');api.setFlightData({transponderCode:String(code),transponderMode:mode});},
  setNavigationTexture(texture=null){customNavTexture=texture;for(const v of displays)if(v.definition.id==='navigation'){v.material.map=texture??v.texture;if(v.material.emissiveMap)v.material.emissiveMap=texture??v.texture;}dirty=true;},
  setPropellerRPM:propeller,
  emitInput:emit,
  onInput(fn){if(typeof fn!=='function')throw TypeError('Input listener must be a function');listeners.add(fn);return()=>listeners.delete(fn);},
  update(dt){if(disposed)return;elapsed+=Number.isFinite(dt)?clamp(dt,0,.25):0;if(elapsed>=.05){draw();elapsed%=.05;}},
  reset(){Object.assign(state,{throttle:0,choke:0,ignition:0,masterOn:false,avionicsOn:false,radioOn:true,gpsOn:true,transponderOn:true,panelLight:1,propellerRPM:0,blurFraction:0,flightData:{...DEFAULT}});for(const r of rest.values()){r.node.position.copyFrom(r.p);r.node.quaternion.copyFrom(r.q);r.node.visible=r.visible;}propeller(0);dirty=true;draw(true);model.updateMatrixWorld(true);},
  dispose(){if(disposed)return;api.reset();disposed=true;for(const[m,material]of initialMaterials){m.material=material;delete m.userData.eurofoxSolidMaterialCloned;}for(const t of ownedTextures)t.dispose();for(const m of ownedMaterials)m.dispose();listeners.clear();},
  get state(){return{...state,flightData:{...state.flightData}};},get displayCount(){return displays.length;},get configuration(){return config;}
 };
 propeller(0);draw(true);return api;
}
