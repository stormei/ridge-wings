// Accelerated AS 33 Me flight. The pilot can inspect only rendered RGB,
// flight instruments, the preset base estimate and the route bearing.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {glide} from './m27-cross-country.mjs';
import {field} from './m28-field.mjs';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {createLocalFrame} from '../src/simulation/local-frame.js';
import {reviewPose} from '../src/ui/scenery-review/presets.js';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
import {createThermalWingLift,thermalWingLiftSlopes,sampleWingAir,thermalRollProperty} from '../src/flight/thermal-wing-lift.js';

import {shadedBase} from './m50-cloud-base.mjs';

const m51=!process.argv.includes('--m50');
const requireBase=process.argv.includes('--shaded-base');
const dir='tmp/m48-visual-'+Date.now();
mkdirSync(dir,{recursive:true});
console.log(dir);
const site={lat:62.235,lon:8.245278,elevationM:583},frame=createLocalFrame(site);
const destination={x:(7.267617-site.lon)*111320*Math.cos(site.lat*Math.PI/180),z:(site.lat-62.745594)*111320};
const course=Math.atan2(destination.x,-destination.z);
// Fixed terrain waypoints through the valley, independent of weather.
const route=[[-14000,-21800],[-20200,-22100],[-24800,-27500],[-26000,-32000],[-28500,-37000],[-37500,-38000],[-39200,-47000],[destination.x,destination.z]];
let leg=0;
function bearing(x,z){
 const [east,south]=route[leg];
 if(leg<route.length-1&&Math.hypot(east-x,south-z)<600){leg++;return bearing(x,z);}
 return Math.atan2(east-x,z-south);
}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),limit=(v,b)=>Math.max(-b,Math.min(b,v));
const base=1750,pitch=26,windFrom=140,windMps=4,cover=.48,startMsl=2280;
const date=Date.UTC(2026,5,21,12);
const settings={m51,requireBase,base,windFrom,windMps,cover,date};
const w=field({atmosphere:'strong',cloudBase:base,windFrom,windMps,cover,sun:solarDirection(new Date(date),site.lat,site.lon)});
const wings=createThermalWingLift(p=>w.sample(p,false).up,thermalWingLiftSlopes.as33,{as33:true});
const filtered={east:0,north:0,up:0};
let next=0,nextCloud=0,airflow,cells,alt=startMsl-583;
const audit=[];
function air({time,x,y,z,set,get}){
 alt=y;
 const p={x,y,z};
 w.setTime(time);
 if(time>=next){
  if(time>=nextCloud){cells=w.cloudSources({x,y:base,z});nextCloud=time+.5;}
  airflow=w.sample(p);sampleWingAir(wings,p,get);
  next=time+.1;
  audit.push([time,x,y,z,airflow.thermal,airflow.up]);
 }
 for(const k of Object.keys(filtered))filtered[k]+=(airflow[k]-filtered[k])*-Math.expm1(-1/30);
 set('atmosphere/wind-east-fps',filtered.east/.3048);
 set('atmosphere/wind-north-fps',filtered.north/.3048);
 set('atmosphere/wind-down-fps',-filtered.up/.3048);
 set(thermalRollProperty,wings.step(1/120));
 return bearing(x,z)-course;
}

// Look for a bright crown above a darker base, tracing the bottom
// edge down to clear sky. Intersect the viewing ray with the known
// condensation level. No picking, depth buffer or cloud coordinates.
function findCloud(image,altitude){
 const pixels=decodeRgbPng(image);
 const {width,height,channels,out}=pixels;
 const focal=height/(2*Math.tan(29*Math.PI/180)),angle=pitch*Math.PI/180;
 let best;
 for(let x=width*.25;x<width*.75;x+=4){
  let count=0,peak=0,shade=255,shelf=0;
  for(let y=0;y<height*(requireBase ? .96 : .86);y+=2){
   const i=(y*width+x)*channels,r=out[i],g=out[i+1],b=out[i+2];
   const edge=requireBase&&shelf>=4&&r>shade+55&&shadedBase(pixels,x,y);
   if(!edge&&b-r<59&&r>(requireBase?30:65)&&g>(requireBase?35:72)){
    if(requireBase)shelf=r<115?shelf+2:0;
    count++;peak=Math.max(peak,r);shade=Math.min(shade,r);continue;
   }
   if(count>=6&&peak>195&&peak-shade>20&&(!requireBase||(shelf>=12&&shadedBase(pixels,x,y)))){
    // The bottom pixel is the far lip. Aim midway through the
    // visible shaded underside rather than beyond the cloud.
    const targetY=y-.5*shelf;
    const v=(height/2-targetY)/focal,u=(x-width/2)/focal;
    const forward=Math.cos(angle)-v*Math.sin(angle),up=Math.sin(angle)+v*Math.cos(angle);
    const distance=(base-altitude)*Math.hypot(forward,u)/up,offset=Math.atan2(u,forward);
    const score=Math.min(count,42)+(peak-shade)*.35-Math.abs(offset)*55-distance/110;
    // At shallow angles a small base-height error moves the intercept
    // outside the turn. Also bound the uncertain upwind correction.
    const uncertainty=40*distance/(base-altitude)+(base-altitude)*windMps/12;
    if(distance>300&&distance<3400&&(!requireBase||uncertainty<500)&&score>15&&score>(best?.score??0))best={x,y:targetY,distance,offset,score};
   }
   count=0;peak=0;shade=255;shelf=0;
  }
 }
 return best;
}

let aim,orbit,lastHeading,until=0;
const decisions=[],turns=[];
function pilot({time,x,y,z,heading,bearing,speed}){
 const delta=wrap(heading-(lastHeading??heading));
 lastHeading=heading;
 let bank=limit(wrap(bearing-heading),.34);
 if(aim){
  const r=Math.hypot(x-aim.x,z-aim.z),to=Math.atan2(aim.x-x,z-aim.z);
  if(!orbit&&r<165)orbit={time,y,speed,angle:0,sign:wrap(to-heading)>=0?1:-1};
  if(orbit){
   const sign=orbit.sign;
   orbit.angle+=sign*delta;
   bank=sign*.62;
   if(orbit.angle>=4*Math.PI||time-orbit.time>100||y<orbit.y-22||y>base-65){
    const result={time:orbit.time,end:time,turns:orbit.angle/(2*Math.PI),gain:y-orbit.y,energyGain:y-orbit.y+(speed**2-orbit.speed**2)/19.62};
    turns.push(result);console.log('orbit',result);
    aim=orbit=null;until=time+110;
   }
  }else if(time-aim.time>120)aim=null;
  else{
   const side=wrap(to-heading)>=0?1:-1;
   bank=limit(wrap(to-heading)-side*Math.asin(Math.min(.85,120/r)),.55);
  }
 }
 return {bank,elevatorOffset:orbit?-.13*(1/Math.cos(bank)-1)-.012*(speed-28):0};
}

// Isolated Vite preview receives the same simulated sky as the flight.
// Pause between decision frames so loading speed cannot change the route.
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:4281,watch:null,hmr:false},
 plugins:[{name:'visual-flight',transform(source,id){
  if(!id.endsWith('/src/app/game.js'))return;
  const hook='if(exploring&&ready&&regionalTerrain)explorerAir(flightCloudTime);';
  assert.ok(source.includes(hook));
  return source.replace(hook,`window.visualSky??=((cells,p,s)=>{
   environment.setCloudLayer(s.base,1250);environment.setCloudCover(s.cover);
   environment.setHighCloudLayer(0,6500);environment.setWindDirection(s.windFrom);
   environment.setWindSpeed(s.windMps/.514444);environment.setTimeOfDay(14,true,s.date);
   environment.setSoaringClouds(cells,p);window.skyClock=p.time;
  });flightCloudTime=window.skyClock??0;`);
 }}]});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:800,height:500}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/SHADER ERROR|Validation Error|Error compiling|Unable to compile/i.test(m.text()))errors.push(m.text().slice(0,500));});
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer&cloudMode=soaring'+(m51?'&scenery51=1':'&scenery51=0'),{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.visualSky&&document.querySelector('#game').dataset.terrainLods?.split(',').length===7,null,{timeout:150000});
 await page.keyboard.press('h');
 await page.evaluate(()=>{
  const track=document.querySelector('#game').flightViewTrack;
  let row;
  const load=track.load;
  window.pose=r=>{row=r;track.load();};
  track.load=poses=>load(row?[row]:poses);
 });
 async function updateWeather({x,z,time}){
  if(leg>0&&leg<5||!cells||time<until||aim||time%60||alt>base-130||Math.hypot(x,z)>65000||turns.length>=9)return;
  const course=bearing(x,z);
  const row=reviewPose({x,z,agl:alt,heading:course*180/Math.PI,pitch,view:'landscape'},{frame,elevationMsl:()=>583});
  await page.evaluate(async args=>{
   window.pose(args.row);window.visualSky(args.cells,args.p,args.settings);
   for(let i=0;i<24;i++)await new Promise(requestAnimationFrame);
  },{row,cells,p:{x,y:alt,z,time},settings});
  const png=await page.screenshot({path:dir+'/'+time+'.png'});
  const choice=findCloud(png,alt);
  if(choice){
   const angle=course+choice.offset;
   // The lower part of a leaning column is typically upwind of the
   // visual base. Use the set surface wind, never the simulated core.
   const upwind=(base-alt)*windMps/3,from=windFrom*Math.PI/180;
   aim={x:x+choice.distance*Math.sin(angle)+upwind*Math.sin(from),
    z:z-choice.distance*Math.cos(angle)-upwind*Math.cos(from),time};
   if(Math.abs(wrap(Math.atan2(aim.x-x,z-aim.z)-course))>.9)aim=null;
  }
  decisions.push({x,z,time,alt,choice,aim});
  console.log('scan',time,Math.round(alt+583),choice??'no cue');
  assert.deepEqual(errors,[]);
 }
 await glide({air,pilot,updateWeather,destination,wingAir:true,startMsl,output:dir+'/track.json'});
}finally{
 for(const t of turns){
  const a=audit.filter(([s])=>s>=t.time&&s<t.end);
  t.meanThermal=a.reduce((sum,v)=>sum+v[4],0)/a.length;
 }
 writeFileSync(dir+'/decisions.json',JSON.stringify({settings,turns,decisions},null,2));
 writeFileSync(dir+'/audit.json',JSON.stringify(audit));
 console.log(turns);
 await browser?.close();await server.close();
}
