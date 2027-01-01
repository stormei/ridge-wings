// Normal high-altitude launches, without rendering overrides. Each label must be new.
import {chromium} from 'playwright';
import {preview} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const [outDir,label,...sites] = process.argv.slice(2);
assert.ok(outDir && sites.length && [label,...sites].every(x=>/^[\w-]+$/.test(x)));
await mkdir('tmp/forest-sites',{recursive:true});
const dir='tmp/forest-sites/'+label;
await mkdir(dir);
const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4289,strictPort:true}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 for (const site of sites) {
  await verifySite(site);
 }
}finally{await browser?.close();await server.close();}

async function verifySite(site){
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const url=server.resolvedUrls.local[0]+'?aircraft=as33me&location='+site;
 const report={site,url,browser:browser.version(),outDir,errors:[],assets:{},warnings:[],failed:[]};
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('response',r=>{const {pathname}=new URL(r.url());if(pathname.startsWith('/vegetation/'))report.assets[pathname.split('/').pop()]=r.status()});
 page.on('requestfailed',r=>{if(report.failed.length<5)report.failed.push([new URL(r.url()).pathname,r.failure()])});
 page.on('console',e=>{
  if(e.type()==='error'||/GPUValidationError|Error while parsing WGSL|invalid shader module/i.test(e.text()))report.errors.push(e.text().slice(0,220));
  else if(e.type()==='warning'&&/forest|botanical|vegeta|shader|foliage/i.test(e.text())&&report.warnings.length<10)report.warnings.push(e.text().slice(0,220));
 });
 try {
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:90000});
 await page.locator('#start-free').click({timeout:12000});
 await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('#game').dataset.telemetry||'{}').speed)>20);
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.vegetationStats||'{}').visible>0,null,{timeout:30000});
 await page.waitForTimeout(3500);
 } catch(e) {report.failure=String(e).slice(0,180);process.exitCode=1}
 Object.assign(report,await page.evaluate(async()=>{
   const g=document.querySelector('#game'),d=g?.dataset||{},adapter=await navigator.gpu?.requestAdapter();
   return {renderer:d.renderer,resolution:[g?.width,g?.height],gpu:adapter?.info?.vendor,software:adapter?.info?.isFallbackAdapter,
    forest:JSON.parse(d.vegetationStats||'{}'),station:JSON.parse(d.as33Me||'{}').station,credit:document.querySelector('.terrain-credit')?.textContent,
    speed:JSON.parse(d.telemetry||'{}').speed,far:JSON.parse(d.forestFarIndirect||'{}')};
 }));
 await page.screenshot({path:dir+'/'+site+'.png'});
 await page.close();
 await writeFile(dir+'/'+site+'.json',JSON.stringify(report,null,2));
 const {forest:f,assets:a}=report;
 console.log(site,report.station,report.renderer,report.gpu,report.resolution,report.speed,{loaded:f.botanical,lod:f.lod,visible:f.visible,triangles:f.treeTriangles},a,report.errors.slice(0,3),report.failure||'');
 const loaded=a[site+'.bin']===200 && a['botanical-models.bin']===200 && a['enlb-leaves.bin']===200 &&
  (a['botanical-crowns.bin']===200||a['botanical-cinematic-crowns.bin']===200);
 if(!loaded||!f.botanical||!f.visible||!f.lod?.slice(2).some(n=>n>0)||
    report.renderer!=='webgpu'||report.software||!report.gpu||report.errors.length)process.exitCode=1;
}
