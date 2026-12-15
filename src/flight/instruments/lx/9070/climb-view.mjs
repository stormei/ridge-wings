import {colour,describeWind,wrap} from './soaring.mjs';
const rad=Math.PI/180;
export function climbView(c,s,{box,line,text,pos}){
 const {turn:t,wind}=s.soaring;
 box(0,478,480,252,'#f5f7f3f5');
 const cx=124,cy=601,r=87;
 function dot(x,y,r,fill,stroke){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke();
 }
 dot(cx,cy,r,'#fff','#96a9ad');
 // Heading-relative ring. Aircraft lies on the left in a right-hand turn.
 for(const p of t.sectors){
  if(!p)continue;
  const a=(p.sector*15-t.end.track)*rad;
  const x=cx+r*Math.sin(a),y=cy-r*Math.cos(a);
  dot(x,y,4+Math.min(8,Math.max(0,p.te)*2.6),colour(p.te,s.mc),'#fff');
  if(p===t.peak)dot(x,y,4.5,'#111','#111');
 }
 const x=cx-t.dir*(r+19);
 line([[x-13,cy],[x,cy-2],[x+13,cy]],'#152630',3);
 line([[x,cy-10],[x,cy+12]],'#152630',3);
 line([[x-5,cy+10],[x+5,cy+10]],'#152630',3);
 if(wind&&Math.hypot(wind.east,wind.north)>.05){
  c.save();c.translate(cx,cy-16);c.rotate(Math.atan2(wind.east,wind.north)-t.end.track*rad);
  line([[0,30],[0,-28]],'#111',5);line([[-11,-10],[0,-28],[11,-10]],'#111',5);c.restore();
 }
 text(describeWind(wind),cx,cy+37,16,'#163143',140);
 text(wind?.method??'No wind',cx,709,16,'#365466',172);
 const gain=Math.round(t.end.h-t.start.h);
 text(t.dir>0?'RIGHT TURN':'LEFT TURN',357,505,17,'#385a66');
 text(t.mean.toFixed(2)+' m/s',357,547,35,'#103344',211);
 text('Mean climb',357,577,16,'#385a66');
 text((gain>=0?'+':'')+gain+' m   /   '+t.circles+' turns',357,613,20,'#103344',214);
 text('Peak  '+t.peak.te.toFixed(1)+' m/s',357,652,21,'#103344');
 const off=wrap(t.dir*(t.peak.sector*15-t.end.track+t.dir*90));
 text(Math.round(off)%360+'° to peak',357,695,19,'#385a66');
}
