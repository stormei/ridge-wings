// Opt-in integration check. Requires Chrome WebGPU and external weather services.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
const server=await createServer({server:{host:'127.0.0.1',port:4199}});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({baseURL:server.resolvedUrls.local[0],viewport:{width:1440,height:900}});
 const errors=[];
 page.on('request',req=>{if(/open-meteo\.com|ogimet\.com|aviationweather\.gov|\.met\.no\//.test(req.url()))errors.push('Browser contacted upstream weather service');});
 page.on('console',m=>{if(/shader.*error|error.*shader|validation error|invalid shader|WGSL.*error/i.test(m.text()))errors.push(m.text().slice(0,500));});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(/forecast|norway-observations/.test(r.url()))console.log(r.url().slice(0,60),r.status())});
 const fixture=process.argv.includes('--front');
 const stationFixture=process.argv.includes('--station-fixture');
 const frost=process.argv.includes('--frost');
 assert.ok([fixture,stationFixture,frost].filter(Boolean).length<=1);
 if(stationFixture){
  await page.route('**/api/norway-observations',r=>r.fulfill({json:{status:'ok',reports:[
   {id:'TEST',lat:62.235,lon:8.245278,elevation:583,temperature:6,dewPoint:3,time:Date.now()-60000,direction:270,speed:4}
  ]}}));
 }
 if(fixture){
  // Clear at Bjorli and an overcast bank one grid interval to the east.
  await page.route('**/api/norway-observations',r=>r.fulfill({json:{}}));
  await page.route('**/api/weather/forecast*',r=>{
   const longitudes=new URL(r.request().url()).searchParams.get('cells').split(';').map(k=>8.245278+Number(k.split(',')[0])*.48);
   const time=Array.from({length:49},(_,i)=>(Math.floor(Date.now()/3600000)+i-24)*3600);
   const all=value=>time.map(()=>value);
   return r.fulfill({json:{run:"fixture",columns:longitudes.map(lon=>{
    const low=lon>8.4?100:0;
    return {elevation:583,hourly:{time,temperature_2m:all(15),dew_point_2m:all(3),
     wind_speed_10m:all(6),wind_direction_10m:all(270),cloud_cover_low:all(low),
     cloud_cover:all(low),cloud_cover_mid:all(0),cloud_cover_high:all(0),
     visibility:all(100000),boundary_layer_height:all(3900)}};
   })}});
  });
 }
 await page.goto('/?setup=1&location=bjorli');
 await page.locator('[data-section="weather"]').first().click({timeout:15000});
 await page.locator('#plan-route').selectOption('today',{timeout:10000});
 console.log('plan',await page.locator('.planner-summary').innerText());
 await page.locator('.planner-fly').click();
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:180000});
 await page.locator('#start').click({timeout:120000});
 const report=async()=>console.log(await page.locator('#weather-source-status').textContent(),await page.locator('#game').getAttribute('data-live-weather'));
 await page.waitForSelector('#game[data-live-weather]',{state:'attached',timeout:250000});
 const read=async()=>JSON.parse(await page.locator('#game').getAttribute('data-live-weather'));
 assert.equal(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',hour:'2-digit'}).format((await read()).timestamp),'12');
 await report();
 if(fixture){
  const snapshot=await read();
  assert.deepEqual(snapshot.extent,[0,100]);
  assert.ok(snapshot.cover<2);
  await page.waitForTimeout(3000);
  await page.screenshot({path:'tmp/m31-front.png'});
 }
 await page.keyboard.press('o');
 await page.locator('#conditions-import').click({timeout:10000});
 await page.locator('#weather-source').selectOption('route');
 await page.locator('#weather-load').click();
 await page.waitForFunction(()=>!document.querySelector('#weather-load').disabled);
 await report();
 await page.locator('#conditions-close').click();
 const initial=await read();
 assert.equal(initial.extent.length,2);
 if(stationFixture||frost){
  assert.equal(initial.frost,'ok');
  assert.ok(initial.stations.length>0,'No recent surface observations contributed');
  assert.match(await page.locator('#weather-source-status').textContent(),/Frost reports/);
  if(stationFixture){
   assert.ok(Math.abs(initial.wind*.514444-4)<.2);
   assert.ok(Math.abs(initial.direction-270)<3);
  }
 }
 assert.ok(Math.abs(initial.timestamp-Date.now())<60000);
 await page.waitForFunction(start=>JSON.parse(document.querySelector('#game').dataset.liveWeather).timestamp>start+14000,initial.timestamp,{timeout:90000});
 const next=await read();
 assert.ok(next.lat!==initial.lat||next.lon!==initial.lon);
 await report();
 await page.keyboard.press('o');
 await page.locator('#conditions-custom').click();
 await page.locator('#conditions-unlock').click();
 assert.equal(await read(),null);
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await server.close();}
