// Isolate the Cloud Lab GPU passes from terrain, CPU timing and readback.
// Run the same moving camera with only one WebGPU canvas at a time.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';

const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',hmr:false,watch:null},
 plugins:[{name:'moving-cloud-lab',transform(source,id){
  if(!id.endsWith('/src/ui/cloud-lab.js'))return;
  const size='const w=canvas.clientWidth,h=canvas.clientHeight;',look='camera.lookAt(0,target,0);';
  assert.ok(source.includes(size)&&source.includes(look));
  return source.replace(size,'const w=1440,h=900;')
   .replace(look,look+'camera.rotateY(Math.sin(now*.0009)*.32);');
 }}]});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({channel:'chrome'});
 console.log('Chrome',browser.version());
 for(const mode of ['plumes','convection','convection','plumes']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Error compiling/i.test(m.text()))errors.push(m.text().slice(0,300));});
  await page.goto(server.resolvedUrls.local[0]+'clouds.html?cloudMode='+mode);
  await page.selectOption('#scene','field');
  const canvas=page.locator('#current canvas');
  await page.waitForFunction(()=>JSON.parse(document.querySelector('#current canvas')?.dataset.flightPasses||'{}').frames>=360,null,{timeout:60000});
  const {cloudResolution,flightPasses}=await canvas.evaluate(c=>({...c.dataset}));
  const {gpuMedianMs}=JSON.parse(flightPasses);
  assert.deepEqual(errors,[]);
  assert.ok(gpuMedianMs?.['Cumulus motion']>0,'WebGPU timestamps unavailable');
  console.log(mode,cloudResolution,gpuMedianMs);
  await page.close();
 }
}finally{await browser?.close();await server.close();}
