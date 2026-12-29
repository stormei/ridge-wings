// Instrument only the local Playwright response, separately from timed runs.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import plan from '../benchmarks/m74.json' with {type:'json'};

const browser=await chromium.launch({channel:'chrome'});
try{
 for(const port of process.argv.length>2?process.argv.slice(2):[4280,4281]){
  assert.match(String(port),/^\d+$/);
  const p=await browser.newPage({viewport:plan.viewport,deviceScaleFactor:1});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   window.resources={};
   for(const [name,type] of [['Buffer',GPUBuffer],['Texture',GPUTexture]]){
    const create=GPUDevice.prototype['create'+name],destroy=type.prototype.destroy;
    const live=new WeakSet(),counts=window.resources[name]={created:0,destroyed:0};
    GPUDevice.prototype['create'+name]=function(...args){
     const resource=create.apply(this,args);
     live.add(resource);counts.created++;
     return resource;
    };
    type.prototype.destroy=function(){
     if(live.delete(this))counts.destroyed++;
     return destroy.call(this);
    };
   }
  });
  await p.route('**/assets/renderer-*.js',async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace(/syncObject\((\w+),(\w+),(\w+)\)\{/,'$&window.flightRenderer=this;');
   await route.fulfill({response,body});
  });
  await p.goto('http://127.0.0.1:'+port+'/'+plan.query,{waitUntil:'domcontentloaded'});
  await p.locator('#setup-progress.complete').waitFor({state:'attached',timeout:150000});
  await p.click('#me-cold');
  await p.waitForTimeout(3000);
  const rows=[];
  for(let i=0;i<4;i++){
   if(i)await p.click('#me-mode-cold');
   await p.locator('#landing-start').waitFor();
   await p.selectOption('#landing-wind',plan.wind);
   await p.click('#landing-start');
   for(const view of ['cockpit','chase']){
    if(view==='chase')await p.keyboard.press('c');
    await p.waitForTimeout(2600);
    const data=await p.evaluate(async()=>{
     const r=window.flightRenderer,{scene,meSubmission:s}=r;
     const start=r.frame,materials=[...s.surfaces.values()].map(v=>v.material);
     let binds=0;
     const hooks=materials.map(m=>m.onBindObservable.add(()=>binds++));
     try{
      const limit=performance.now()+20000;
      while(r.frame-start<60){
       if(performance.now()>limit)throw Error('Renderer stopped');
       await new Promise(requestAnimationFrame);
      }
     }finally{materials.forEach((m,i)=>m.onBindObservable.remove(hooks[i]));}
     const packed=scene.meshes.filter(m=>m.name.startsWith('Me rigid '));
     const streams=new Set();
     for(const mesh of packed){
      for(const kind of mesh.getVerticesDataKinds())streams.add(mesh.getVertexBuffer(kind).getBuffer());
      streams.add(mesh.geometry.getIndexBuffer());
     }
     const stale=scene.materials.reduce((n,m)=>n+Object.values(m.meshMap??{}).filter(o=>o?.isDisposed()).length,0);
     return {streams:streams.size,stale,frames:r.frame-start,binds:binds/(r.frame-start),meshes:scene.meshes.length,
      geometries:scene.geometries.length,materials:scene.materials.length,textures:scene.textures.length,
      packed:packed.length,packedVertices:packed.reduce((n,m)=>n+m.getTotalVertices(),0),
      aircraft:[...r.entries.values()].filter(e=>e.me).length,slots:s.surfaces.size,
      budget:r.bindGroupBudget.stats,stats:s.stats,resources:window.resources};
    });
    rows.push({cycle:i+1,view,...data});
   }
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({port,rows}));
  await p.close();
 }
}finally{await browser.close();}
