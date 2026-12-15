import {projectNavigationPoint,navigationFlightData} from './map-geography.js';
// Shared LX-family presentation. The 600 x 900 layout is scaled to each installation.
const reliefCache=new WeakMap();
const blue='#354b69',white='#e9ece7',yellow='#e5dc65';
const text=(c,value,x,y,size=28,color=white,align='left',weight=500)=>{c.font=`${weight} ${size}px Arial,sans-serif`;c.fillStyle=color;c.textAlign=align;c.fillText(String(value),x,y);};
const signed=v=>(v>=0?'+':'')+v.toFixed(1);
// Hypsometric land colours are independent of flight altitude. Blue remains
// reserved for mapped water on the LX9070; absent terrain stays neutral.
export function navigationTerrainColor(t,shade=0,palette='blue'){
 if(palette!=='aviation'){const ridge=Math.max(0,(t-.35)/.65);return [22+ridge*16+shade,57+ridge*54+shade,116-ridge*54+shade].map(Math.round);}
 const stops=[[0,[117,151,99]],[.32,[164,178,116]],[.62,[192,177,131]],[1,[219,208,183]]];
 t=Math.max(0,Math.min(1,t));
 for(let i=1;i<stops.length;i++)if(t<=stops[i][0]){
  const [a,ca]=stops[i-1],[b,cb]=stops[i],u=(t-a)/(b-a);
  return ca.map((v,k)=>Math.round(Math.max(0,Math.min(255,v+(cb[k]-v)*u+shade))));
 }
}
export function navWaypoint(s){
 const points=s.taskPoints??[],p=points.length?points[s.waypoint%points.length]:null;
 return {name:p?.name??s.airportCode??(!s.inGame?['HOME','TP1','FINISH'][s.waypoint%3]:'HOME'),east:p?.x??0,north:p?-p.z:0};
}
function terrainRelief(c,s,range){
 if(typeof s.mapTerrain!=='function'||typeof document==='undefined')return null;
 let tile=reliefCache.get(c);const now=Date.now();
 if(tile&&tile.palette===s.mapPalette&&tile.range===range&&Math.hypot(s.east-tile.east,s.north-tile.north)<range*.08&&now-tile.time<5000)return tile;
 const canvas=tile?.canvas??document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d'),values=[];
 for(let y=0;y<64;y++)for(let x=0;x<64;x++)values.push((Number(s.mapTerrain(s.east+(x/63*2-1)*range,-s.north+(y/63*2-1)*range))||0)+(s.mapGeography?.elevationM??0));
 const low=Math.min(...values),high=Math.max(...values),span=Math.max(150,high-low);
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const i=y*64+x,t=(values[i]-low)/span,slope=((values[Math.max(0,i-1)]-values[Math.min(4095,i+1)])+(values[Math.max(0,i-64)]-values[Math.min(4095,i+64)]))*.025;
  const shade=Math.max(-20,Math.min(20,slope));
  ctx.fillStyle=`rgb(${navigationTerrainColor(t,shade,s.mapPalette).join(',')})`;ctx.fillRect(x,y,1,1);
 }
 const contours=[];const interval=Math.max(100,Math.ceil((high-low)/1000)*100);
 for(let height=Math.ceil(low/interval)*interval;height<=high;height+=interval)for(let y=0;y<63;y++)for(let x=0;x<63;x++){
  const corners=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]],hits=[];
  for(let edge=0;edge<4;edge++){const a=corners[edge],b=corners[(edge+1)%4],va=values[a[1]*64+a[0]],vb=values[b[1]*64+b[0]];if((va<height)===(vb<height))continue;const t=(height-va)/(vb-va);hits.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  if(hits.length>=2)for(let i=0;i+1<hits.length;i+=2)contours.push({height,a:hits[i],b:hits[i+1]});
 }
 tile={canvas,contours,east:s.east,north:s.north,range,time:now,palette:s.mapPalette};reliefCache.set(c,tile);return tile;
}
function drawLayout(c,w,h,s){
 const target=navWaypoint(s),flight=navigationFlightData(s,target),heading=((s.heading%360)+360)%360,range=s.zoom*1000;
 const top=91,bottom=848,cx=w*.56,cy=638,scale=(bottom-top)/range,geo=s.mapGeography;
 const project=(east,north)=>projectNavigationPoint(s,east,north,scale,cx,cy);
 const point=(east,north)=>[(east-s.east)*scale,-(north-s.north)*scale];
 const view=[s.east-range,-s.north-range,s.east+range,-s.north+range];
 const visible=b=>b[0]<view[2]&&b[2]>view[0]&&b[1]<view[3]&&b[3]>view[1];
 c.fillStyle=blue;c.fillRect(0,0,w,h);
 c.save();c.beginPath();c.rect(0,top,w,bottom-top);c.clip();
 c.fillStyle=s.mapPalette==='aviation'&&s.mapStyle===0?'#bac3a4':['#163c7a','#345532','#153d57'][s.mapStyle];c.fillRect(0,top,w,bottom-top);
 c.translate(cx,cy);if(!s.navNorthUp)c.rotate(-heading*Math.PI/180);
 const relief=s.mapStyle===0?terrainRelief(c,s,range):null;
 if(relief){const [rx,ry]=point(relief.east-range,relief.north+range);c.drawImage(relief.canvas,rx,ry,2*range*scale,2*range*scale);}
 const landColors={forest:'#28712988',agriculture:'#568e294d',urban:'#afa56b66',grass:'#4f992955',wetland:'#1c6c7588'};
 for(const shape of geo?.land??[]){if(!visible(shape.bounds))continue;c.fillStyle=landColors[shape.type];c.beginPath();shape.ring.forEach(([east,south],i)=>{const [x,y]=point(east,-south);i?c.lineTo(x,y):c.moveTo(x,y);});c.closePath();c.fill();}
 if(relief){c.strokeStyle=s.mapPalette==='aviation'?'#655a3544':'#91b75844';c.lineWidth=1;c.beginPath();for(const line of relief.contours){for(const [i,p]of [line.a,line.b].entries()){const [x,y]=point(relief.east+(p[0]/63*2-1)*range,relief.north-(p[1]/63*2-1)*range);i?c.lineTo(x,y):c.moveTo(x,y);}}c.stroke();}
 c.fillStyle=['#174da7','#1c58a4','#155c99'][s.mapStyle];c.strokeStyle='#5a92bc';c.lineWidth=2;
 for(const polygon of s.mapWater??[]){c.beginPath();for(const ring of [polygon.outer,...(polygon.holes??[])]){if(!ring?.length)continue;ring.forEach(([east,south],i)=>{const [x,y]=point(east,-south);i?c.lineTo(x,y):c.moveTo(x,y);});c.closePath();}c.fill('evenodd');c.stroke();}
 // Road casing and centre strokes remain a fixed readable width as the map zooms.
 for(const road of geo?.roads??[]){if(!visible(road.bounds))continue;const a=point(road.x0,-road.z0),b=point(road.x1,-road.z1);c.setLineDash(road.unpaved?[5,5]:[]);
  c.strokeStyle=road.unpaved?'#77745b':'#b7b88a';c.lineWidth=road.unpaved?1:4;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
  if(!road.unpaved){c.strokeStyle=road.width>=5?'#e5b567':'#879e9c';c.lineWidth=road.width>=5?1.8:1;c.stroke();}
 }c.setLineDash([]);
 if(!geo){c.strokeStyle='#94a9bb33';c.lineWidth=1;const step=range/4;for(let i=-4;i<=4;i++){const [x]=point(Math.round(s.east/step)*step+i*step,s.north),[,y]=point(s.east,Math.round(s.north/step)*step+i*step);c.beginPath();c.moveTo(x,-1200);c.lineTo(x,1200);c.moveTo(-1200,y);c.lineTo(1200,y);c.stroke();}}
 if(geo?.airport){const a=geo.airport.heading*Math.PI/180,half=geo.airport.length/2,from=point(-Math.sin(a)*half,-Math.cos(a)*half),to=point(Math.sin(a)*half,Math.cos(a)*half);c.strokeStyle='#f1e8b9';c.lineWidth=9;c.beginPath();c.moveTo(...from);c.lineTo(...to);c.stroke();c.strokeStyle='#333f4c';c.lineWidth=4;c.stroke();}
 c.strokeStyle='#9ed7d3';c.lineWidth=2;c.beginPath();(s.navTrail??[]).forEach((p,i)=>{const [x,y]=point(p.x,-p.z);i?c.lineTo(x,y):c.moveTo(x,y);});c.stroke();
 const tasks=s.taskPoints??[];if(tasks.length){c.strokeStyle='#e98ccb';c.lineWidth=2;c.beginPath();tasks.forEach((p,i)=>{const [x,y]=point(p.x,-p.z);i?c.lineTo(x,y):c.moveTo(x,y);});c.stroke();}
 const [tx,ty]=point(target.east,target.north),course=flight.distanceKm>.01?[tx,ty]:[Math.sin(heading*Math.PI/180)*range*scale,-Math.cos(heading*Math.PI/180)*range*scale];
 c.strokeStyle='#ec62bd';c.lineWidth=4;c.beginPath();c.moveTo(0,0);c.lineTo(...course);c.stroke();
 c.strokeStyle='#f4e898';c.lineWidth=2;c.setLineDash([12,8]);c.beginPath();c.moveTo(0,0);c.lineTo(Math.sin(heading*Math.PI/180)*range*scale,-Math.cos(heading*Math.PI/180)*range*scale);c.stroke();c.setLineDash([]);
 c.fillStyle=yellow;c.beginPath();c.arc(tx,ty,7,0,Math.PI*2);c.fill();
 if(s.thermalOverlay){for(const thermal of s.mapThermals??[]){const [x,y]=point(thermal.x,-thermal.z);c.strokeStyle='#e8c743';c.lineWidth=3;c.beginPath();c.arc(x,y,Math.max(8,thermal.radius*scale),0,Math.PI*2);c.stroke();}}
 c.restore();
 // Geographic names stay upright in track-up mode; avoid colliding text boxes.
 const occupied=[];
 const label=(name,east,north,size=21,color='#f2f3df',priority=false)=>{
  c.font=`500 ${size}px Arial,sans-serif`;const [x,y]=project(east,north),width=c.measureText?.(name)?.width??String(name).length*size*.55,box=[x+10,y-size-7,x+width+15,y+5];
  if(box[0]<0||box[2]>w-4||box[1]<180||box[3]>bottom-20)return;
  if(!priority&&occupied.some(b=>box[0]<b[2]+5&&box[2]>b[0]-5&&box[1]<b[3]+3&&box[3]>b[1]-3))return;occupied.push(box);
  c.font=`500 ${size}px Arial,sans-serif`;c.textAlign='left';c.strokeStyle='#102a43';c.lineWidth=4;c.strokeText(name,x+12,y-5);text(c,name,x+12,y-5,size,color);
 };
 label(target.name,target.east,target.north,23,'#f3ea8b',true);
 if(geo?.airport)label(geo.airport.code+' '+geo.airport.name,0,0,22,'#f3f3e0');
 const places=[...(geo?.places??[])].sort((a,b)=>Math.hypot(a.east-s.east,a.north-s.north)-Math.hypot(b.east-s.east,b.north-s.north));
 for(const p of places.slice(0,28))label(p.name,p.east,p.north,21);
 if(relief){const seen=new Set();for(const line of relief.contours){if(seen.has(line.height)||seen.size>=4)continue;seen.add(line.height);const p=line.a;label(String(line.height),relief.east+(p[0]/63*2-1)*range,relief.north-(p[1]/63*2-1)*range,16,'#b5cfa0');}}
 c.save();c.translate(cx,cy);if(s.navNorthUp)c.rotate(heading*Math.PI/180);c.fillStyle='#f1edac';c.strokeStyle='#293b4d';c.lineWidth=2;c.beginPath();c.moveTo(0,-31);c.lineTo(6,-4);c.lineTo(34,11);c.lineTo(5,7);c.lineTo(0,28);c.lineTo(-5,7);c.lineTo(-34,11);c.lineTo(-6,-4);c.closePath();c.fill();c.stroke();c.restore();
 c.strokeStyle='#dce9dc88';c.lineWidth=1;c.beginPath();c.arc(cx,cy,100,0,2*Math.PI);c.stroke();
 // Compact command strip, waypoint banner, and peripheral flight data leave the map open.
 const lcdWhite='#edf2ee',lcdMuted='#b6c5da',lcdPanel='#122e55e8';
 c.fillStyle='#344454';c.fillRect(0,0,w,34);
 text(c,['Map','Flight','Task'][s.navPage]+'   '+(s.navNorthUp?'N Up':'Trk Up')+'   TT '+(s.thermalOverlay?'On':'Off'),10,25,21,'#e8e35c');
 text(c,'MC '+s.mc.toFixed(1),w-10,25,21,'#e8e35c','right');
 c.fillStyle='#2b4465';c.fillRect(0,35,w,55);
 text(c,'WP '+(s.waypoint+1),w/2,59,28,lcdWhite,'center');
 text(c,target.name+'   '+Math.round(flight.bearing)+'°',w/2,82,19,lcdWhite,'center');
 if(s.navGrid){
  const ete=flight.iasKt>1?Math.round(flight.distanceKm/(flight.iasKt*1.852)*3600):null;
  const duration=seconds=>seconds===null?'—':Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  const navbox=(x,y,width,name,value,unit='')=>{
   c.fillStyle=lcdPanel;c.fillRect(x,y,width,64);
   text(c,name,x+6,y+18,17,lcdMuted);text(c,value,x+6,y+49,32,lcdWhite);
   if(unit)text(c,unit,x+width-6,y+61,14,lcdMuted,'right');
  };
  navbox(3,94,122,'IAS',Math.round(flight.iasKt),'kt');
  navbox(218,94,164,'WP DIST',flight.distanceKm.toFixed(1),'km');
  navbox(w-151,94,148,'WP ETE',duration(ete));
  navbox(3,160,122,'ALT',Math.round(flight.altitudeM),'m');
  navbox(3,226,122,'V/S',signed(flight.varioMps),'m/s');
  navbox(w-116,226,113,'BRG',Math.round(flight.bearing)+'°');
  navbox(w-116,292,113,'MC',flight.mc.toFixed(1),'m/s');
  navbox(3,bottom-74,150,'FLIGHT',duration(Math.floor(s.elapsed??0)));
  navbox(w-116,bottom-74,113,'TRK',Math.round(heading)+'°');
 }
 c.save();c.translate(w-38,406);if(!s.navNorthUp)c.rotate(-heading*Math.PI/180);c.strokeStyle=white;c.lineWidth=2;c.beginPath();c.moveTo(0,20);c.lineTo(0,-20);c.lineTo(-5,-12);c.stroke();text(c,'N',0,-29,20,white,'center');c.restore();
 c.strokeStyle=white;c.lineWidth=2;c.beginPath();c.moveTo(15,bottom-115);c.lineTo(135,bottom-115);c.moveTo(15,bottom-121);c.lineTo(15,bottom-109);c.moveTo(135,bottom-121);c.lineTo(135,bottom-109);c.stroke();text(c,(120/scale/1000).toFixed(1)+' km',15,bottom-93,18,white);
 if(s.thermalOverlay){c.fillStyle='#34475f';c.fillRect(165,bottom-32,270,27);text(c,'THERMAL SEARCH',300,bottom-11,18,yellow,'center');}
 c.fillStyle='#293f60';c.fillRect(0,bottom,w,h-bottom);text(c,Math.round(heading)+'°  '+(s.navNorthUp?'N UP':'TRK UP'),10,bottom+22,21,white);text(c,s.zoom.toFixed(1)+' km',w-10,bottom+22,21,white,'right');text(c,'© OSM · GeoNames',w/2,h-7,14,'#a6b9cd','center');
 if(s.navPage===1){c.fillStyle=blue;c.fillRect(0,160,w,bottom-160);for(const [i,[name,value]]of [['IAS',s.speed.toFixed(0)+' km/h'],['ALT',s.altitude.toFixed(0)+' m'],['V/S',signed(s.verticalSpeed)+' m/s'],['BANK',s.bank.toFixed(0)+'°'],['QNH',s.qnh.toFixed(0)+' hPa']].entries()){text(c,name,25,298+i*100,27,'#c2cddd');text(c,value,w-25,333+i*100,43,white,'right');}}
 if(s.navPage===2){c.fillStyle=blue;c.fillRect(0,160,w,bottom-160);text(c,'TASK',25,298,32,yellow);if(!tasks.length)text(c,s.inGame?'FREE FLIGHT':'LOCAL TEST TASK',25,360,30,white);for(const [i,p]of tasks.slice(0,6).entries())text(c,(i===s.waypoint?'▶ ':'  ')+p.name,25,360+i*65,28,i===s.waypoint?yellow:white);text(c,'Selected: '+target.name,25,810,26,white);}
 if(!s.navCard){c.fillStyle='#464f59';c.fillRect(10,245,w-20,54);text(c,'NO SD CARD',w/2,282,28,yellow,'center');}
}

export function drawNavigationLCD(c,w,h,s){
 c.save();
 try{c.scale(w/600,h/900);drawLayout(c,600,900,s);}finally{c.restore();}
}
