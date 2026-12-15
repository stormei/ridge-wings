// Independently drawn LCD layouts. Values and controls come from CockpitState.
const ink='#192126',paper='#d9dfda',blue='#354b69',white='#e9ece7',yellow='#e5dc65';
const text=(c,value,x,y,size=28,color=white,align='left',weight=500)=>{c.font=`${weight} ${size}px Arial,sans-serif`;c.fillStyle=color;c.textAlign=align;c.fillText(String(value),x,y);};
const signed=v=>(v>=0?'+':'')+v.toFixed(1);
const clamp=v=>Math.max(-5,Math.min(5,v));
const SEGMENTS={0:'ab cdef'.replaceAll(' ',''),1:'bc',2:'abdeg',3:'abcdg',4:'bcfg',5:'acdfg',6:'acdefg',7:'abc',8:'abcdefg',9:'abcdfg'};
function frequency(c,value,x,y){
 const digitW=83,thick=13;
 const bars={a:[10,0,63,thick],b:[74,10,thick,39],c:[74,59,thick,39],d:[10,99,63,thick],e:[0,59,thick,39],f:[0,10,thick,39],g:[10,49,63,thick]};
 for(const char of value){if(char==='.'){c.fillStyle=ink;c.fillRect(x+4,y+99,10,10);x+=26;continue;}
  const on=SEGMENTS[char]??'';for(const [name,[bx,by,w,h]]of Object.entries(bars)){c.fillStyle=on.includes(name)?ink:'#cbd3cf';c.fillRect(x+bx,y+by,w,h);}x+=digitW+12;
 }
}
export function drawRadioLCD(c,w,h,s){
 c.fillStyle=paper;c.fillRect(0,0,w,h);c.fillStyle='#c3ccc8';c.fillRect(0,0,w,6);
 text(c,'ACT',14,52,24,ink);text(c,'STB',14,210,24,ink);
 frequency(c,s.radioActive.toFixed(3),90,16);frequency(c,s.radioStandby.toFixed(3),90,171);
 c.strokeStyle='#a4afb3';c.lineWidth=2;c.beginPath();c.moveTo(12,148);c.lineTo(w-12,148);c.stroke();
 text(c,s.radioMonitor?'DUAL':'COM',w-12,50,24,ink,'right');text(c,'VOL '+Math.round(s.radioVolume*100),w-12,114,21,ink,'right');
 text(c,'MEM '+(s.radioMemory+1),w-12,h-20,21,ink,'right');
}
// LX-style knot scale: zero at nine o'clock, climb above and sink below.
export function varioScaleAngle(knots,linear=true){
 const value=Math.max(-10,Math.min(10,knots))/10;
 return Math.PI+(linear?value:Math.sign(value)*Math.sqrt(Math.abs(value)))*Math.PI*2/3;
}
export function drawVarioLCD(c,w,h,s,readings){
 c.fillStyle='#292e30';c.fillRect(0,0,w,h);
 // The authored LCD is a circular face clipped on its right side. Its UV
 // rectangle bounds only the visible segment, rather than the full circle.
 const cx=w*.645,cy=h*.5,rx=w*.645,ry=h*.49,inner=.77;
 c.save();c.translate(cx,cy);c.scale(rx,ry);
 c.fillStyle='#c8cdca';c.beginPath();c.arc(0,0,1,Math.PI/3,Math.PI*5/3);c.arc(0,0,inner,Math.PI*5/3,Math.PI/3,true);c.closePath();c.fill();c.restore();
 const ringPoint=(angle,r)=>[cx+Math.cos(angle)*rx*r,cy+Math.sin(angle)*ry*r];
 for(let i=-20;i<=20;i++){
  const angle=varioScaleAngle(i/2,s.varioLinear),major=i%4===0;
  c.strokeStyle=ink;c.lineWidth=major?4.5:2.5;c.beginPath();c.moveTo(...ringPoint(angle,.985));c.lineTo(...ringPoint(angle,major?.91:.95));c.stroke();
  if(major){const [x,y]=ringPoint(angle,.865);text(c,Math.abs(i/2),x,y+12,38,ink,'center',500);}
 }
 const value=s.varioMode==='NETTO'?readings.netto:s.verticalSpeed,knots=value*1.94384449;
 const marker=(reading,color,halfWidth)=>{const angle=varioScaleAngle(reading,s.varioLinear);c.fillStyle=color;c.beginPath();c.moveTo(...ringPoint(angle,.775));c.lineTo(...ringPoint(angle-halfWidth,.997));c.lineTo(...ringPoint(angle+halfWidth,.997));c.closePath();c.fill();};
 marker(s.mc*1.94384449,'#bd4538',.04);marker(knots,'#3548c6',.045);
 text(c,s.varioMode,cx,174,22,'#aeb9bd','center');
 text(c,knots.toFixed(1),cx,292,116,white,'center',400);text(c,'kts',w-13,294,23,'#b9c4c8','right');
 text(c,Math.round(s.speed/1.852),cx,415,92,white,'center',400);text(c,'IAS kt',cx,443,17,'#b9c4c8','center');
 text(c,'MC '+s.mc.toFixed(1)+' m/s',cx,493,22,'#c1cacc','center');
 text(c,Math.round(s.altitude)+' m',cx,526,23,'#c1cacc','center');
 text(c,'VOL '+Math.round(s.varioVolume*100)+'  '+(s.negativeTone?'±':'+')+'  '+(s.varioLinear?'LIN':'EXP'),cx,555,18,'#aeb9bd','center');
}
export {drawNavigationLCD,navWaypoint} from '../../src/flight/instruments/lx/navigation-renderer.js';
