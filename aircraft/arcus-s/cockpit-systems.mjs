import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
// Flight-data presentation and manual-based cockpit control animation.
export function bindCockpitSystems(model,{canvasFactory,displayPainter,displayKey,displayInterval=0,displayClock=()=>performance.now()}={}){
 const actuators=[],needles=[],displays=[],canvases=new Map(),litMaterials=new Map();const clamp=(v,a=-1,b=1)=>Math.max(a,Math.min(b,v));const axis=a=>new Vector3(a[0],a[2],-a[1]);let flightData=null,instrumentLighting=1;
 model.traverse(o=>{const d=o.userData;if(d.actuator_key)actuators.push({node:o,key:d.actuator_key,rest:o.position.clone(),quat:o.quaternion.clone(),travel:axis(d.actuator_travel_blender??[0,0,0]),axis:axis(d.actuator_axis_blender??[1,0,0]),angle:d.actuator_angle_deg??0});if(d.instrument_kind)needles.push({node:o,kind:d.instrument_kind,station:d.instrument_station,rest:o.quaternion.clone(),axis:axis(d.instrument_axis_blender),angle:d.instrument_rest_angle_deg});if(o.isMesh){let a=o;while(a&&!a.userData.instrument_display_kind)a=a.parent;if(a)displays.push({node:o,kind:a.userData.instrument_display_kind,station:a.userData.instrument_station,original:o.material});}});
 function setInstrumentLighting(value){instrumentLighting=clamp(Number.isFinite(value)?value:1,0,1);for(const[m,strength]of litMaterials)m.emissiveIntensity=strength*instrumentLighting;for(const p of displays)if(p.live&&p.original.userData?.instrument_lighting)p.live.emissiveIntensity=litMaterials.get(p.original)*instrumentLighting;}
 model.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.userData?.instrument_lighting)litMaterials.set(m,m.emissiveIntensity);});
 function set(kind,value,station=''){const v=clamp(Number.isFinite(value)?value:0);for(const p of actuators){if(p.key!==kind+'FRONT'&&p.key!==kind+'REAR')continue;if(station&&!p.key.endsWith(station))continue;p.node.position.copyFrom(p.rest).addInPlace(p.travel.scale(v));p.node.quaternion.copyFrom(p.quat).multiplyInPlace(Quaternion.RotationAxis(p.axis,v*p.angle*Math.PI/180));}}
 function ensureDisplays(){if(!canvasFactory&&typeof document==='undefined')return;for(const p of displays){let c=canvases.get(p.kind);if(!c){const mat=Array.isArray(p.original)?p.original[0]:p.original;if(!mat.map?.image)continue;const canvas=canvasFactory?canvasFactory(1024,1024):document.createElement('canvas');canvas.width=1024;canvas.height=1024;const ctx=canvas.getContext('2d');if(!ctx)continue;const base=mat.map.image.data,texture=mat.map.clone();texture.image={data:canvas,width:canvas.width,height:canvas.height};texture.needsUpdate=true;c={canvas,ctx,texture,base};canvases.set(p.kind,c);}if(!p.live){const original=Array.isArray(p.original)?p.original[0]:p.original,m=original.clone();m.map=c.texture;if(m.emissiveMap)m.emissiveMap=c.texture;if(original.userData?.instrument_lighting)m.emissiveIntensity=litMaterials.get(original)*instrumentLighting;p.node.material=m;p.live=m;}}}
 // Round only for presentation; the host data and continuously moving needles retain precision.
 const number=(v,digits=0)=>{if(Math.abs(v)>=1e7)return v.toExponential(2);const value=Number(v.toFixed(digits));return (value===0?0:value).toFixed(digits);};
 const signed=v=>{const value=Number(v.toFixed(1));return (value>=0?'+':'')+number(value,1);};
 const heading=v=>String(Math.round(v)%360).padStart(3,'0');
 function draw(fallbackSignature){const now=displayClock();for(const[k,c]of canvases){
  const signature=displayKey?displayKey(k,flightData):fallbackSignature;
  if(signature===c.signature&&!(k==='NAV'&&flightData.navigationFrame))continue;
  if(now-(c.paintedAt??-Infinity)<displayInterval)continue;
  const{ctx}=c,d=flightData;ctx.clearRect(0,0,1024,1024);ctx.drawImage(c.base,0,0,1024,1024);
  const text=(value,x,y,size=52,color='#e0edce',maxWidth=620)=>{
   const label=String(value),minimum=size*.7;let fitted=size;ctx.font=`bold ${fitted}px monospace`;
   if(ctx.measureText(label).width>maxWidth){fitted=Math.max(minimum,Math.floor(size*maxWidth/ctx.measureText(label).width));ctx.font=`bold ${fitted}px monospace`;}
   const output=ctx.measureText(label).width>maxWidth?'OVR':label;
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(output,x,y);
  };
  if(!displayPainter?.(ctx,k,d)){
  if(k==='ALTIMETER'){ctx.fillStyle='#080c0c';ctx.fillRect(661,487,205,73);text(number(d.qnhHpa),764,525,44,'#f0f1df',189);}
  if(k==='VARIO'){ctx.fillStyle='#192922';ctx.fillRect(324,434,376,152);text(signed(d.varioMps),512,480,86,'#e0edce',360);text(number(d.altitudeM)+' m',512,552,44,'#e0edce',360);}
  if(k==='RADIO'){ctx.fillStyle='#2c341d';ctx.fillRect(190,280,644,460);text('COM 8.33',512,350,42);text(number(d.activeMHz,3),512,465,110);text(number(d.standbyMHz,3),512,590,88);text('STANDBY',512,690,34);}
  if(k==='COMPASS'){
   ctx.fillStyle='#080d0e';ctx.fillRect(165,308,694,377);ctx.save();ctx.beginPath();ctx.rect(165,308,694,377);ctx.clip();
   for(let i=-4;i<=4;i++){
    const h=Math.round(d.headingDeg/10)*10+i*10,x=512+(h-d.headingDeg)*10;if(x<180||x>844)continue;
    const val=((h%360)+360)%360;
    if(val%30===0){const label=({0:'N',90:'E',180:'S',270:'W'})[val]??String(val/10).padStart(2,'0');ctx.font='bold 76px monospace';const half=ctx.measureText(label).width/2;if(x-half>=181&&x+half<=843)text(label,x,470,76,'#f0f0df');}
    ctx.strokeStyle='#dadbce';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,530);ctx.lineTo(x,val%30===0?559:547);ctx.stroke();
   }
   ctx.strokeStyle='#df8440';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(512,335);ctx.lineTo(512,395);ctx.moveTo(512,585);ctx.lineTo(512,643);ctx.stroke();ctx.restore();
  }
  if(k==='NAV'){
   ctx.fillStyle='#172326';ctx.fillRect(202,202,620,620);
   if(d.navigationFrame)ctx.drawImage(d.navigationFrame,202,202,620,620);
   else{text('FLIGHT DATA',512,245,38,'#eef3e6',604);text('IAS '+number(d.iasKph)+' km/h',512,345,72,'#e0edce',604);text('ALT '+number(d.altitudeM)+' m',512,440,72,'#e0edce',604);text('V/S '+signed(d.varioMps)+' m/s',512,535,64,'#e0edce',604);text('HDG '+heading(d.headingDeg)+'°',512,630,64,'#e0edce',604);text(Number.isFinite(d.latitude)&&Number.isFinite(d.longitude)?number(d.latitude,5)+'  '+number(d.longitude,5):'NO POSITION INPUT',512,750,30,'#e0edce',604);}
  }
  }
  c.signature=signature;c.paintedAt=now;c.redraws=(c.redraws??0)+1;c.texture.needsUpdate=true;
 }}
 function setFlightData(packet={}){if(!packet||typeof packet!=='object')throw Error('Flight data must be an object with units in the integration guide');const d={iasKph:0,altitudeM:0,varioMps:0,headingDeg:0,qnhHpa:1013.25,activeMHz:123.5,standbyMHz:122.475,...flightData};for(const[k,v]of Object.entries(packet))if(Number.isFinite(v)||k==='navigationFrame')d[k]=v;d.iasKph=Math.max(0,d.iasKph);d.headingDeg=((d.headingDeg%360)+360)%360;flightData=d;for(const p of needles){let angle=0;switch(p.kind){case'ASI':angle=-150+clamp(d.iasKph,0,300);break;case'ALTIMETER':angle=(d.altitudeM%1000)*.36;break;case'ALTIMETER_THOUSANDS':angle=(d.altitudeM%10000)*.036;break;case'VARIO':angle=clamp(d.varioMps,-5,5)*30;break;case'BACKUP_VARIO':angle=clamp(d.backupVarioMps??d.varioMps,-5,5)*30;break;}p.node.quaternion.copyFrom(p.rest).multiplyInPlace(Quaternion.RotationAxis(p.axis,(p.angle-angle)*Math.PI/180));}ensureDisplays();const signature=displayKey?null:JSON.stringify([number(d.iasKph),number(d.altitudeM),signed(d.varioMps),Math.round(d.headingDeg*10),heading(d.headingDeg),number(d.qnhHpa),number(d.activeMHz,3),number(d.standbyMHz,3),Number.isFinite(d.latitude)?number(d.latitude,5):null,Number.isFinite(d.longitude)?number(d.longitude,5):null,Boolean(d.navigationFrame)]);draw(signature);model.updateMatrixWorld(true);}
 function resetFlightData(){for(const p of needles)p.node.quaternion.copyFrom(p.rest);for(const p of displays){p.node.material=p.original;if(p.live)p.live.dispose();p.live=null;}for(const c of canvases.values())c.texture.dispose();canvases.clear();flightData=null;model.updateMatrixWorld(true);}
 return{set,setFlightData,resetFlightData,setInstrumentLighting,get state(){return{actuators:actuators.length,needles:needles.length,display_surfaces:displays.length,live_textures:canvases.size,display_redraws:Object.fromEntries([...canvases].map(([kind,c])=>[kind,c.redraws??0])),instrument_lighting:instrumentLighting,flightData};}};
}
