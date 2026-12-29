// Diagnostic only. Inject a read-only reference in Playwright's local
// response to inspect M76 without shipping a debug API or modifying dist.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import plan from '../benchmarks/m74.json' with {type:'json'};

const url=new URL(plan.query,process.argv[2]??'http://127.0.0.1:4277/');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:plan.viewport,deviceScaleFactor:1});
 const scripts=new Set(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(['error','warning'].includes(m.type()))console.warn(m.text().slice(0,300))});
 page.on('response',r=>{
  const path=new URL(r.url());
  if(path.origin===url.origin&&path.pathname.endsWith('.js'))scripts.add(path.pathname.slice(1));
 });
 await page.route(url.origin+'/assets/renderer-*.js',async route=>{
  const response=await route.fetch();
  const body=(await response.text()).replace(/syncObject\((\w+),(\w+),(\w+)\)\{/,
   '$&window.auditRenderer=this;window.auditRoot=$2;');
  await route.fulfill({response,body});
 });
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:160000});
 const readyMs=await page.evaluate(()=>performance.now());
 await page.click('#me-cold');
 await page.waitForTimeout(3100);
 const result={url:url.href,browser:browser.version(),readyMs};
 for(const phase of ['start','final']){
  if(phase==='final'){
   await page.selectOption('#landing-wind',plan.wind);
   await page.click('#landing-start');
   await page.waitForTimeout(2200);
   await page.keyboard.press('c');
   await page.waitForTimeout(4600);
  }
  result[phase]=await page.evaluate(async()=>{
   const r=window.auditRenderer,root=window.auditRoot;
   if(!r||!root)throw Error('M76 syncObject hook missing. Check production renderer structure.');
   const stats={nodes:0,visible:0,drawable:0,foreground:0,forest:0,props:0};
   root.traverse(()=>stats.nodes++);
   root.traverseVisible(o=>{
    stats.visible++;
    if(!o.geometry||!o.material)return;
    stats.drawable++;
    if(r.mePass?.state.foreground.has(o.batchSource??o))stats.foreground++;
    if(/^Forest (LOD |shadows)/.test(o.name))stats.forest++;
    if(o.residentProp)stats.props++;
   });
   const snapshot={...stats,entries:r.entries.size,visibleEntries:[...r.entries.values()].filter(e=>e.mesh.isVisible).length,
    babylonMeshes:r.scene.meshes.length};
   // Diagnostic only. Classify outside the measured interval. Tiny calls
   // often round to zero, so accumulate across the whole observation.
   if(r.meSubmission){
    const s=r.meSubmission,owned=[...r.entries.values()].filter(e=>e.me);
    snapshot.submission={...s.stats,entries:owned.length,surfaces:s.surfaces.size,
     active:owned.filter(e=>e.mesh.isVisible).length,
     duplicates:owned.length-new Set(owned.map(e=>e.mesh)).size};
   }
   const original=r.syncObject,first=r.frame,groups={};
   if(r.deck){
    const draw=r.drawMeDeck;
    snapshot.native=r.deck.stats;
    snapshot.duplicateEntries=[...r.deck.parts.keys()].filter(part=>r.entries.has(part)).length;
    const native=groups.native={calls:0,ms:0};
    r.drawMeDeck=function(...args){
     native.calls++;
     const start=performance.now();
     const value=draw.apply(this,args);
     native.ms+=performance.now()-start;
     return value;
    };
   }
   if(r.meSubmission){
    const submit=r.submitMe,g=groups.aircraft={calls:0,ms:0};
    r.submitMe=function(o,entry,camera){
     if(entry)return submit.call(this,o,entry,camera);
     g.calls++;
     const start=performance.now();
     const value=submit.call(this,o,entry,camera);
     g.ms+=performance.now()-start;
     return value;
    };
   }
   r.syncObject=function(o,...args){
    if(!o.geometry||!o.material)return original.call(this,o,...args);
    const key=this.mePass?.state.foreground.has(o.batchSource??o)?'foreground':
     o.residentProp?'props':/^Forest (LOD |shadows)/.test(o.name)?'forest':
     o.userData.compactTerrain?'terrain':'other';
    const g=groups[key]??={calls:0,ms:0};
    g.calls++;
    const start=performance.now();
    const value=original.call(this,o,...args);
    g.ms+=performance.now()-start;
    return value;
   };
   try{
    const timeout=performance.now()+15000;
    while(r.frame-first<120){
     if(performance.now()>timeout)throw Error('Did not render 120 frames');
     await new Promise(requestAnimationFrame);
    }
   }finally{delete r.syncObject;delete r.drawMeDeck;delete r.submitMe;}
   return {...snapshot,frames:r.frame-first,groups};
  });
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({...result,scripts:[...scripts].sort()},null,2));
}finally{await browser.close();}
