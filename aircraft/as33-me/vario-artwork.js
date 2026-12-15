// Independent high-resolution metric variometer artwork; telemetry stays in m/s.
const scaleSweep=Math.PI*.63;
export function as33VarioAngle(value){return Math.PI+Math.max(-5,Math.min(5,value))/5*scaleSweep;}
export function drawAS33Vario(ctx,w,h,{varioMps,nettoMps,altitudeM}){
 const cx=w*.51,cy=h*.5,r=w*.459,inner=r*.78;
 ctx.fillStyle='#101629';ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#9db6ee';ctx.beginPath();ctx.arc(cx,cy,r,Math.PI-scaleSweep,Math.PI+scaleSweep);ctx.arc(cx,cy,inner,Math.PI+scaleSweep,Math.PI-scaleSweep,true);ctx.closePath();ctx.fill();
 const label=(value,x,y,size,color='#e5eceb',align='center')=>{ctx.font=`400 ${size}px Arial,sans-serif`;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(value,x,y);};
 for(let i=-25;i<=25;i++){
  const a=as33VarioAngle(i/5),major=i%5===0;
  ctx.strokeStyle='#263238';ctx.lineWidth=major?w*.004:w*.0018;ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*r*.98,cy+Math.sin(a)*r*.98);ctx.lineTo(cx+Math.cos(a)*r*(major?.92:.95),cy+Math.sin(a)*r*(major?.92:.95));ctx.stroke();
  if(major)label(String(Math.abs(i/5)),cx+Math.cos(a)*r*.875,cy+Math.sin(a)*r*.875+w*.014,w*.045,'#263238');
 }
 const angle=as33VarioAngle(varioMps);ctx.fillStyle='#345ec7';ctx.beginPath();ctx.moveTo(cx+Math.cos(angle)*inner,cy+Math.sin(angle)*inner);for(const a of [angle-.026,angle+.026])ctx.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r);ctx.closePath();ctx.fill();
 const signed=value=>(value>=0?'+':'')+value.toFixed(1);
 const readout=cx-w*.062;
 label('VARIO',readout,h*.28,w*.035,'#aabec8');label(signed(varioMps),readout,h*.385,w*.125);label('m/s',readout+w*.16,h*.385,w*.031);
 label('NETTO',readout,h*.49,w*.031,'#aabec8');label(Number.isFinite(nettoMps)?signed(nettoMps):'—',readout,h*.575,w*.09);
 label('ALTITUDE',readout,h*.68,w*.029,'#aabec8');label(Math.round(altitudeM)+' m',readout,h*.76,w*.072);
}
