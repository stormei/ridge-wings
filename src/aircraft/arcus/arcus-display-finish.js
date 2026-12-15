// Presentation only. Values/units and mechanical needle calibration remain
// in the supplied cockpit system. These are simulator displays, not a claimed
// replica of a particular certified avionics unit.
const fixed=(v,n=0)=>Number.isFinite(v)?Math.abs(v)>=1e7?v.toExponential(2):Number(v.toFixed(n)).toFixed(n):'—';
const signed=v=>(v>=0?'+':'')+fixed(v,1);
const heading=v=>String(Math.round(((v%360)+360)%360)%360).padStart(3,'0');
export function arcusDisplayKey(kind,d){
 switch(kind){
  case 'ALTIMETER':return fixed(d.qnhHpa);
  case 'VARIO':return `${fixed(d.varioMps,1)}:${fixed(d.altitudeM)}`;
  case 'RADIO':return `${fixed(d.activeMHz,3)}:${fixed(d.standbyMHz,3)}`;
  case 'COMPASS':return fixed(d.headingDeg,1);
  case 'NAV':return [fixed(d.iasKph),fixed(d.altitudeM),fixed(d.varioMps,1),heading(d.headingDeg),fixed(d.latitude,5),fixed(d.longitude,5),!!d.navigationFrame].join(':');
  default:return JSON.stringify(d);
 }
}
export function paintArcusDisplay(ctx,kind,d){
 if(!['NAV','RADIO','VARIO'].includes(kind)||(kind==='NAV'&&d.navigationFrame))return false;
 const text=(value,x,y,size=32,color='#dbe3d4',align='left',weight=500)=>{
  ctx.font=`${weight} ${size}px Menlo, monospace`;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(String(value),x,y);
 };
 const line=(x,y,x2,y2,color='#344849')=>{ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();};
 const screen=(x,y,w,h,color)=>{
  ctx.fillStyle='#070c0d';ctx.fillRect(x-3,y-3,w+6,h+6);
  const gradient=ctx.createLinearGradient(x,y,x+w,y+h);gradient.addColorStop(0,color);gradient.addColorStop(1,'#101a1b');ctx.fillStyle=gradient;ctx.fillRect(x,y,w,h);
  line(x+1,y+h-1,x+w-1,y+h-1,'#425352');line(x+w-1,y+1,x+w-1,y+h-1,'#425352');
 };
 ctx.save();
 if(kind==='NAV'){
  screen(202,202,620,620,'#1b2b2d');
  text('FLIGHT',234,238,25,'#a2b7b4', 'left',600);text(`${heading(d.headingDeg)}°`,789,238,30,'#d7e3d7','right');line(228,268,796,268);
  text('IAS',235,306,28,'#a2b7b4');text(fixed(d.iasKph),235,392,110);text('km/h',239,464,29,'#9db2ae');
  line(528,292,528,670);text('ALTITUDE',558,306,24,'#a2b7b4');text(fixed(d.altitudeM),558,379,66);text('m',561,432,28,'#9db2ae');
  line(552,472,793,472);text('VERTICAL SPEED',558,511,22,'#a2b7b4');text(signed(d.varioMps),558,581,66);text('m/s',561,636,27,'#9db2ae');
  line(228,684,796,684);text('HEADING',235,708,20,'#9db2ae');
  for(let i=-3;i<=3;i++){
   const angle=Math.round(d.headingDeg/10)*10+i*10,x=512+(angle-d.headingDeg)*7;
   if(x<240||x>785)continue;
   line(x,738,x,750,'#8ca4a1');text(String(((angle%360)+360)%360).padStart(3,'0'),x,768,23,'#c4d2c6','center');
  }
  ctx.fillStyle='#d7b06d';ctx.beginPath();ctx.moveTo(512,724);ctx.lineTo(505,736);ctx.lineTo(519,736);ctx.closePath();ctx.fill();
  text(Number.isFinite(d.latitude)&&Number.isFinite(d.longitude)?`${fixed(d.latitude,5)}   ${fixed(d.longitude,5)}`:'POSITION UNAVAILABLE',512,804,21,'#96aaa5','center');
 }else if(kind==='RADIO'){
  screen(190,280,644,460,'#59664a');text('COM 8.33',225,320,30,'#b9c3a3');line(218,349,806,349,'#7d8968');
  text('ACTIVE',226,386,24,'#b9c3a3');text(fixed(d.activeMHz,3),226,461,94,'#e0e4c9');
  line(218,528,806,528,'#7d8968');text('STANDBY',226,567,24,'#b9c3a3');text(fixed(d.standbyMHz,3),226,645,82,'#cad3b5');
 }else{
  screen(324,434,376,152,'#23382c');text(signed(d.varioMps),347,483,77,'#e0e8cf');text('m/s',679,485,29,'#a9bba6','right');
  line(341,529,683,529,'#435747');text(`${fixed(d.altitudeM)} m`,512,559,34,'#bed0b7','center');
 }
 ctx.restore();return true;
}
