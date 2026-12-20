// Paused scenery pairs only. Keep the current review camera definitions while
// loading M19 or M20 rendering modules directly from the archived Git revision.
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {cpus} from 'node:os';
import {relative} from 'node:path';
import {presets} from '../src/ui/scenery-review/presets.js';
import assert from 'node:assert/strict';

const hours={crest:8,trollveggen:8,romsdalen:17,eikesdal:14,valley:14,andalsnes:14,romsdal:17,moldefjord:14};
const [version='21',selection]=process.argv.slice(2);
const output=version==='22'?'tmp/m22':'tmp/m21';
const keys=selection??(version==='22'?'north50,east50,south50,west50,moldefjord':Object.keys(hours).join(','));
if(version==='22')Object.assign(hours,{north50:14,east50:14,south50:14,west50:14});
assert.ok(['19','20','21','22'].includes(version));
const baseline={'19':'f27b6fc','20':'979e38f'}[version];
const archive={name:'archive-rendering',enforce:'pre',load(id){
 const file=relative(process.cwd(),id.split('?')[0]);
 if(/^src\/(rendering|app|scenery)/.test(file)&&file.endsWith('.js'))
  return execFileSync('git',['show',baseline+':'+file],{encoding:'utf8',maxBuffer:8e6});
}};
await mkdir(output,{recursive:true});
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:4191,hmr:false,watch:null},
 plugins:baseline?[archive]:[]});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const viewport={width:1280,height:800};
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 const errors=[];
 function fail(error){if(errors.length<6){errors.push(error);console.error(error);}}
 page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile|RangeError|Failed to execute/i.test(m.text()))fail(m.text().slice(-500));});
 page.on('pageerror',e=>fail(e.stack?.slice(0,500)));
 const url=new URL(server.resolvedUrls.local[0]);
 const first=keys.split(',')[0];
 url.search=new URLSearchParams({location:'bjorli',aircraft:'as33me',preview:'cockpit',cockpitinspect:1,viewtrack:'replay',
  sceneryreview:first,wind:12,time:hours[first],foundation:1,clean:1,scenery20:version==='19'?0:1,scenery21:Number(version)>=21?1:0});
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#scenery-review',{state:'attached',timeout:85000});
 for(const key of keys.split(',')){
  assert.ok(Object.hasOwn(hours,key));
  await page.evaluate(([k,h])=>{
   document.querySelector('[data-preset="'+k+'"]').click();
   const time=document.querySelector('#review-time');
   time.value=h;time.dispatchEvent(new Event('input'));time.dispatchEvent(new Event('change'));
  },[key,hours[key]]);
  await page.waitForTimeout(key==='valley'?4000:9500);
  const info=await page.evaluate(async k=>{
   const g=document.querySelector('#game'),d=g.dataset;
   let idle=0;
   for(let i=0;i<130;i++){
    const s=g.readTerrainActivity(),h=JSON.parse(d.hydro||'null'),v=JSON.parse(d.vegetationStats||'null');
    const ok=d.sceneryReview===k&&d.terrainLods&&v&&!v.pending&&h&&!h.inFlight&&
     !s.active&&!s.pending&&!s.heightRequests&&!s.heightUpdates&&!s.loadingRings&&!s.blends;
    idle=ok?idle+1:0;
    if(idle>=4)break;
    await new Promise(r=>setTimeout(r,200));
   }
   return {renderer:d.renderer,lods:d.terrainLods,clouds:d.cloudQuality,settled:idle>=4,
    terrain:g.readTerrainActivity(),atmosphere:d.atmosphereProfile,lighting:d.ridgeLight,alpine:d.alpineDetail,cliff:d.trollDetail,scans:d.ktx2Maps,format:d.ktx2Format};
  },key);
  const path=output+'/'+version+'-'+key;
  await page.screenshot({path:path+'.png'});
  await writeFile(path+'.json',JSON.stringify({version,key,pose:presets[key],time:hours[key],wind:12,viewport,
   browser:browser.version(),cpu:cpus()[0].model,...info,errors},null,2));
  console.log(version,key,info.lods,info.settled,info.alpine,info.scans);
  if(version==='22'){
   assert.ok(info.settled,'Terrain still active at '+key);
   const stats=JSON.parse(info.alpine);
   assert.ok(stats.loads>0&&stats.failed===0&&stats.resident<=12,info.alpine);
  }
  assert.equal(info.renderer,'webgpu');assert.deepEqual(errors,[]);
 }
}finally{await browser?.close();await server.close();}
