// Inspect matching production lake and river captures outside timed flights.
import {preview} from 'vite';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

const [, ,outDir='tmp/m140/release',label='m140']=process.argv;
assert.match(label,/^[a-z0-9_-]+$/i);
const folder='tmp/m140/'+label;
await mkdir(folder,{recursive:true});
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='error'||/GPUValidationError|Error while parsing WGSL|device lost/i.test(m.text()))errors.push(m.text().slice(0,300));
 });
 await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer&clean=1&viewpoint=lake');
 const choice=page.getByLabel('Go to viewpoint');
 await choice.waitFor({timeout:120000});
 for(const view of ['lake','rapids']){
  const previous=await page.evaluate(()=>JSON.parse(document.querySelector('#game').dataset.lakeMirror||'{}').passes??0);
  await choice.selectOption(view);
  await page.waitForTimeout(3000);
  await page.waitForFunction(previous=>{
   const c=document.querySelector('#game'),t=c.readTerrainActivity?.();
   return t&&!t.loadingRings&&!t.pending&&!t.blends&&JSON.parse(c.dataset.lakeMirror||'{}').passes>previous;
  },previous,{timeout:60000});
  const info=await page.evaluate(()=>JSON.parse(document.querySelector('#game').dataset.lakeMirror));
  console.log(view,info);
  await page.screenshot({path:folder+'/'+view+'.jpg',quality:96});
  assert.ok(Number.isFinite(info.level)&&info.draws>0);
  assert.equal(info.river,view==='rapids');
  assert.deepEqual(errors,[]);
 }
}finally{await browser?.close();await server.close();}
