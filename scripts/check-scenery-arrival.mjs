// Vite dev only. Intercept one page's module so no test controls ship in game.js.
import assert from 'node:assert/strict';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {chromium} from 'playwright';

const water=process.argv.includes('--water');
const reverse=process.argv.includes('--reverse');
const [from,to]=reverse?['bjorli','molde']:[process.env.SCENERY_FROM||'molde','bjorli'];
assert.match(from,/^[a-z]+$/);
const url=new URL(process.env.SCENERY_URL||'http://127.0.0.1:4173/');
assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
url.searchParams.set('location',from);
if(!url.searchParams.has('aircraft'))url.searchParams.set('aircraft','as33me');
await mkdir('tmp',{recursive:true});
const out=await mkdtemp('tmp/arrival-'+from+'-');
console.log(url.href,out);
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.on('pageerror',error=>{console.error(error.message);errors.push(error.message);});
 page.on('console',m=>{
  if(m.type()==='error'&&/shader|wgsl|pipeline/i.test(m.text())){console.error(m.text().slice(0,500));errors.push(m.text().slice(0,500));}
 });
 await page.route('**/src/app/game.js*',async route=>{
  const response=await route.fetch(),src=await response.text();
  const at=src.indexOf('if(replica?.live)replica.guide()');
  assert.ok(at>=0,'Expected the Vite dev game module');
  const hook=`
   if(window.arrivalTest){
    const site=scenerySites['${to}'],d=window.arrivalTest;
    const x=(site.lon-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180);
    const z=(AIRPORT.lat-site.lat)*111320,y=site.elevationM-AIRPORT.elevationM;
    worldPosition.set(x+d[0],y+d[1],z+d[2]);
    camera.position.copy(worldPosition);
    camera.up.set(0,1,0);camera.near=1;camera.fov=55;
    if(d.length>3)camera.lookAt(x+d[3],y+d[4],z+d[5]);
    else camera.lookAt(x+(d[0]<0?0:230),y+1,z+(d[0]<0?0:230));
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    aircraft.visible=false;camera.userData.landscapeOnly=true;
    window.arrivalDatum=AIRPORT.elevationM;
    window.stripError=physicsTerrainMsl(x,z)-site.elevationM;
   }
  `;
  await route.fulfill({response,body:src.slice(0,at)+hook+src.slice(at)});
 });
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:140000});
 await page.addStyleTag({content:'body>*:not(#game):not(:has(#game)){display:none!important}'});
 const views=water?[
  ['field',[298,98,342],8000],
  reverse?['fjord',[200,260,880,-2100,0,1200],16000]:['lake',[12700,265,4820,11800,28,3640],18000],
  ['away',[20000,1200,0],3000]
 ]:[
  ['inbound',[-10500,800,0],5000],['field',[298,98,342],15000],
  ['low',[305,12,220],8000],['strip',[-330,6,-211],12000],['away',[20000,1200,0],3000]
 ];
 for(const [name,pose,settle] of views){
  await page.evaluate(d=>window.arrivalTest=d,pose);
  await page.waitForFunction(({name,to})=>{
   const d=document.querySelector('#game').dataset;
   const phase=JSON.parse(d.sceneryRegions||'{}')[to];
   if(name==='away')return !phase&&!d.arrivalAirfield;
   if(name==='lake'||name==='fjord'){
    const light=JSON.parse(d.flightLighting||'{}'),water=JSON.parse(d.hydro||'{}');
    return water.resident>0&&water.shoreUpdates>0&&light.regionalGain===1&&
     (name==='lake'?light.lon>8.45:light.lon<7.4&&JSON.parse(d.coast||'{}').detail?.length);
   }
   if(name==='inbound')return phase==='resident'||phase==='visible';
   const field=JSON.parse(d.arrivalAirfield||'{}');
   return phase==='detail'&&Math.abs(window.stripError)<.2&&
    (to!=='bjorli'||field.loaded===3&&field.grounded&&!field.errors.length);
  },{name,to},{timeout:100000});
  await page.waitForTimeout(settle);
  console.log(name,await page.evaluate(()=>{
   const d=document.querySelector('#game').dataset;
   return [d.sceneryRegions,d.arrivalAirfield,d.terrainLods,window.stripError,d.hydro,d.flightLighting,d.coast,d.lakeMirror];
  }));
  if(water&&name!=='away'){
   const {light,hydro,mirror,datum}=await page.evaluate(()=>{
    const d=document.querySelector('#game').dataset;
    return {light:JSON.parse(d.flightLighting),hydro:JSON.parse(d.hydro),mirror:JSON.parse(d.lakeMirror),datum:window.arrivalDatum};
   });
   assert.equal(hydro.shoreFailures,0);
   assert.ok(hydro.resident>0&&hydro.lakes>0);
   assert.equal(light.regionalGain,1);
   if(name==='lake'||name==='fjord'){
    assert.ok(mirror.draws>0);
    assert.ok(Math.abs(mirror.level+datum-(name==='lake'?611.04:.04))<.01);
   }
   if(name==='field')assert.equal(light.fieldGain,reverse?0:1);
  }
  await page.screenshot({path:out+'/'+name+'.png'});
  assert.deepEqual(errors,[]);
 }
}finally{await browser.close();}
