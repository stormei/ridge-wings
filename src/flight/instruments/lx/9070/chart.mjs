import {taskSection,clock,raceStats} from './racing.mjs';
import {paintBoundaries} from './region.mjs';
import {BJORLI_VEGETATION_EXCLUSIONS as vectors} from '../../../../scenery/bjorli/bjorli-vegetation-exclusions.js';
import {LESJASKOGSVATNET_WATER as water} from '../../../../scenery/bjorli/bjorli-water-data.js';
import {terrainSheet} from './terrain-sheet.mjs';
import {relative,fitWidth,reliefPixels} from './relief.mjs';
import {trainingZone} from './route.mjs';
import {climbView} from './climb-view.mjs';
import {colour,describeWind} from './soaring.mjs';
import {section,glide,drawProfile} from './navigation.mjs';
const rad=Math.PI/180;
const read=(v,d=0)=>Number.isFinite(v)?v.toFixed(d):'—';
import {vectorLayer} from './panel-vectors.mjs';
// Hatching identifies uncovered map edges. Zooming or panning must not
// change the terrain assessment at the aircraft or along the glide path.
export function terrainNotice(height,frame,solution){
 if(!Number.isFinite(height(frame.x,frame.z)))return 'NO TERRAIN AT AIRCRAFT';
 if(solution?.gap)return 'ROUTE TERRAIN INCOMPLETE';
 return '';
}
export function chart(settings){
 const drawVectors=settings.bjorli?vectorLayer(water,vectors.roads):null;
 // Six full-resolution relief tiles, roughly 9.4 MiB of RGBA storage.
 // Snap the grid in world space so the sampled heights do not depend on frame rate.
 const tiles=new Map(),paintTerrain=terrainSheet();
 function layer(frame,range){
  const span=range*2000,s=settings,step=span/20;
  const f={x:Math.round(frame.x/step)*step,z:Math.round(frame.z/step)*step};
  const revision=drawVectors?paintTerrain.update(span,f.x,f.z,s):0;
  const key=[revision,s.terrain,s.roads,s.water,span,f.x,f.z].join('|');
  if(tiles.has(key)){
   const cached=tiles.get(key);tiles.delete(key);tiles.set(key,cached);
   return cached;
  }
  const size=640,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const g=canvas.getContext('2d');
  if(drawVectors){
   paintTerrain.paint(g,span,f.x,f.z,s);
   drawVectors(g,range,size/span,f,s);
  }else{
   // Other departures use the local scenery sampler, never the ENLB atlas.
   const grid=document.createElement('canvas');
   grid.width=grid.height=96;
   grid.getContext('2d').putImageData(new ImageData(reliefPixels(96,span,f.x,f.z,s.provider.height,s),96),0,0);
   g.drawImage(grid,0,0,size,size);
  }
  const tile={...f,canvas};
  if(tiles.size>=6)tiles.delete(tiles.keys().next().value);
  tiles.set(key,tile);
  return tile;
 }
 function draw(c,s){
  const f=s.frame,n=s.nav,t=s.target;
  const pan=s.menu==="PAN"?s.pan:null,origin=pan??f;
  const climbing=!pan&&s.soaring.active&&s.mode<=2;
  const task=s.mode===2,stats=task?raceStats(s):null;
  const page=climbing||pan?0:task?[0,1,1,2,0][s.page]:s.page;
  if(!s.bus||s.stage!=='run'||s.mode>2||(s.mode===1&&page)||!n.fix)return false;
  const angle=pan?pan.angle:s.goalUp&&n.bearing!=null?n.bearing:s.rotation;
  const end=climbing?478:[730,660,504][page],cy=(42+end)/2;
  // Auto frame remaining cylinders including the far edge of each zone.
  const fit=p=>{
   const r=task?p.radius??0:0;
   return Math.max(...[-r,r].flatMap(x=>[-r,r].map(z=>
    fitWidth(p.x-f.x+x,p.z-f.z+z,angle,(cy-103)/480))));
  };
  const range=pan?pan.range:climbing?settings.thermal.width:settings.auto&&t?
   (task?Math.max(fit(t),...s.course.legs.slice(s.course.index+1).map(fit)):fit(t)):s.range;
  if(!pan)s.displayWidth=range;
  const k=.48/range,cos=Math.cos(angle*rad),sin=Math.sin(angle*rad);
  const pos=(x,z,f=origin)=>[240+k*((x-f.x)*cos+(z-f.z)*sin),cy+k*((z-f.z)*cos-(x-f.x)*sin)];
  const line=(points,color,w)=>{c.beginPath();for(const xy of points)c.lineTo(...xy);c.strokeStyle=color;c.lineWidth=w;c.stroke()};
  const box=(x,y,w,h,color='#102331e8')=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const text=(value,x,y,size,color='white',max=480,outline=false)=>{
   c.font='bold '+size+'px Arial';c.textAlign='center';c.textBaseline='middle';
   if(outline){c.strokeStyle='#ffffffd9';c.lineWidth=3;c.strokeText(value,x,y,max)}
   c.fillStyle=color;c.fillText(value,x,y,max);
  };
  const tile=layer(origin,range);
  c.save();box(0,0,480,800,'white');
  c.save();c.translate(...pos(tile.x,tile.z));c.rotate(-angle*rad);c.drawImage(tile.canvas,-480,-480,960,960);c.restore();
  paintBoundaries(c,pos,origin,range*1100,null,settings.sectors);
  if(settings.thermal.zone){
   const zone=trainingZone;
   c.beginPath();c.arc(...pos(zone.x,zone.z),zone.radius*k,0,Math.PI*2);
   c.fillStyle='#ca465422';c.fill();c.strokeStyle='#aa3853';c.lineWidth=2;c.stroke();
   const [x,y]=pos(zone.x,zone.z);if(x>=0&&x<=480&&y>=64&&y<end)text('SIM 1100–1650 m',Math.min(395,Math.max(85,x)),y-12,15,'#94304e',155,true);
  }
  if(s.mode===2){
   const legs=s.course.legs;
   line(legs.map(p=>pos(p.x,p.z)),'#6a409b',2);
   for(const [i,p] of legs.entries()){
    c.beginPath();c.arc(...pos(p.x,p.z),k*(p.radius??0),0,Math.PI*2);
    c.fillStyle=i===s.course.index?'#1379e042':'#3778c222';c.fill();
    c.strokeStyle=i===s.course.index?'#004cba':'#4566a2';c.lineWidth=2;c.stroke();
   }
  }
  if(climbing&&settings.path){
   const path=s.soaring.turn.path;
   for(let i=1;i<path.length;i++){
    const p=path[i],prev=path[i-1];
    line([pos(prev.x,prev.z),pos(p.x,p.z)],colour(p.te,s.mc),5);
   }
  }
  if(!climbing&&settings.path&&s.history.length>1)line(s.history.map(p=>pos(p.x,p.z)),'#374449',2);
  c.save();c.beginPath();c.rect(0,42,480,end-42);c.clip();
  if(!pan&&settings.track&&n.track!=null)line([[240,cy],[240+580*Math.sin((n.track-angle)*rad),cy-580*Math.cos((n.track-angle)*rad)]],'#66686d',2.6);
  if(t&&n.bearing!=null){
   const goal=pos(t.x,t.z);
   line([pos(f.x,f.z),goal],'#c2008a',3.5);
   c.beginPath();c.arc(...goal,10,0,2*Math.PI);c.strokeStyle='#a20976';c.lineWidth=3;c.stroke();
  }
  const marked=new Set();
  for(const p of [...(s.mode===2?s.course.legs:[]),...(f.airports??[]),...(s.mode===2?[]:f.points??f.taskPoints??[])]){
   const position=p.x+','+p.z;
   if(marked.has(position))continue;
   marked.add(position);
   const [x,y]=pos(p.x,p.z);
   if(x<0||x>480||y<45||y>end-12)continue;
   box(x-4,y-4,8,8,'#25376f');
   if(range<=settings.labels){
    const tx=Math.max(65,Math.min(415,x)),ty=Math.max(58,Math.abs(x-240)<70&&Math.abs(y-cy)<48?cy-62:y-18);
    if(Math.hypot(tx-x,ty-y)>24)line([[x,y],[tx,ty+8]],'#23374b',1);
    text(p.name,tx,ty,17,'#182d50',125,true);
   }
  }
  c.save();c.translate(...pos(f.x,f.z));c.rotate(((n.heading??0)-angle)*rad);
  for(const [color,w] of [['white',8],['#122230',4]]){
   line([[-31,0],[0,-3],[31,0]],color,w);line([[0,-17],[0,21]],color,w);line([[-10,19],[10,19]],color,w);
  }c.restore();
  c.save();c.translate(36,89);c.rotate(-angle*rad);
  line([[-10,8],[0,-12],[10,8]],'#142338',4);line([[0,-12],[0,18]],'#142338',3);text('N',0,-25,16,'#102331',24,true);c.restore();
  const turn=relative(n.bearing,n.track);
  if(turn!==null)text(read(Math.abs(turn))+'° '+(Math.abs(turn)<.5?'↑':turn>0?'→':'←'),240,70,30,'#17253b',145,true);
  c.restore();
  box(0,0,480,42,'#080909da');
  text(n.fix+'D',24,21,19,n.fix===3?'#80ed91':'#ffbf52');
  for(let i=0;i<n.bars;i++)box(45+7*i,30-i*3-5,5,5+i*3,n.fix===3?'#80ed91':'#ffbf52');
  text(climbing?'THERMAL':['Apt','Wpt','Tsk'][s.mode]+': '+(t?.name??'—'),221,22,22,'white',250);
  text('MC '+read(s.mc,1),414,22,20,'#ffe390',110);
  const g=settings.solution;
  const notice=terrainNotice(settings.provider.height,f,g);
  if(notice){box(100,102,280,31);text(notice,240,118,16,'#ffdb8a',270)}
  if(!s.northUp&&n.track==null)text('N UP',36,133,15,'#132b36',54,true);
  text((settings.auto&&!climbing&&!pan?'a ':'')+read(range/5,2)+' km',409,end-39,18,'#1a2535',132,true);
  line([[361,end-29],[361,end-21],[457,end-21],[457,end-29]],'#19263c',3);
  text(describeWind(settings.wind),79,end-31,16,'#203341',150,true);
  if(g){
   const color=g.status==='Reachable'?'#8dfac3':'#ffc590';
   const y=cy-54;
   box(391,y,89,111);
   text('CAS '+Math.round(g.cas),435,y+14,16,'white',83);
   text('MC '+g.mc.toFixed(1),435,y+37,18,'#ffe390',83);
   for(let i=0;i<Math.abs(g.chevrons);i++){
    const x=435+(i-(Math.abs(g.chevrons)-1)/2)*12;
    line([[x-5,y+60],[x,y+60-6*Math.sign(g.chevrons)],[x+5,y+60]],color,2);
   }
   text((g.margin>=0?'+':'')+read(g.margin),435,y+85,25,color,84);
   if(g.status!=='Reachable'&&g.status!=='Coverage gap'){
    box(110,141,260,32,'#862438');text(g.status.toUpperCase(),240,157,18);
   }
   if(g.hit){
    const [hx,hy]=pos(g.hit.x,g.hit.z);c.strokeStyle='#d60018';c.lineWidth=4;c.strokeRect(hx-8,hy-8,16,16);
   }
   if(g.conflict!==null){
    const [x,y]=pos(f.x+(t.x-f.x)*g.conflict,f.z+(t.z-f.z)*g.conflict);
    c.strokeStyle='#e00017';c.lineWidth=4;c.strokeRect(x-8,y-8,16,16);
   }
  }
  if(task&&s.course.inside){box(86,196,308,42,'#0b171ee0');text('Inside start zone',240,218,22)}
  if(climbing)climbView(c,s,{box,line,text,pos});
  const ratio=glide(s.history);
  if(page===2)drawProfile(c,{box,line,text},task?taskSection(g,settings.provider.height):section(f,t,settings.provider.height),n.msl,ratio,g);
  function row(y,labels,values,bounds){
   box(0,y,480,70,'#101010de');
   labels.forEach((title,i)=>{
    const x=(bounds[i]+bounds[i+1])/2,w=bounds[i+1]-bounds[i]-5;
    text(title,x,y+16,16,'#f1f1ee',w);text(values[i],x,y+47,29,'white',w);
   });
  }
  if(task&&page===1&&s.page===2)row(660,['Tsk.Sp km/h','tReq.Sp km/h','tRemain'],[read(stats.speed,1),read(stats.required,1),clock(stats.remaining)],[0,160,320,480]);
  else if(task&&page===1)row(660,['Netto','Trk','GS km/h','tDis km','tskE'],[read(f.nettoMps,1),read(n.track)+'°',read(n.gs==null?null:n.gs*3.6),read(stats.left/1000,1),read(g?.reqE,1)],[0,92,184,284,390,480]);
  else if(page===1)row(730,['Net m/s','Trk °T','GS km/h','AGL m','Opt km'],
   [read(f.nettoMps,1),n.track==null?'—':String(Math.round(n.track)%360),read(n.gs==null?null:n.gs*3.6),read(n.agl),'—'],
   [0,96,192,288,384,480]);
  const labels=['Thermal','Brg °T','Dis km','Alt m','reqE','E'];
  const values=[read(climbing?s.soaring.turn.mean:s.soaring.climbs.at(-1)?.mean,1),n.bearing==null?'—':String(Math.round(n.bearing)%360),read(n.distance==null?null:n.distance/1000,1),read(n.msl),read(g?.reqE,1),read(ratio,1)];
  const bounds=[0,92,168,252,350,423,480];
  row(!task&&page===1?660:730,labels,values,bounds);
  c.restore();return true;
 };
 draw.dispose=paintTerrain.dispose;
 return draw;
}
