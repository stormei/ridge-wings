import {chromium} from 'playwright';
import {mkdirSync,mkdtempSync} from 'node:fs';
import assert from 'node:assert/strict';

mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m72-browser-');
console.log(dir);
const live=process.argv.includes('--live');
const b=await chromium.launch({channel:'chrome',headless:!live,args:['--start-maximized']});
try{
 const p=await b.newPage({viewport:live?null:{width:1440,height:900}});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 const shot=name=>p.screenshot({path:dir+'/'+name+'.jpg'});
 await p.goto((process.env.M72_URL||'http://127.0.0.1:4174/')+'?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1',{waitUntil:'domcontentloaded'});
 await p.locator('#setup-progress.complete').waitFor({state:'attached',timeout:160000});
 await p.click('#me-cold');
 await p.locator('#landing-start').waitFor();
 assert.equal(await p.locator('#landing-setup button').count(),2);
 await p.waitForTimeout(3000);await shot('setup');console.log('ready');
 if(live){
  await p.bringToFront();await p.waitForEvent('close',{timeout:0});
 }else{
  await p.selectOption('#landing-wind','right10');
  await p.click('#landing-start');
  await p.waitForTimeout(2200);await shot('final');
  await p.keyboard.press('c');
  await p.locator('#me-leg').getByText('Rollout',{exact:true}).waitFor({timeout:115000});
  await shot('rollout');
  await p.locator('#me-leg').getByText('Parked',{exact:true}).waitFor({timeout:105000});
  console.log(await p.locator('#me-launch').innerText());
  assert.match(await p.locator('#me-result').innerText(),/kt IAS.*compression/);
  assert.doesNotMatch(await p.locator('#me-result').innerText(),/excursion|Ground loop/i);
  await shot('parked');
  await p.getByText('Pilot evaluation',{exact:true}).click();
  const download=p.waitForEvent('download');
  await p.click('#me-export');
  const file=await download;
  await file.saveAs(dir+'/report.json');
  const {readFileSync}=await import('node:fs');
  const report=JSON.parse(readFileSync(dir+'/report.json'));
  assert.equal(report.plan.wind,'right10');
  assert.ok(report.ground.stopped&&report.ground.touchdown.iasKt>0);
  assert.ok(report.ground.peakOffsetM<6);
  await p.click('#landing-setup summary');
  await p.selectOption('#landing-wind','left10');
  await p.selectOption('#landing-surface','grass');
  await p.selectOption('#landing-profile','fast');
  await p.check('#landing-manual');
  await p.click('#landing-start');
  await p.waitForTimeout(1800);
  assert.equal(await p.isChecked('#me-assist'),false);
  console.log(await p.locator('#landing-active').innerText());
  await shot('manual');assert.deepEqual(errors,[]);
 }
}finally{await b.close()}
