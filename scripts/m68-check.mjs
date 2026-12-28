import {chromium} from 'playwright';
import {readFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import assert from 'node:assert/strict';
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m68-browser-');
console.log(dir);
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
 await page.goto((process.env.M68_URL||'http://127.0.0.1:4174/')+'?location=bjorli&aircraft=as33me&cloudMode=m66',{waitUntil:'domcontentloaded'});
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:150000});
 await page.locator('#me-cold').click();
 const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:85});
 const next=page.locator('#me-next');
 await next.waitFor({timeout:5000});
 await shot('cold');
 await page.locator('#me-launch summary').first().click();
 await page.getByText('Shut nozzle',{exact:true}).click();
 await page.getByText('Open nozzle',{exact:true}).click();
 await page.locator('#me-launch summary').first().click();
 const begin=Date.now();
 let prev='',takeoff=false,cut=false;
 while(Date.now()-begin<180000){
  const state=await page.evaluate(()=>{
   const text=id=>document.getElementById(id)?.textContent;
   return [text('me-leg'),text('me-next'),text('me-readout'),text('me-hint'),text('me-checks')];
  });
  const [phase,label,reading]=state;
  if(prev!==phase+label+reading)console.log(Math.round((Date.now()-begin)/1000),...state);
  prev=phase+label+reading;
  if(phase==='Soaring'){await shot('soar');assert(takeoff&&cut);break;}
  if(phase==='Climb')takeoff=true;
  if(label==='Cut power'){
   if(parseFloat(reading.split('·')[1])>70){await shot('climb');await next.click();cut=true;}
  }else if(await next.isEnabled()&&label!=='Cut power & brake'){
   if(label==='Release wheel brake')await shot('ready');
   await next.click();
  }
  await page.waitForTimeout(450);
 }
 await shot('end');
 assert.equal(await page.locator('#me-leg').innerText().then(x=>x.toLowerCase()),'soaring');
 await page.locator('#me-launch summary').last().click();
 await page.locator('#me-score').fill('7');
 await page.locator('#me-launch textarea').fill('Automated check only');
 const download=page.waitForEvent('download');
 await page.locator('#me-export').click();
 const report=JSON.parse(readFileSync(await (await download).path(),'utf8'));
 const events=report.events.map(x=>x.event);
 for(const name of ['Brake released','Liftoff','Gear up','Power cut','Soaring'])assert(events.includes(name),name);
 console.log(report.events);
 await page.locator('#me-fold').click();
 await page.keyboard.press('r');
 await page.getByRole('button',{name:'Switch on main bus'}).waitFor();
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
