// Simulator-only approximations. Use the original fixed step and unloaded mass by default.
import {Clamp as clamp,Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
const lb=2.20462262185;
const groups=[[0,1],[2,3],[4]];
const tankStations=[[.19,-5.4],[.19,5.4],[.19,-2.2],[.19,2.2],[4.8,0]];
export const tankLimits=[40,40,3];
export function addMeTanks(xml){
 if(!xml.includes('</mass_balance>'))throw Error('Missing AS 33 mass balance');
 const tanks=tankStations.map(([x,y],i)=>'<pointmass name="Me ballast '+i+'"><weight unit="KG">0</weight><location name="POINTMASS" unit="M"><x>'+x+'</x><y>'+y+'</y><z>0</z></location></pointmass>');
 return xml.replace('</mass_balance>',tanks.join('')+'</mass_balance>');
}
export const channels=[];
for(let k=118000;k<137000;k+=25)for(const d of [0,5,10,15])channels.push(k+d);
export const defaults=()=>({
 flightBattery:1,comBattery:1,mainBus:true,reserveBus:true,breaker:true,motorBus:true,motorFuse:true,isolated:false,
 leftWiper:false,rightWiper:false,acl:false,wipers:[0,0],radioPage:1,volume:75,active:118650,standby:120130,
 squawk:7000,digit:0,xpdr:2,qnh:1013,ptt:false,varioPage:0,cruise:false,motorPage:0,
 nozzleFlow:1,nozzleYaw:.5,nozzlePitch:.5,vent:0,backrest:.5,seatHeight:.5,
 released:[false,false],jettisoned:false,waterLitres:0,water:[.5,.5,.5],tanks:[0,0,0],motorSeconds:0,clock:0,ground:false,strap:true
});
export function bus(s,index){return index===1?s.mainBus:index===2?s.reserveBus:false}
export function changeRadio(s,id,d,rotate){
 if(!s.radioPowered)return false;
 if(id.startsWith('radioKey')){
  const page=+id.slice(-1);
  if(s.radioPage===page){
   if(page===1)[s.active,s.standby]=[s.standby,s.active];
   if(page===2)s.xpdr=(s.xpdr+1)%3;
   if(page===3)s.qnh=1013;
  }
  s.radioPage=page;
 }else if(id==='exchange'||!rotate&&id==='fine'){
  if(s.radioPage===2&&id!=='exchange')s.digit=(s.digit+1)%4;
  else [s.active,s.standby]=[s.standby,s.active];
 }else if(!rotate)s.radioPage=(s.radioPage+1)%4;
 else if(s.radioPage===0)s.volume=clamp(s.volume+d*5,0,100);
 else if(s.radioPage===1)s.standby=channels[clamp(channels.indexOf(s.standby)+d*(id==='fine'?1:160),0,channels.length-1)];
 else if(s.radioPage===2){
  if(id==='coarse')s.digit=(s.digit+d+4)%4;
  else {
   const n=10**(3-s.digit),v=Math.floor(s.squawk/n)%10;
   s.squawk+=((v+d+8)%8-v)*n;
  }
 }else s.qnh=clamp(s.qnh+d*(id==='coarse'?10:1),900,1100);
 return true;
}
export function ballastStep(s,dt,set){
 let total=0;
 for(let i=0;i<3;i++){
  const open=s.water[i]===1||i===2&&s.water[1]===1;
  if(open)s.tanks[i]=Math.max(0,s.tanks[i]-dt*(i===2?.055:.8));
  total+=s.tanks[i];
  for(const j of groups[i])set('inertia/pointmass-weight-lbs['+(j+1)+']',s.tanks[i]*lb/groups[i].length);
 }
 return total;
}
export const flapTravel=[0,14,27,40,87,123,161,319];
export function flapFraction(index){
 const v=clamp(index,0,7),a=Math.floor(v);
 return Lerp(flapTravel[a],flapTravel[Math.min(7,a+1)],v-a)/319;
}
const speeds=[0,40,50,60,70,80,90,100,110,120,130,140,150,160,170,180,190,200,210,220,230,240,250,260,270,280,290,300];
const angles=[180,201,221,244,269,293,316,338,360,382,404,425,446,466,486,505,523,540,556,572,588,604,619,634,649,663,677,690];
export function asiDegrees(kmh){
 const v=clamp(kmh,0,300),i=Math.max(1,speeds.findIndex(x=>x>=v));
 return Lerp(angles[i-1],angles[i],(v-speeds[i-1])/(speeds[i]-speeds[i-1]));
}

