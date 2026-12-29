import {InstrumentScreen,liveDisplay} from '../as33/display-surface.js';
import {Clamp as clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {asiDegrees} from './master-systems.js';
import {formatAS33Channel} from '../as33/radio-compass.js';
const degToRad=degrees=>degrees*Math.PI/180;
const normal=new Vector3(0,-.157,1).normalize();
const signed=n=>Number.isFinite(n)?(n>=0?'+':'')+n.toFixed(1):'—';
const pad=n=>String(n).padStart(2,'0');

// Screen black level, transmitted backlight and veiling glare are distinct.
function live(mesh,width,height,light,contrast=0){
 const power={value:0};
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d'),texture=new InstrumentScreen(canvas);
 texture.anisotropy=8;
 const source=mesh.material;
 mesh.material=liveDisplay(source.name+' • live',texture);
 mesh.material.userData.meDisplay={light,power,contrast};
 mesh.material.onBeforeCompile=shader=>{
  shader.uniforms.uMeLight={value:light};shader.uniforms.uMeOn=power;shader.uniforms.uMeContrast={value:contrast};
  shader.vertexShader='varying vec3 meView;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n meView=-mvPosition.xyz;');
  shader.fragmentShader='uniform vec3 uMeLight; uniform float uMeOn,uMeContrast; varying vec3 meView;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 edge=min(vMapUv,1.0-vMapUv);
   float border=min(edge.x,edge.y);
   float facing=clamp(abs(dot(normalize(cross(dFdx(meView),dFdy(meView))),normalize(meView))),0.,1.);
   float offAxis=pow(1.-facing,1.48);
   float guide=1.-.32*exp(-border*90.)-.048*exp(-vMapUv.y*19.);
   // Increase local map contrast without clipping white text or tinted blacks.
   vec3 rgb=diffuseColor.rgb;
   rgb*=1.-uMeContrast*(1.-rgb);
   vec3 backlight=rgb*guide*uMeLight.x/max(.8,uMeLight.z);
   vec3 polarizer=mix(vec3(1.),vec3(.40,.47,.53),offAxis);
   vec3 floorLight=vec3(.64,.80,1.)*(.0014+.006*offAxis)*uMeLight.x;
   float veil=uMeLight.y*(.011+.039*offAxis);
   diffuseColor.rgb=mix(floorLight,backlight*polarizer+floorLight,uMeOn)+veil*vec3(1.,.93,.84);
  `);
 };
 const text=(value,x,y,size,color='#ebeff0',align='center',width=canvas.width)=>{
  ctx.fillStyle=color;ctx.font='600 '+size+'px "Arial Narrow",Arial,sans-serif';
  ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillText(String(value),x,y,width);
 };
 let prev=null;
 return {ctx,text,paint(on,key,fn){
  power.value=on?1:0;
  if(!on)key='off';
  if(key===prev)return;
  ctx.save();ctx.fillStyle='#080c11';ctx.fillRect(0,0,width,height);
  if(on)fn(ctx,text);
  ctx.restore();prev=key;texture.needsUpdate=true;
 },retire(){for(const map of new Set([source.map,source.emissiveMap]))map?.dispose();source.dispose();}};
}
function radio(c,t,s,altitude){
 const mode=s.radioPage;
 c.fillStyle='#171d26';c.fillRect(0,0,675,546);
 ['VOL','CHN','XPDR','BARO'].forEach((v,i)=>t(v,84+168*i,33,37,i===mode?'#68deff':'#f4f4ee'));
 c.fillStyle='#c9d5da';c.fillRect(0,67,675,260);
 t(formatAS33Channel(s.active),337,169,154,'#17212b','center',624);
 t(s.ptt?'TX':mode===0?'VOL '+s.volume:'STBY',24,283,39,s.ptt?'#b41215':'#435364','left');
 t(formatAS33Channel(s.standby),650,279,74,'#263751','right');
 t(['OFF','STBY','ALT'][s.xpdr],38,379,39,'#a8dcbb','left');
 t('QNH '+s.qnh,329,379,38,'#8cd3f7','left');
 const code=String(s.squawk).padStart(4,'0');
 for(let i=0;i<4;i++)t(code[i],49+62*i,468,97,mode===2&&i===s.digit?'#fbd174':'#f5f6f3');
 t(Math.round(altitude+(s.qnh-1013)*8.3)+' m',655,468,93,'#f5f6f3','right',333);
}
function vario(c,t,s,f){
 const point=(a,r)=>[384+Math.sin(degToRad(a))*r,384-Math.cos(degToRad(a))*r];
 const line=(a,r,b,color,width)=>{
  c.beginPath();c.moveTo(...point(a,r));c.lineTo(...point(a,b));c.strokeStyle=color;c.lineWidth=width;c.stroke();
 };
 const value=s.cruise?(f.nettoMps??f.varioMps):f.varioMps;
 c.beginPath();c.arc(384,384,288,degToRad(-317),degToRad(-43));c.strokeStyle='#526bb2';c.lineWidth=113;c.stroke();
 for(let i=-25;i<=25;i++){
  const a=-90+i*5.2;
  line(a,i%5?320:301,344,'#182343',i%5?3:6);
  if(i%5===0)t(Math.abs(i/5),...point(a,268),38,'#101d3d');
 }
 for(const [val,col,r] of [[f.macCready??0,'#ffd049',289],[value,'#ff8b55',340]]){
  const a=-90+26*clamp(val,-5,5);
  c.beginPath();c.moveTo(...point(a,r));c.lineTo(...point(a+4,218));c.lineTo(...point(a-4,218));c.fillStyle=col;c.fill();
 }
 line(-90,294,349,'#fff8e8',5);
 const rows=s.varioPage?
  [['NETTO',signed(f.nettoMps)],['MC',signed(f.macCready)],['IAS',Math.round(f.iasKph)+' km/h'],['ALT',Math.round(f.altitudeM)+' m']]:
  [[s.cruise?'NETTO':'VARIO',signed(value)],['AVG',signed(f.averageMps??f.varioMps)],['ALT',Math.round(f.altitudeM)+' m'],['OAT',Number.isFinite(f.oat)?Math.round(f.oat)+' °C':'—']];
 rows.forEach(([title,val],i)=>{
  const y=195+i*105;
  t(title,391,y,24,'#89beee');
  t(val,391,y+49,i===0?58:48,'#d7eaff','center',221);
  if(i<3){c.fillStyle='#415361';c.fillRect(295,y+91,192,2);}
 });
}
function motor(c,t,s,d){
 const pct=clamp(d.chargeAh/18,0,1),mins=Math.floor(s.motorSeconds/60);
 c.fillStyle='#1d292f';c.fillRect(0,0,608,772);
 t('CU-34',28,45,34,'#c8d9dd','left');
 t(pad(mins)+':'+pad(Math.floor(s.motorSeconds%60)),576,45,36,'#c8d9dd','right');
 c.fillStyle='#77939a';c.fillRect(30,85,548,3);
 const phase=d.isolated?'ISOLATED':d.travel===12&&d.extended?'EXTENDED':d.travel===0&&!d.extended?'STOWED':d.extended?'EXTENDING':'RETRACTING';
 t(phase,304,145,52,d.isolated?'#ff7062':'#eeeeef');
 t('Motor battery',304,219,37);
 c.fillStyle='#111f23';c.fillRect(49,268,510,111);
 c.fillStyle=pct>.2?'#57834c':'#ae4127';c.fillRect(54,273,500*pct,101);
 t(Math.round(pct*100)+' %',304,327,63);
 const data=s.motorPage?['Mast   '+Math.round(d.travel/12*100)+' %',d.chargeAh.toFixed(2)+' Ah','Power   '+(25*(d.rpm/3000)**3).toFixed(1)+' kW']:
  [Math.round(d.rpm)+' rpm','Throttle   '+Math.round(d.command*100)+' %',s.isolated?'STOP':d.thrust.toFixed(0)+' N'];
 data.forEach((v,i)=>{c.strokeStyle='#97aaaf';c.lineWidth=3;c.strokeRect(46,414+i*109,516,91);t(v,304,461+i*109,46);});
}
export function bindDisplays(node,s,navigation,drive){
 const light=new Vector3(1,0,1),axis=new Vector3(),world=new Matrix();
 const panel=node('lx9070');
 function lighting(sun,direct,sky,exposure){
  Matrix.FromArrayToRef(panel.matrixWorld.elements,0,world);
  Vector3.TransformNormalToRef(axis.set(0,.157,-1),world,axis);
  axis.normalize();
  const sunlit=clamp((axis.x*sun.x+axis.y*sun.y+axis.z*sun.z)*direct*.52,0,1);
  light.set(.58+.44*clamp(sky,0,1)+.11*sunlit,sunlit,exposure);
 }
 const lx=live(panel,480,800,light,.56),acd=live(node('acd57'),675,546,light,.24),v8=live(node('vario'),768,768,light),cu=live(node('cu34-lcd'),608,772,light);
 const asi=node('Airspeed hand'),brass=node('Variometer hand');
 const card=node('Compass card').material.map;
 card.wrapS=1000; // Repeat the imported compass card horizontally.
 card.needsUpdate=true;
 let last,deadline=-1,driver;
 function rotate(part,angle){
  if(driver?.(part,angle))return;
  const d=Math.sin(angle*.5);
  part.quaternion.set(normal.x*d,normal.y*d,normal.z*d,Math.cos(angle*.5));
 }
 // Mechanical movement needs only three already-sampled numbers. Keep
 // telemetry assembly and canvas uploads on the slower display clock.
 function mechanical(ias,climb,heading){
  if(!Number.isFinite(ias+climb+heading))return;
  rotate(asi,degToRad(asiDegrees(ias)-asiDegrees(61*1.852)));
  rotate(brass,degToRad((clamp(climb,-5,5)-1.2)*27));
  card.offset.x=(297-heading)/360;
 }
 function update(now,frame,force=false){
  // Viewer and showcase supply an object. A key-triggered redraw must
  // never move needles back to the previous LCD sample.
  if(!force&&frame&&typeof frame!=='function')mechanical(frame.iasKph,frame.mechanicalMps??frame.varioMps,frame.headingDeg);
  if(!force&&now<deadline&&!navigation.needsDisplay)return;
  deadline=now+67;
  const f=last=typeof frame==='function'?frame():frame??last;
  if(!f||!Number.isFinite(f.iasKph+f.varioMps+f.altitudeM+f.headingDeg))return;
  if(!f.sampled||!navigation.config.provider)navigation.update({speedKts:f.iasKph/1.852,te:f.varioMps,...f},now);
  lx.paint(navigation.powered&&navigation.stage!=='off',now,c=>navigation.draw(c));
  navigation.needsDisplay=false;
  acd.paint(s.radioPowered,[s.active,s.standby,s.radioPage,s.volume,s.qnh,s.xpdr,s.digit,s.squawk,s.ptt,Math.round(f.altitudeM)].join(),(c,t)=>radio(c,t,s,f.altitudeM));
  v8.paint(s.flightPowered,now,(c,t)=>vario(c,t,s,f));
  // A stowed motor can leave all 608 × 772 pixels unchanged for minutes.
  const d=f.electricDrive??drive;
  const motorKey=[Math.floor(s.motorSeconds),s.motorPage,s.isolated,d.isolated,d.extended,d.travel,d.chargeAh,d.rpm,d.command,d.thrust].join();
  cu.paint(s.motorBus&&s.motorFuse,motorKey,(c,t)=>motor(c,t,s,d));
 }
 return {update,mechanical,lighting,setNeedleDriver(fn){driver=fn;},refresh:()=>update(performance.now(),last,true),reset(){deadline=-1;last=null;},dispose(){for(const screen of [lx,acd,v8,cu])screen.retire();}};
}

