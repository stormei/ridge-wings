import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
const dir=mkdtempSync('tmp/m69-browser-');
console.log(dir);
const errors=[];
import {chromium} from 'playwright';
const b=await chromium.launch({channel:'chrome',headless:true});
const page=await b.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
page.on('console',m=>{if(m.type()==='warning'&&!/GPU|texture|WebGL/.test(m.text()))console.log(m.text().slice(0,130))});
try{
await page.goto((process.env.M69_URL||'http://127.0.0.1:4174/')+'?location=frya&aircraft=as33me&m69=1',{waitUntil:'domcontentloaded'});
const shot=async name=>{await page.screenshot({path:dir+'/'+name+'.jpg'});console.log(name,(await page.locator('#replica').innerText()).slice(0,370))};
await page.waitForFunction(()=>document.querySelector('#rep-name')?.textContent.includes('ASG'),null,{timeout:110000});
await page.waitForTimeout(3000);await shot('replay');
await page.click('#rep-play');await page.click('#rep-view');
await page.locator('#rep-time').evaluate(e=>{e.value=840;e.dispatchEvent(new Event('input'))});
await page.waitForTimeout(900);await shot('overhead');
await page.selectOption('#rep-mode','cores');await page.click('#rep-fly');
await page.locator('#rep-pointer').waitFor();
await page.waitForTimeout(900);await shot('ghost');
await page.uncheck('#rep-ghost');await page.locator('#rep-pointer').waitFor({state:'hidden'});
await page.check('#rep-ghost');await page.waitForTimeout(3800);await shot('live');
await page.click('#rep-return',{timeout:4000});await page.click('summary:has-text("Weather & calibration")');
console.log(await page.locator('#rep-cal').innerText());
const dl=page.waitForEvent('download');await page.click('#rep-save');await (await dl).saveAs(dir+'/report.json');
await page.setInputFiles('#rep-file','tmp/m69-compare/779.igc');await page.waitForFunction(()=>document.querySelector('#rep-name').textContent.includes('Discus'),null,{timeout:7000});
await shot('import');
const data=JSON.parse(readFileSync(dir+'/report.json'));
assert.match(data.type,/ASG 29E/);
assert.ok(data.comparison.length>=2&&data.calibration.rows.length>=4);
assert.equal(data.comparison[0].air,'cores');
assert.ok(Math.abs(data.comparison[0].distance-85)<10);
assert.deepEqual(errors,[]);
}catch(e){console.log(e.message.slice(0,230),(await page.locator('body').innerText()).slice(-450));await page.screenshot({path:dir+'/error.jpg'});process.exitCode=1}
finally{await b.close()}
