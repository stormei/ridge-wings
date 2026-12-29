// Paused inspection only. Instrument Playwright's local response to check
// mesh ownership without adding a live renderer handle to the application.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import plan from '../benchmarks/m74.json' with {type:'json'};

const args=process.argv.slice(2);
const milestone=/^--m(78|79|80|81)$/.test(args[0])?Number(args.shift().slice(3)):77;
const preview=n=>'http://127.0.0.1:'+(4201+n)+'/';
const first=milestone===78?76:milestone-1;
const [baseline=preview(first),candidate=preview(milestone)]=args;
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m'+milestone+'-views-');
console.log(dir);
const reference=new Map();
const browser=await chromium.launch({channel:'chrome'});
try{
 const builds=[['M'+first,baseline]];
 if(milestone===78)builds.push(['M77',preview(77)]);
 builds.push(['M'+milestone,candidate],['fallback',candidate]);
 for(const [label,base] of builds){
  const url=new URL(plan.query+'&preview=cockpit&cockpitinspect=1',base);
  assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
  if(label==='M81')url.searchParams.set('m81','1');
  if(label==='fallback'&&milestone!==81)url.searchParams.set('m'+milestone,'0');
  const page=await browser.newPage({viewport:plan.viewport,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{
   if(m.type()==='error'||/Me deck .*fallback/.test(m.text()))errors.push(m.text().slice(0,200));
  });
  await page.route(url.origin+'/assets/renderer-*.js',async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace(/syncObject\((\w+),(\w+),(\w+)\)\{/,
    '$&window.deckRenderer=this;');
   await route.fulfill({response,body});
  });
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const views=page.getByLabel('Cockpit views');
  await views.waitFor({timeout:150000});
  await page.waitForFunction(()=>document.querySelector('#game').dataset.terrainLods?.split(',').length===7,null,{timeout:120000});
  await page.waitForTimeout(4000);
  for(const name of ['Pilot','Dashboard','LX9070','Radio','Switches','CU-34','Wide','Exterior']){
   if(name==='Exterior')await page.keyboard.press('c');
   else await views.selectOption(name);
   await page.waitForTimeout(1400);
   const stats=await page.evaluate(()=>{
    const r=window.deckRenderer;
    if(!r)throw Error('Renderer hook missing');
    const rows=[...r.deck?.parts??[]];
    const batches=(r.deck?.groups??[]).map(e=>[e.draw,e]);
    const active=rows.concat(batches).filter(([,e])=>e.mesh?.isVisible);
    for(const [,g] of batches)if(g.mesh.isVisible&&g.members.some(e=>e.mesh?.isVisible))throw Error('Batch drawn twice');
    const s=r.meSubmission,owned=[...r.entries.values()].filter(e=>e.me);
    return {pacing:!!r.paceMe,optimized:!!r.optimizeMe,submission:s?{...s.stats,entries:owned.length,surfaces:s.surfaces.size,
     duplicates:owned.length-new Set(owned.map(e=>e.mesh)).size}:null,registered:rows.length,active:active.length,bridge:rows.filter(([o])=>r.entries.has(o)).length,
     parts:active.map(([o,e])=>({name:o.name,triangles:e.mesh.getTotalIndices()/3,
      layer:e.mesh.layerMask,world:[...e.mesh.getWorldMatrix().m],material:e.mesh.material.name}))};
   });
   const version=label==='fallback'?milestone-1:Number(label.slice(1));
   assert.equal(stats.pacing,version>=81);
   assert.equal(stats.optimized,version>=80);
   if(version>=79){
    assert.ok(stats.submission?.entries>300&&stats.submission.surfaces>50);
    assert.equal(stats.submission.duplicates,0);
   }else assert.equal(stats.submission,null);
   assert.equal(stats.registered,version>=78?285:version===77?71:0);
   assert.equal(stats.bridge,0);
   if(label==='M77'&&name==='Dashboard')assert.ok(stats.active>0);
   if(label==='M78'&&name==='Dashboard')assert.ok(stats.active>=60);
   writeFileSync(dir+'/'+label+'-'+name+'.json',JSON.stringify(stats));
   const image=decodeRgbPng(await page.screenshot({path:dir+'/'+label+'-'+name+'.png'}));
   if(label===builds[0][0])reference.set(name,image);
   else{
    const ref=reference.get(name);
    assert.equal(ref.out.length,image.out.length);
    let sum=0;
    const hist=new Uint32Array(256);
    for(let i=0;i<image.out.length;i+=image.channels)for(let c=0;c<3;c++){
     const d=Math.abs(image.out[i+c]-ref.out[i+c]);
     hist[d]++;sum+=d;
    }
    const count=image.width*image.height*3;
    let n=0;
    console.log(label,name,stats.active,'mean',+(sum/count).toFixed(3),'p95',hist.findIndex(v=>(n+=v)>=.95*count));
   }
   assert.deepEqual(errors,[]);
  }
  await page.close();
 }
}finally{await browser.close();}
