import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync} from 'node:fs';
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m71-browser-');
console.log(dir);
const browser=await chromium.launch({channel:'chrome'});
const p=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];
p.on('pageerror',e=>{console.log(e.message);errors.push(e.message);});
const shot=name=>p.screenshot({path:dir+'/'+name+'.jpg'});
const read=()=>p.evaluate(()=>['leg','surface','result','readout','next'].map(k=>document.getElementById('me-'+k)?.textContent));
try{
 await p.goto((process.env.M71_URL||'http://127.0.0.1:4174/')+'?location=bjorli&aircraft=as33me&cloudMode=m66&m71=1',{waitUntil:'domcontentloaded'});
 await p.locator('#setup-progress.complete').waitFor({state:'attached',timeout:150000});
 await p.click('#me-cold');
 await p.waitForTimeout(4500);await shot('cold');console.log(await read());
 for(const mode of ['paved','grass']){
  await p.click('#me-mode-'+mode);await p.waitForTimeout(1500);
  console.log(await read());await shot(mode);
  await p.keyboard.down('b');await p.waitForTimeout(1100);await p.keyboard.up('b');console.log(await read());
 }
 await p.click('#me-mode-final');await p.waitForTimeout(1500);await shot('final');
 let stopped=false,down=false;
 for(let i=0;i<90;i++){
  const state=await read();assert.ok(state[0]);console.log(state.join(' | '));
  if(state[0]==='Rollout'&&!down){down=true;await shot('roll');}
  if(state[0]==='Parked'){
   stopped=true;
   if(state.at(-1)==='End & review')break;
   if(await p.isEnabled('#me-next'))await p.click('#me-next');
  }
  await p.waitForTimeout(1000);
 }
 await shot('parked');
 assert.ok(stopped&&down);assert.equal((await read()).at(-1),'End & review');
 await p.click('#me-mode-cold');
 for(let i=0;i<155;i++){
  const state=await read();assert.ok(state[0]);console.log(state.join(' | '));
  if(state[0]==='Climb')break;
  if(state.at(-1)!=='Cut power & brake'&&await p.isEnabled('#me-next'))await p.click('#me-next');
  await p.waitForTimeout(550);
 }
 await shot('climb');assert.equal((await read())[0],'Climb');assert.deepEqual(errors,[]);
}finally{await browser.close();}
