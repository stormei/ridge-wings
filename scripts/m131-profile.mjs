// Diagnostic GPU samples only. Keep separate from unrestricted flight timing.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';

const [, ,outDir='tmp/m131/release',...runs]=process.argv;
const folder=process.env.FLIGHT_REPORT_DIR??'tmp/m131/profiles';
await mkdir(folder,{recursive:true});
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
async function profile(id){
 assert.match(id,/^(bjorli|molde|thermal|runway)-(copy|shared)$/);
 const [route,mode]=id.split('-');
 const url=new URL('?passprofile=gpu&profileScale=fixed&aircraft=as33me',server.resolvedUrls.local[0]);
 url.searchParams.set('location',route==='molde'?'molde':'bjorli');
 if(mode==='copy')url.searchParams.set('forestCopy','1');
 const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
 const errors=[],report={id,browser:browser.version(),errors,windows:[]};
 const save=()=>writeFile(folder+'/'+id+'.json',JSON.stringify(report,null,2));
 page.on('pageerror',e=>{errors.push(e.message);if(errors.length===1)console.error(e.message);});
 page.on('console',m=>{
  if(m.type()==='error'||/GPUValidationError|Error while parsing WGSL|invalid shader module|device lost/i.test(m.text())){
   if(errors.length<20)errors.push(m.text().slice(0,400));
   if(errors.length===1)console.error(errors[0]);
  }
 });
 try{
  await page.goto(url.href);
  await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:120000});
  if(route==='thermal')await page.getByRole('button',{name:'Advanced thermalling',exact:true}).click();
  else await page.locator(route==='runway'?'#me-cold':'#start-free').click();
  if(route==='runway')await page.keyboard.press('c');
  else await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.telemetry||'{}').speed>20);
  const split=process.env.FLIGHT_FOREST_SPLIT==='1';
  const windows=split?[null,'near','far',null]:route==='runway'?[null,'forest','terrain','sky',null]:[null];
  for(const omit of windows){
   const sample=await page.evaluate(async({omit,warm,length})=>{
    const canvas=document.querySelector('#game'),p=canvas.flightGpu,d=canvas.dataset;
    const wait=async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);};
    p.omit(omit);
    await wait(warm);
    p.reset();
    await wait(length);
    return {...p.snapshot(),mirror:JSON.parse(d.lakeMirror||'null'),resolution:d.meResolution,renderer:d.renderer,station:JSON.parse(d.as33Me).station,
     near:JSON.parse(d.forestIndirect||'null'),far:JSON.parse(d.forestFarIndirect||'null')};
   },{omit,warm:report.windows.length?25:180,length:split||route==='runway'?100:300});
   report.windows.push(sample);
   await save();
   console.log(id,omit,sample.frames,sample.resolution,sample.traffic,sample.allocations,sample.passes['landscape/Me landscape and clouds']);
   if(!omit)await page.screenshot({path:folder+'/'+id+'.png'});
   assert.equal(sample.renderer,'webgpu');
   assert.equal(sample.resolution,'1280x800 / 1280x800');
   if(route==='thermal')assert.equal(sample.station,'cockpit');
   if(omit)assert.ok(sample.omitted>0,omit);
   const {near,far}=sample.traffic;
   assert.ok(near.pages+far.pages>0);
   assert.equal(near.copies+far.copies,mode==='copy'?near.pages+far.pages:0);
   if(sample.timestamps)assert.ok(Object.keys(sample.passes).some(k=>k.startsWith('compute/Forest')));
   assert.deepEqual(errors,[]);
  }
 }finally{await save();await page.close();}
}
try{
 browser=await chromium.launch({channel:'chrome'});
 for(const id of runs.length?runs:['runway-shared','runway-copy','bjorli-copy','bjorli-shared','molde-shared','molde-copy','thermal-copy','thermal-shared'])await profile(id);
}finally{await browser?.close();await server.close();}
