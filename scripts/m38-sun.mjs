// Local inspection only. Aim the normal pilot and chase controls relative
// to the computed solar bearing. No renderer or weather shader overrides.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {decodeRgbPng} from './decode-rgb-png.mjs';

// Sample the core and the wider shoulder separately in the fixed view.
// A small white dot can pass the inner ring check on its own.
function ringLuma({width,height,out,channels},{x,y},inner,outer){
 x=Math.round(x);
 y=Math.round(y);
 if(x<outer||y<outer||x>=width-outer||y>=height-outer)return null;
 let sum=0,n=0;
 for(let i=-outer;i<=outer;i++)for(let j=-outer;j<=outer;j++){
  const r2=i*i+j*j;
  if(r2<inner*inner||r2>outer*outer)continue;
  const k=((y+j)*width+x+i)*channels;
  sum+=out[k]*.2126+out[k+1]*.7152+out[k+2]*.0722;
  n++;
 }
 return +(sum/n).toFixed(2);
}

const control=process.argv.includes('--control');
mkdirSync('tmp/m38',{recursive:true});
const dir=mkdtempSync('tmp/m38/'+(control?'control':'sun')+'-');
console.log(dir);

function transform(source,id){
 if(!id.endsWith('/src/app/game.js'))return;
 const marker=' if(cockpitView)viewTrack?.apply(aircraft,camera,worldPosition);';
 assert.equal(source.split(marker).length,2);
 return source.replace(marker,marker+`
 canvas.surveySun=(seat,hour,delta,pitch)=>{
  if(cockpitView!==seat)setAircraftView(seat?'cockpit':'chase');
  q('#time-of-day').value=String(hour);
  applyConditionTime();
  const sun=environment.sunDirection,az=Math.atan2(sun.x,-sun.z);
  const yaw=Math.atan2(Math.sin(az-psi),Math.cos(az-psi));
  cameraOrbitYaw=yaw+delta*Math.PI/180;
  cameraOrbitPitch=pitch*Math.PI/180;
  cockpitHeadYaw=targetCockpitHeadYaw=seat?-yaw+delta*Math.PI/180:0;
  cockpitHeadPitch=targetCockpitHeadPitch=seat?pitch*Math.PI/180:0;
  chaseCamera.reset();
 };
 canvas.solarPosition=()=>{
  const pt=environment.sunDirection.clone().multiplyScalar(3000).add(camera.position).project(camera);
  return {x:(1+pt.x)*720,y:(1-pt.y)*450,exposure:renderer.toneMappingExposure,scale:canvas.dataset.renderScale};
 };`);
}

const views=[
 ['chase',false,20,18,3],
 ['cockpit',true,8,-14,15],
 ['high',true,12,-9,36],
 ['backlit',false,20,0,-11],
 ['blocked',false,20,0,-17],
 ['cloud',false,21.75,-15,9],
 ['away',false,20,110,7],
 ['low',false,22.25,14,5],
 ['dawn',true,5.25,-12,7]
];
const server=await createServer({logLevel:'error',server:{port:4295,host:'127.0.0.1',hmr:false,watch:null},
 plugins:[{name:'sun-review',transform}]});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 function fail(message){if(!errors.length)console.error(message.slice(0,1400));errors.push(message.slice(0,250));}
 page.on('pageerror',e=>fail(e.message));
 page.on('console',m=>{
  if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile/i.test(m.text()))fail(m.text());
 });
 await page.addInitScript(()=>localStorage.setItem('flightline-weather-v10',JSON.stringify({
  'time-of-day':20,'condition-date':'2026-06-21','weather-preset':'blue','trees-setting':'high','lift-guide-setting':'off'
 })));
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1'+
  (control?'&sunOptics=0':''),{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#game')?.surveySun&&
  document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:95000});
 const report={browser:browser.version(),control,views:{}};
 for(const [name,...pose] of views){
  if(name==='low')await page.evaluate(()=>{
   for(const id of ['cloud-cover','high-cloud-cover']){
    const slider=document.getElementById(id);
    slider.value='0';
    slider.dispatchEvent(new Event('input'));
   }
  });
  await page.evaluate(args=>document.querySelector('#game').surveySun(...args),pose);
  await page.waitForTimeout(3000);
  assert.equal(errors.length,0,errors[0]);
  const sample=await page.evaluate(async timed=>{
   const c=document.querySelector('#game'),intervals=[];
   if(timed){
    let last=await new Promise(requestAnimationFrame);
    for(let i=0;i<240;i++){
     const now=await new Promise(requestAnimationFrame);
     intervals.push(now-last);
     last=now;
    }
    intervals.sort((a,b)=>a-b);
   }
   return {...c.solarPosition(),renderer:c.dataset.renderer,frameMs:timed?[120,228,237].map(i=>+intervals[i].toFixed(2)):null};
  },['chase','cockpit','away'].includes(name));
  assert.equal(sample.renderer,'webgpu');
  const image=decodeRgbPng(await page.screenshot({path:dir+'/'+name+'.png'}));
  sample.halo=ringLuma(image,sample,12,18);
  sample.shoulder=ringLuma(image,sample,80,110);
  if(!control&&['cockpit','chase','high'].includes(name)){
   assert.ok(sample.halo>240,name+' glare missing');
   assert.ok(sample.shoulder>220&&sample.shoulder<sample.halo-8,name+' glare falloff');
  }
  if(name==='blocked')assert.ok(sample.halo<220,'glare behind fuselage');
  if(name==='cloud')assert.ok(sample.halo<220,'glare behind cloud');
  if(!control&&name==='chase'){
   for(const value of ['off','on']){
    const saved=await page.evaluate(value=>{
     const select=document.querySelector('#lens-flare-setting');
     select.value=value;
     select.dispatchEvent(new Event('change'));
     return JSON.parse(localStorage.getItem('flightline-weather-v10'))[select.id];
    },value);
    assert.equal(saved,value);
    await page.waitForTimeout(350);
    if(value==='off')await page.screenshot({path:dir+'/no-flare.png'});
   }
  }
  console.log(name,JSON.stringify(sample));
  report.views[name]={pose,...sample};
 }
 assert.equal(errors.length,0,errors[0]);
 writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
}finally{await browser?.close();await server.close();}
