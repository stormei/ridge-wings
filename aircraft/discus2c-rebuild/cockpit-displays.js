import {AircraftMap,FlightMaterial} from '../../src/aircraft/gltf-materials.js';
import {createDiscusDisplayBacklight} from './cockpit-optics.js';
import {drawNavigationLCD,drawVarioLCD,drawRadioLCD} from './screen-artwork.js';
const DEFINITIONS={nav:[600,900],vario:[480,640],radio:[840,336],xpdr:[840,336],traffic:[600,350],registration:[512,128],registrationExterior:[512,128]};
const signed=(n,d=1)=>(n>=0?'+':'')+n.toFixed(d);
export class CockpitDisplays{
 constructor(model){this.model=model;this.displays={};for(const [name,[w,h]] of Object.entries(DEFINITIONS)){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const texture=new AircraftMap(canvas,{srgb:true,anisotropy:4,sampler:{wrapS:33071,wrapT:33071}});this.displays[name]={canvas,ctx:canvas.getContext('2d'),texture};}this.last=-1;}
 material(name,{lit=false,transparent=false}={}){const params={map:this.displays[name].texture,transparent,depthWrite:!transparent};const m=['nav','vario','radio'].includes(name)?createDiscusDisplayBacklight(this.displays[name].texture,name):lit?new FlightMaterial({...params,roughness:.65,metalness:0}):new FlightMaterial({unlit:true,...params,toneMapped:false});m.name='Local simulated '+name;return m;}
 text(c,text,x,y,size=32,color='#e4f6ef',align='left'){c.font=`500 ${size}px ui-monospace,monospace`;c.fillStyle=color;c.textAlign=align;c.fillText(text,x,y);}
 draw(now){if(now-this.last<100)return;this.last=now;const s=this.model.state;for(const [name,d] of Object.entries(this.displays)){const c=d.ctx,w=d.canvas.width,h=d.canvas.height;c.fillStyle='#08151b';c.fillRect(0,0,w,h);
  if(name==='registration'||name==='registrationExterior'){c.clearRect(0,0,w,h);this.text(c,s.registration,w/2,95,82,name==='registrationExterior'?'#13191b':'#eef3eb','center');d.texture.needsUpdate=true;continue;}
  if(!this.model.powered(name)||(name==='xpdr'&&s.xpdrMode==='OFF')){c.fillStyle='#080b0d';c.fillRect(0,0,w,h);this.text(c,'OFF',w/2,h/2,30,'#293439','center');d.texture.needsUpdate=true;continue;}
  if(name==='nav')this.nav(c,w,h,s);
  if(name==='vario')this.vario(c,w,h,s);
  if(name==='radio')this.radio(c,w,h,s);
  if(name==='xpdr')this.xpdr(c,w,h,s);
  if(name==='traffic')this.traffic(c,w,h,s);
  if(s.brightness<1){c.fillStyle=`rgba(0,0,0,${1-s.brightness})`;c.fillRect(0,0,w,h);}
  d.texture.needsUpdate=true;
 }}
 nav(c,w,h,s){drawNavigationLCD(c,w,h,s);}
 vario(c,w,h,s){
  if(s.varioPage===1){this.text(c,'WIND · LOCAL TEST',w/2,60,30,'#a0dacd','center');this.text(c,'270° / 8 kt',w/2,200,52,'#e7fbf2','center');this.text(c,'HDG '+s.heading.toFixed(0)+'°',w/2,300,42,'#e7fbf2','center');this.text(c,'Synthetic wind',w/2,430,28,'#9db4bd','center');return;}
  if(s.varioPage===2){this.text(c,'ATTITUDE · TEST',w/2,55,31,'#a0dacd','center');c.save();c.beginPath();c.rect(10,90,w-20,400);c.clip();c.translate(w/2,290+s.pitch*4);c.rotate(-s.bank*Math.PI/180);c.fillStyle='#598399';c.fillRect(-700,-900,1400,900);c.fillStyle='#7b654a';c.fillRect(-700,0,1400,900);c.strokeStyle='#f1e7c7';c.lineWidth=4;c.beginPath();c.moveTo(-700,0);c.lineTo(700,0);c.stroke();c.restore();this.text(c,'— + —',w/2,300,45,'#fff','center');this.text(c,'BANK '+s.bank.toFixed(0)+'°',w/2,560,36,'#dce9ed','center');return;}
  if(s.varioPage===3){this.text(c,'VARIO SETTINGS',w/2,60,31,'#a0dacd','center');for(const [i,[label,value]] of [['Volume',Math.round(s.varioVolume*100)+'%'],['Sink tone',s.negativeTone?'ON':'OFF'],['Scale',s.varioLinear?'LINEAR':'EXPANDED']].entries()){const y=170+i*120;if(i===s.varioSetting){c.fillStyle=s.varioEditing?'#3b625b':'#1b383e';c.fillRect(14,y-50,w-28,100);}this.text(c,label,30,y-10,27);this.text(c,value,w-30,y+30,30,'#a4dbc8','right');}this.text(c,s.varioEditing?'EDIT · UP / DOWN':'SELECT · PRESS CENTER',w/2,600,22,'#9db4bd','center');return;}
  drawVarioLCD(c,w,h,s,this.model.readings());}

 radio(c,w,h,s){drawRadioLCD(c,w,h,s);}

 xpdr(c,w,h,s){const active=['ON','ALT'].includes(s.xpdrMode);this.text(c,s.xpdrMode,40,65,42,'#abd4bc');this.text(c,s.xpdrCode,w/2,200,124,active?'#e1f4dc':'#738478','center');const x=w/2-141+s.xpdrDigit*94;c.fillStyle='#8bc5a4';c.fillRect(x-35,217,65,5);this.text(c,s.identUntil>s.elapsed?'IDENT':s.xpdrConfirmed?'CODE SET':'EDIT · PRESS ENTER',40,290,31,s.identUntil>s.elapsed?'#ffdd8d':'#96b4a0');if(s.xpdrMode==='ALT'||s.xpdrFunction===1)this.text(c,'FL '+Math.round(s.altitude*3.28084/100).toString().padStart(3,'0'),w-35,65,35,'#b3cdbb','right');if(s.xpdrFunction===2)this.text(c,'T '+Math.floor(s.elapsed)+'s',w-35,65,35,'#b3cdbb','right');}
 traffic(c,w,h,s){const actual=Array.isArray(s.trafficTargets);this.text(c,actual?'GAME TRAFFIC':'TRAFFIC · SYNTHETIC',w/2,40,24,'#9bcac9','center');c.strokeStyle='#39555b';c.lineWidth=2;for(const radius of [65,120]){c.beginPath();c.arc(w/2,h/2+12,radius,0,Math.PI*2);c.stroke();}c.fillStyle='#b1d8d8';c.fillRect(w/2-5,h/2+7,10,10);
  const targets=actual?s.trafficTargets.filter(p=>Math.hypot(p.east,p.north)<10000).slice(0,6):s.traffic?[{east:Math.sin(s.elapsed*.12)*700,north:Math.cos(s.elapsed*.12)*700,relativeAltitude:120}]:[];
  for(const target of targets){const bearing=Math.atan2(target.east,target.north)-s.heading*Math.PI/180,r=actual?Math.min(115,Math.hypot(target.east,target.north)/10000*115):92,x=w/2+Math.sin(bearing)*r,y=h/2+12-Math.cos(bearing)*r;c.fillStyle='#ffd187';c.beginPath();c.moveTo(x,y-8);c.lineTo(x+8,y);c.lineTo(x,y+8);c.lineTo(x-8,y);c.closePath();c.fill();this.text(c,signed(target.relativeAltitude,0)+' m',x+13,y+7,18,'#ffdb9e');}
  this.text(c,s.trafficMuted?'AUDIO MUTED':actual?(targets.length?targets.length+' TARGETS':'NO GAME TRAFFIC'):'LOCAL TEST · NO LIVE TRAFFIC',w/2,h-18,20,'#99aeb1','center');}
 popout(canvas,name){if(!this.displays[name])return;const source=this.displays[name].canvas;if(canvas.width!==source.width||canvas.height!==source.height){canvas.width=source.width;canvas.height=source.height;}canvas.getContext('2d').drawImage(source,0,0);}
 dispose(){for(const d of Object.values(this.displays))d.texture.dispose();}
}
const clampV=v=>Math.max(-5,Math.min(5,v));
