import {InstrumentScreen} from './display-surface.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp,Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';

import {createAS33RadioCompass} from './radio-compass.js';
import {drawAS33Vario} from '../as33-me/vario-artwork.js';
import {mePolar} from '../../src/flight/instruments/lx/9070/me-polar.mjs';
import {LX9070} from '../../src/flight/instruments/lx/9070/device.js';
import {LXNavigation} from '../../src/flight/instruments/lx/navigation.js';

function rotateDial(part,rest,angle){
 const d=Math.sin(angle*.5),c=Math.cos(angle*.5),y=d*dialAxis.y,z=d*dialAxis.z;
 part.quaternion.set(rest.x*c+rest.y*z-rest.z*y,rest.y*c+rest.w*y-rest.x*z,rest.z*c+rest.w*z+rest.x*y,rest.w*c-rest.y*y-rest.z*z);
}
const dialAxis=new Vector3(0,-.1265,.9919).normalize();
const airspeedScale=[[40,-157],[60,-113],[80,-57],[100,0],[120,47],[150,94],[200,169],[250,238],[300,294]];

function airspeedAngle(speed){
 const v=Clamp(speed,40,300);
 for(let i=1;i<airspeedScale.length;i++){
  const [b,end]=airspeedScale[i];
  if(v<=b){
   const [a,start]=airspeedScale[i-1];
   return Lerp(start,end,(v-a)/(b-a));
  }
 }
 return 294;
}

// Keep the original UVs on the model, including the separate occlusion atlas.
function displaySurface(mesh,slot,x,y,w,h,quality=1){
 const material=mesh.material.clone();
 mesh.material=material;
 const source=material[slot].image.data??material[slot].image;
 const canvas=document.createElement('canvas');
 canvas.width=w*quality;canvas.height=h*quality;
 const ctx=canvas.getContext('2d');
 ctx.drawImage(source,x,y,w,h,0,0,w*quality,h*quality);
 const texture=new InstrumentScreen(canvas);
 texture.repeat.set(source.width/w,source.height/h);
 texture.offset.set(-x/w,-y/h);
 material[slot]=texture;
 return {ctx,texture};
}

export function createAS33Avionics(model,{me=false,refinedVario=false,onMacCready}={}){
 const node=name=>model.getObjectByName(name.replaceAll(' ','_'));
 const asi=node('Winter ASI hand'),vario=node('Mechanical vario hand');
 const asiRest=asi.quaternion.clone(),varioRest=vario.quaternion.clone();
 const nav=displaySurface(node('LX9070 colour display'),'emissiveMap',832,240,528,816);
 const electronic=displaySurface(node('Electronic vario dial'),'map',456,704,256,256,refinedVario?4:1);
 const driveScreen=model.getObjectByName('EA911_|_mast_pivot')?node('Sustainer controller readout'):null;
 let motor=null;
 if(driveScreen){
  const canvas=document.createElement('canvas');
  canvas.width=200;canvas.height=300;
  const texture=new InstrumentScreen(canvas);
  // Match the readout's UV island in the authored instrument atlas.
  texture.repeat.set(1/(.540441155-.466911763),1/(.905511796-.779527545));
  texture.offset.set(-.466911763*texture.repeat.x,-.779527545*texture.repeat.y);
  driveScreen.material=driveScreen.material.clone();
  driveScreen.material.map=texture;
  const {emissive}=driveScreen.material;
  if(emissive.copyFrom)emissive.set(1,1,1);else emissive.setHex(0xffffff);
  driveScreen.material.emissiveIntensity=.35;
  driveScreen.material.emissiveMap=texture;
  motor={texture,ctx:canvas.getContext('2d')};
 }
 const radioCompass=createAS33RadioCompass(model);
 let varioKey=null;
 let flightBus=true,lastFrame=null,lastDisplay=null;
 if(me){nav.ctx.canvas.width=480;nav.ctx.canvas.height=800}
 const map=me?new LX9070({polar:mePolar,mass:495,onMacCready}):new LXNavigation({profile:'lx9070',onMacCready});
 function setFlightData(frame){
  lastFrame=frame;
  const {iasKph,altitudeM,varioMps,nettoMps,mechanicalMps=varioMps,electricDrive,...navigation}=frame;
  radioCompass?.update({headingDeg:navigation.headingDeg,altitudeM});
  if(![iasKph,altitudeM,varioMps].every(Number.isFinite))return;
  rotateDial(asi,asiRest,Math.PI/180*(airspeedAngle(iasKph)-55));
  rotateDial(vario,varioRest,Math.PI/180*(-90+27.5*Clamp(mechanicalMps,-5,5)+46));
  const signed=v=>(v>=0?'+':'')+v.toFixed(1);
  if(!me||!navigation.sampled||!map.frame.tick)map.update({nettoMps,speedKts:iasKph/1.852,altitudeM,varioMps,...navigation},performance.now());
  // Skip redundant LCD uploads while a static inspection pose is held.
  // Active simulator samples always publish. Include transient editor state.
  const key=me&&!navigation.sampled&&map.stage==='run'
   ?JSON.stringify([map.config.version,map.soaring?.active,map.configEdit,map.byDistance,map.snapshot(),map.edit,map.toast,map.frame.mapGeography?.places?.length],(k,v)=>k==='tick'?undefined:v):null;
  if(key===null||key!==lastDisplay){
   map.draw(nav.ctx,nav.ctx.canvas.width,nav.ctx.canvas.height);
   nav.texture.needsUpdate=true;lastDisplay=key;
  }
  const keyV=me&&refinedVario?[flightBus,varioMps,nettoMps,altitudeM].join('|'):null;
  if(keyV===null||keyV!==varioKey){
  varioKey=keyV;
  if(!flightBus){electronic.ctx.fillStyle='#080b0d';electronic.ctx.fillRect(0,0,electronic.texture.image.width,electronic.texture.image.height);}
  else if(refinedVario)drawAS33Vario(electronic.ctx,1024,1024,{varioMps,nettoMps,altitudeM});
  else{
  const e=electronic.ctx;
  e.fillStyle='#171c21';e.fillRect(79,48,125,166);e.textAlign='center';
  for(const [i,[title,value]] of [['VARIO',signed(varioMps)],['NETTO',Number.isFinite(nettoMps)?signed(nettoMps):'—'],['ALT',Math.round(altitudeM)+' m']].entries()){
   e.fillStyle='#a9c5dc';e.font='bold 13px sans-serif';e.fillText(title,142,63+i*54);
   e.fillStyle='#f3f3e7';e.font='bold 20px sans-serif';e.fillText(value,142,85+i*54);
  }
  }
  electronic.texture.needsUpdate=true;
  }
  if(motor&&electricDrive){
   const {ctx,texture}=motor;
   const d=electricDrive;
   ctx.fillStyle='#101414';ctx.fillRect(0,0,200,300);
   const stage=d.travel===0?'STOWED':d.travel===12?'EXTENDED':d.extended?'EXTENDING':'RETRACTING';
   ctx.textAlign='left';ctx.fillStyle='#dcded8';ctx.font='bold 19px monospace';
   ctx.fillText('AS 33 Me',12,27);
   ctx.font='16px monospace';ctx.fillText(stage,12,51);
   const charge=Clamp(d.chargeAh/18,0,1);
   ctx.strokeStyle='#777e75';ctx.lineWidth=1;ctx.strokeRect(12,77,176,32);
   ctx.fillStyle='#39613b';ctx.fillRect(14,79,172*charge,28);
   ctx.fillStyle='#f3f1de';ctx.fillText(Math.round(charge*100)+' %',66,99);
   for(const [index,[title,value]] of [
    ['Battery',d.chargeAh.toFixed(1)+' Ah'],
    ['Motor',Math.round(d.rpm)+' rpm'],
    ['Throttle',Math.round(d.command*100)+' %']
   ].entries()){
    const y=127+index*52;
    ctx.strokeStyle='#5f6862';ctx.strokeRect(12,y,176,43);
    ctx.fillStyle='#aeb8af';ctx.font='14px monospace';ctx.fillText(title,18,y+16);
    ctx.fillStyle='#e2e8dc';ctx.font='bold 19px monospace';ctx.fillText(value,56,y+35);
   }
   texture.needsUpdate=true;
  }
 }
 function setFlightBus(powered){
  if(flightBus===powered)return;
  flightBus=powered;map.powered=powered;
  if(lastFrame)setFlightData(lastFrame);
 }
 return {setFlightData,setFlightBus,navigation:map,radioCompass,reset(){lastFrame=null;lastDisplay=null;flightBus=true;map.reset();radioCompass?.reset();}};
}

// A deterministic, looping flight sample. Vertical speed is the derivative of altitude.
export function sampleInspectionFlight(seconds){
 const phase=seconds*Math.PI/28;
 const varioMps=2.3*Math.sin(phase);
 return {iasKph:130-37*Math.sin(phase-.28),altitudeM:1240+2.3*(1-Math.cos(phase))*28/Math.PI,varioMps,nettoMps:varioMps+.65};
}
