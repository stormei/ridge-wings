// Matched, paused WebGPU scenery inspections. No flight timing.
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdir,mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {cpus,totalmem} from 'node:os';
import assert from 'node:assert/strict';
import {presets} from '../src/ui/scenery-review/presets.js';

const [modes='15,16,17',views='shore,mirror,rapids,chute,tarn,eikesdal']=process.argv.slice(2);
if(modes==='compare'){
 const [reference,candidate=reference,keys='shore,mirror,rapids,chute,tarn,eikesdal']=process.argv.slice(3);
 for(const key of keys.split(',')){
  const images=[];
  let expected;
  for(const mode of ['15','16','17']){
   const path=(mode==='17'?candidate:reference)+'/'+mode+'-'+key;
   const d=JSON.parse(await readFile(path+'.json','utf8'));
   const url=new URL(d.url);
   assert.equal(url.searchParams.get('sceneryreview'),key);
   assert.equal(url.searchParams.get('scenery17'),mode==='17'?null:'0');
   assert.equal(url.searchParams.get('scenery16'),mode==='15'?'0':null);
   for(const field of ['pitch','heading','agl'])assert.equal(Number(url.searchParams.get(field)),d.pose[field]);
   for(const name of ['scenery16','scenery17'])url.searchParams.delete(name);
   const settings=[url.search,d.pose,d.settings,d.viewport,d.browser,d.cpu,d.memory,d.station,d.renderer,d.lods];
   expected??=settings;
   assert.deepEqual(settings,expected);
   assert.deepEqual(d.errors,[]);
   assert.equal(d.renderer,'webgpu');
   assert.equal(d.station,'landscape');
   assert.equal(d.mode,mode);
   assert.equal(d.lods,'z18,z17,z16,z15,z14,z13,z12');
   assert.equal(d.hydro.failed+d.hydro.shoreFailures+d.terrain.fallbackTiles+d.terrain.failed,0);
   assert.ok(d.hydro.shoreUpdates>0);
   if(['shore','mirror','tarn','eikesdal'].includes(key)||mode!=='15'&&['rapids','chute'].includes(key)){
    assert.ok(d.mirror?.terrain>0&&d.mirror.passes>0);
    assert.equal(d.mirror.river,['rapids','chute'].includes(key));
    if(mode==='17')assert.deepEqual([d.mirror.width,d.mirror.height],[896,560]);
   }
   const {width,height,channels,out}=decodeRgbPng(await readFile(path+'.png'));
   assert.deepEqual([width,height],[d.viewport.width,d.viewport.height]);
   const luma=new Float32Array(width*height);
   for(let p=0,i=0;p<luma.length;p++,i+=channels)luma[p]=.2126*out[i]+.7152*out[i+1]+.0722*out[i+2];
   images.push(luma);
  }
  // Absolute luma change across the entire frame, including moving water and clouds.
  const change=images.slice(0,2).map(a=>(a.reduce((sum,v,i)=>sum+Math.abs(v-images[2][i]),0)/a.length).toFixed(2));
  console.log(key,'M17 vs M15',change[0],'M17 vs M16',change[1]);
 }
 process.exit(0);
}
await mkdir('tmp',{recursive:true});
const folder=await mkdtemp('tmp/m17-qa-');
console.log(folder);
const server=await createServer({server:{host:'127.0.0.1',port:4187,hmr:false,watch:null}});
await server.listen();
const viewport={width:1440,height:900};
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 for(const mode of modes.split(',')){
  assert.ok(['15','16','17'].includes(mode));
  const page=await browser.newPage({viewport,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
   if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling/i.test(m.text())){
    errors.push(m.text().slice(0,600));console.error(errors.at(-1));
   }
  });
  const url=new URL(server.resolvedUrls.local[0]);
  url.search=new URLSearchParams({location:'bjorli',aircraft:'as33me',preview:'cockpit',cockpitinspect:1,
   viewtrack:'replay',sceneryreview:views.split(',')[0],wind:12,time:14,foundation:1,clean:1,
   ...(mode==='15'?{scenery16:0}:{}),...(mode!=='17'?{scenery17:0}:{})});
  try{
   await page.goto(url.href,{waitUntil:'domcontentloaded'});
   await page.waitForSelector('#scenery-review',{state:'attached',timeout:110000});
   for(const key of views.split(',')){
    assert.ok(Object.hasOwn(presets,key));
    await page.evaluate(key=>document.querySelector('#scenery-review [data-preset="'+key+'"]').click(),key);
    await page.waitForTimeout(key==='eikesdal'?12000:5500);
    await page.evaluate(async key=>{
     const g=document.querySelector('#game');
     let idle=0;
     for(let i=0;i<240;i++){
      const s=g.readTerrainActivity(),v=JSON.parse(g.dataset.vegetationStats||'null'),h=JSON.parse(g.dataset.hydro||'null');
      const ok=g.dataset.sceneryReview===key&&g.dataset.terrainLods&&v&&!v.pending&&h&&!h.inFlight&&
       !s.active&&!s.pending&&!s.heightRequests&&!s.heightUpdates&&!s.loadingRings&&!s.blends;
      idle=ok?idle+1:0;
      if(idle===4)return;
      await new Promise(resolve=>setTimeout(resolve,200));
     }
     throw Error('Failed to settle '+key+' '+JSON.stringify([g.readTerrainActivity(),g.dataset.vegetationStats,g.dataset.hydro]));
    },key);
    const info=await page.evaluate(()=>{
     const g=document.querySelector('#game'),d=g.dataset;
     return {url:location.href,renderer:d.renderer,station:d.sceneryStation,lods:d.terrainLods,
      mirror:JSON.parse(d.lakeMirror||'null'),hydro:JSON.parse(d.hydro),terrain:JSON.parse(d.terrainStream),
      settings:Object.fromEntries(['wind-speed-setting','trees-setting','time-of-day','condition-date','cloud-quality'].map(id=>[id,document.getElementById(id).value]))};
    });
    const path=folder+'/'+mode+'-'+key;
    await page.screenshot({path:path+'.png'});
    await writeFile(path+'.json',JSON.stringify({mode,key,pose:presets[key],viewport,browser:browser.version(),
     cpu:cpus()[0].model,memory:totalmem(),...info,errors},null,2));
    console.log(mode,key,info.renderer,info.lods,info.mirror,info.hydro.shoreUpdates);
    assert.equal(info.renderer,'webgpu');
    assert.equal(info.station,'landscape');
    assert.equal(info.terrain.failed,0);
    assert.equal(info.terrain.fallbackTiles,0);
    assert.equal(info.hydro.failed,0);
    assert.ok(info.hydro.shoreUpdates>0);
    assert.equal(info.hydro.shoreFailures,0);
    assert.deepEqual(errors,[]);
   }
  }finally{await page.close();}
 }
}finally{await browser?.close();await server.close();}
