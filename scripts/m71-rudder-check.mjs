import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome'});
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.on('pageerror',e=>console.error(e.message));
 await p.addInitScript(()=>{
  const pad={mapping:'standard',id:'Test Xbox',index:0,connected:true,axes:[0,0,0,0],
   buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  window.setRudder=value=>{pad.axes[0]=value};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
 });
 await p.goto((process.env.M71_URL||'http://127.0.0.1:4174/')+'?location=bjorli&aircraft=as33me&cloudMode=m66&m71=1',{waitUntil:'domcontentloaded'});
 await p.locator('#setup-progress.complete').waitFor({state:'attached',timeout:160000});
 await p.click('#me-cold');
 await p.getByRole('button',{name:'Switch on main bus'}).waitFor();
 for(const mode of ['paved','final'])for(const [key,sign] of [['',1],['',-1],['q',-1],['w',1]]){
  await p.click('#me-mode-'+mode);
  await p.waitForTimeout(450);
  const heading=()=>p.evaluate(()=>JSON.parse(document.querySelector('canvas[data-telemetry]').dataset.telemetry).psi);
  const initial=await heading();
  if(key)await p.keyboard.down(key);
  else await p.evaluate(v=>window.setRudder(v),sign);
  await p.waitForTimeout(1500);
  const delta=(await heading()-initial)*180/Math.PI;
  const display=await p.locator('#control-position').evaluate(el=>Number(el.style.getPropertyValue('--yaw')));
  if(key)await p.keyboard.up(key);
  else await p.evaluate(()=>window.setRudder(0));
  console.log(mode,key||('Xbox '+sign),{delta,display});
  assert.ok(sign*delta>1&&sign*display>0);
 }
}finally{await browser.close()}
