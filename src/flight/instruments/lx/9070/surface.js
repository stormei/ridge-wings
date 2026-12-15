import {drawKeys} from './mouse-keys.mjs';
import {modes,project} from './computer.js';
const ink='#102435',cyan='#88e4f4',white='#fff',gold='#ffe384',pink='#a30069';
const fmt=(x,d=0)=>Number.isFinite(x)?x.toFixed(d):'—';
const angle=x=>x==null?'—':String(Math.round(x)%360).padStart(3,'0')+'°';
const tiles=new WeakMap();
// A north-up overscan tile follows the aircraft in world space; rotate only at composition.
function relief(s){
 const f=s.frame,span=s.range*2000,old=tiles.get(s);
 if(old&&old.span===span&&old.source===f.mapTerrain&&old.water===f.mapWater&&
  Math.hypot(f.x-old.x,f.z-old.z)<span*.05)return old;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=640;
 const c=canvas.getContext('2d'),k=640/span,X=x=>320+(x-f.x)*k,Y=z=>320+(z-f.z)*k;
 const grid=document.createElement('canvas');grid.width=grid.height=80;
 const g=grid.getContext('2d'),img=g.createImageData(80,80);
 const h=new Float32Array(6400),palette=[[122,172,128],[188,206,145],[225,214,160],[199,165,128],[168,147,132],[225,224,219]];
 let voids=false;
 for(let i=0;i<h.length;i++){
  const u=i%80,v=i/80|0;
  const a=f.mapTerrain?.(f.x+(u-39.5)*span/80,f.z+(v-39.5)*span/80);
  h[i]=Number.isFinite(a)?a:NaN;
  if(!Number.isFinite(a)){voids=true;img.data.set([156,161,168,255],4*i);continue}
  const q=Math.max(0,Math.min(4.999,(a+(f.mapGeography?.elevationM??0))/425)),j=q|0;
  const slope=(u&&v?(h[i-1]-h[i-80])*80/span:0)||0;
  const shade=Math.min(1.17,Math.max(.69,1+.37*slope));
  for(let b=0;b<3;b++)img.data[4*i+b]=shade*(palette[j][b]+(q-j)*(palette[j+1][b]-palette[j][b]));
  img.data[4*i+3]=255;
 }
 g.putImageData(img,0,0);c.drawImage(grid,0,0,640,640);
 c.fillStyle='#72bed8';c.strokeStyle='#397e96';
 for(const p of f.mapWater??[]){
  c.beginPath();for(const ring of [p.outer,...(p.holes??[])]){
   for(const [x,z] of ring??[])c.lineTo(X(x),Y(z));c.closePath();
  }c.fill('evenodd');c.stroke();
 }
 c.beginPath();
 for(const {x0,z0,x1,z1,bounds:b} of f.mapGeography?.roads??[]){
  if(b&&(X(b[2])<0||X(b[0])>640||Y(b[3])<0||Y(b[1])>640))continue;
  c.moveTo(X(x0),Y(z0));c.lineTo(X(x1),Y(z1));
 }
 c.lineWidth=3;c.strokeStyle='#aa835a';c.stroke();c.lineWidth=1.5;c.strokeStyle='#fff4d2';c.stroke();
 const tile={canvas,x:f.x,z:f.z,span,source:f.mapTerrain,water:f.mapWater,voids};tiles.set(s,tile);return tile;
}
export function render(c,s){
 const f=s.frame,n=s.nav,mode=modes[s.mode],rot=s.northUp?0:n.track??0;
 const box=(x,y,w,h,color=ink)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
 const text=(v,x,y,size=22,color=white,width=450,align='center')=>{
  c.fillStyle=color;c.font='bold '+size+'px Arial';c.textBaseline='middle';c.textAlign=align;c.fillText(String(v),x,y,width);
 };
 const path=(p,color,w,fill=false)=>{c.beginPath();for(const [x,y] of p)c.lineTo(x,y);
  if(fill){c.fillStyle=color;c.fill()}else{c.lineWidth=w;c.strokeStyle=color;c.stroke()}};
 const arrow=(x,y,a,color,size=1)=>{
  c.save();c.translate(x,y);c.rotate(a*Math.PI/180);c.scale(size,size);
  path([[0,-18],[11,13],[0,7],[-11,13]],color,0,true);c.restore();
 };
 const key=(i,label)=>{const x=i%4*120,y=i>3?751:1;box(x+1,y,118,48,'#225170');text(label,x+60,y+25,19,white,110)};
 box(0,0,480,800,'#000');
 if(!s.bus||s.stage==='off')return;
 box(0,0,480,800);
 if(s.stage!=='run'){
  text('LX9070',240,246,64);text('GEN 4    /    SIMULATION',240,300,19,cyan);
  const profile=s.stage==='profile',elev=s.stage==='elevation';
  text(({loader:'Boot loader',kernel:'Linux kernel',filesystem:'File system',version:'9.55 reference  ·  No IGC ID',profile:'Select profile',elevation:'Confirm field elevation'})[s.stage],240,403,30);
  if(profile||elev){
   text(profile?['Local pilot','Guest'][s.profileIndex]:fmt(s.elevation)+' m MSL',240,465,32,gold);
   key(0,'OK');if(profile)text('PAGE   /   Change pilot',240,680,21,cyan);
  }else box(38,484,404*(s.tick-s.start)/1200,5,cyan);
  return;
 }
 if(!s.config.draw(c,s)){
 const target=s.target,pt=p=>project(p.x-f.x,p.z-f.z,s.range,rot);
 if(s.mode<2&&!s.page&&n.fix){
  c.save();c.beginPath();c.rect(0,80,480,624);c.clip();
  const tile=relief(s),[u,v]=pt(tile);
  c.save();c.translate(u,v);c.rotate(-rot*Math.PI/180);c.drawImage(tile.canvas,-480,-480,960,960);c.restore();
  for(const p of f.mapGeography?.places??[]){
   const [x,y]=pt({x:p.east,z:-p.north});
   if(x<78||x>402||y<168||y>604||Math.hypot(x-240,y-422)<70)continue;
   box(x-72,y-11,144,22,'#ffffffe8');text(p.name,x,y+1,16,ink,138);
  }
  if(s.history.length>1)path(s.history.map(pt),'#36434a',3);
  if(n.track!=null){
   const a=(n.track-rot)*Math.PI/180;
   c.setLineDash([9,6]);path([[240,422],[240+450*Math.sin(a),422-450*Math.cos(a)]],'#555e65',3);c.setLineDash([]);
  }
  for(const p of [...(f.airports??[]),...(f.taskPoints??[])]){
   const [x,y]=pt(p);if(x<0||x>480||y<80||y>704)continue;
   c.beginPath();c.arc(x,y,7,0,2*Math.PI);c.fillStyle=white;c.fill();c.strokeStyle=ink;c.lineWidth=3;c.stroke();
  }
  if(n.distance!=null){
   const [x,y]=pt(target);path([[240,422],[x,y]],pink,4);
   c.beginPath();c.arc(x,y,11,0,2*Math.PI);c.strokeStyle=pink;c.lineWidth=4;c.stroke();
  }
  c.save();c.translate(240,422);c.rotate(((n.heading??0)-rot)*Math.PI/180);
  const plane=[[0,-24],[4,-18],[4,-6],[39,0],[39,4],[3,3],[2,18],[12,21],[12,24],[0,22],[-12,24],[-12,21],[-2,18],[-3,3],[-39,4],[-39,0],[-4,-6],[-4,-18],[0,-24]];
  path(plane,ink,4);path(plane,white,0,true);c.restore();c.restore();
  box(12,94,64,72);arrow(44,130,-rot,white);text('N',44,105,15,cyan);
  box(8,624,84,54);text('WIND',50,640,15,cyan);text('—',50,662);
  box(418,362,58,56);text('GLD',447,378,15,cyan);text('—',447,401);
  box(330,622,140,60);text(fmt(s.range/5,2)+' km',400,643,21);
  path([[356,659],[356,668],[452,668],[452,659]],white,3);
  if(tile.voids){box(131,580,218,34);text('TERRAIN GAPS',240,598,18,gold)}
 }else if(s.mode>=2)text(mode+'   /   Unavailable',240,385,30,gold);
 else if(!n.fix)text('POSITION LOST',240,392,34,'#ff9988');
 else{
  [['Track',angle(n.track)],['Heading',angle(n.heading)],['CAS',fmt(n.cas,1)+' kt'],['TAS',fmt(n.tas,1)+' kt'],['AGL',fmt(n.agl)+' m'],['GPS',fmt(n.gps)+' m'],['ETE',fmt(n.ete)+' s'],['Pressure altitude',fmt(n.pressure)+' m']].forEach(([k,v],i)=>{
   box(20,108+70*i,440,66,'#1b384e');text(k,36,142+70*i,23,cyan,212,'left');text(v,440,142+70*i,30,white,200,'right');
  });
 }
 box(0,0,480,80);text(mode,12,22,22,cyan,72,'left');text(target?.name??'—',94,22,24,white,272,'left');
 text(s.northUp?'NORTH UP':n.track==null?'N FALLBACK':'TRACK UP',12,58,17,white,145,'left');
 if(n.track!=null&&n.bearing!=null)arrow(240,54,n.bearing-n.track,gold,.86);
 text('MC '+fmt(s.mc,1),366,58,19,gold,100,'right');
 const color=['#ff887e',null,'#ffb04b','#71ed98'][n.fix];
 text(n.fix?n.fix+'D':'NO FIX',432,22,19,color,90);
 for(let i=0;i<n.bars;i++)box(392+i*13,69-i*4-7,9,7+i*4,color);
 box(0,704,480,96);
 ['GS km/h','ALT m','DIS km','BRG °T'].forEach((l,i)=>{
  const x=60+120*i;box(i*120,704,1,96,'#456171');text(l,x,728,18,cyan);
  text([fmt(n.gs==null?null:n.gs*3.6),fmt(n.msl),fmt(n.distance==null?null:n.distance/1000,1),angle(n.bearing)][i],x,770,34,white,112);
 });
 }
 if(s.toast){box(146,175,188,46);text(s.toast,240,198)}
 if(drawKeys(c,s,box,text))return;
 if(s.labels){
  box(0,0,480,80);box(0,704,480,96);
  text(mode+'    /    '+(s.target?.name??'—'),240,65,18);
  text('SOFTKEYS    '+(s.bank+1)+' / 2',240,728,17,cyan);
  const keys=s.bank?[s.mode<2?'FIELDS':'','','','OFF']:[s.mode===6?'GOTO':s.mode===4||s.list.length?'SELECT':'','MC',s.mode===6?'SORT':s.mode<2?'ORIENT':'','OFF'];
  keys.forEach((l,i)=>{if(l)key(i,l)});key(7,'MORE');
 }
 if(s.menu){
  box(0,0,480,80);box(0,704,480,96);box(20,196,440,408,white);box(23,199,434,402);
  key(0,s.menu==='MC'?'CLOSE':'OK');key(7,'CANCEL');
  text(s.menu==='OFF'?'Shut down?':s.menu==='MC'?'MacCready':'Select  /  '+mode,240,253,30,cyan);
  if(s.menu==='MC')text(fmt(s.edit,1)+' m/s',240,395,56);
  if(s.menu==='SELECT'){
   const start=Math.max(0,s.focus-2);
   s.list.slice(start,start+5).forEach((p,i)=>{
    const y=310+49*i,sel=i+start===s.focus;
    if(sel)box(34,y-22,412,44,gold);
    text(p.name,46,y,21,sel?ink:white,275,'left');text(p.id??i+start+1,433,y,16,sel?ink:cyan,96,'right');
   });
   if(!s.list.length)text('No entries',240,396);
  }
  text(s.menu==='OFF'?'OK confirms   /   CANCEL returns':'PAGE   /   Adjust selection',240,572,18,cyan);
 }
}
