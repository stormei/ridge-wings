// Matched WebGPU camera replays. One metre per four frames upstream.
import {reviewPose,presets} from '../src/ui/scenery-review/presets.js';
import {riverProfile} from '../src/scenery/bjorli/m16-profile.js';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const label=process.argv[2]??'candidate';
assert.match(label,/^[a-z0-9-]+$/);
const regional=process.argv.includes('--regional');
// Downstream endpoint, upstream unit tangent and surveyed elevation.
const rivers={
 valley:[63985,77091.9,-.969175,.246373,513.9,'R002072944-10793113-0'],
 upland:[14136,103348.9,-.913244,-.407413,1021.7,'R012043844-12426135-0'],
 west:[-26730.8,82090.6,.864356,.50288,395,'R075003226-10789757-0']
};
const dir=(regional?'tmp/regional-rapids/':'tmp/rapids/')+label;
mkdirSync(dir,{recursive:true});
const control=label.startsWith('control'),paired=label.startsWith('paired');
// Instrument only this test server. Missing or cancelled detail must not
// be mistaken for a successful low-cost run of the new renderer.
const server=await createServer({plugins:[{name:'rapid-probe',transform(code,id){
 if(id.endsWith('/rapids-stream.js'))return code.replace('root.add(...meshes);',
  `root.add(...meshes); if(regional===${regional})globalThis.rapidProbe=active;`).replace('entry.base.visible=!near;', 'if(globalThis.coarseOnly)near=false;entry.base.visible=!near;');
}}],logLevel:'error',server:{hmr:false,watch:null,host:'127.0.0.1',port:4280}});
await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 for(const mode of ['explorer','cockpit']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
   if(/detail unavailable|WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling|Unable to compile/i.test(m.text())){
    console.error(m.text().slice(0,600));errors.push(m.text().slice(-300));
   }
  });
  await page.goto(server.resolvedUrls.local[0]+'?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&cockpitinspect=1&viewtrack=replay'+(label.startsWith('control')?'&rapids=0':'')+(mode==='explorer'?'&sceneryreview=explorer':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#game')?.dataset.terrainLods?.split(',').length===7,null,{timeout:150000});
  if(mode==='explorer'){
   if(!regional)await page.selectOption('.explorer select','rapids');
   await page.keyboard.press('h');
  }
  for(const key of (regional?Object.keys(rivers):['rapids','chute'])){
   const [x,z,ux,uz,h,id]=rivers[key]??[];
   const pose=regional?{x,z,pitch:-17,heading:Math.atan2(ux,-uz)*180/Math.PI}:presets[key];
   const {level,dx,dz}=regional?{level:h,dx:-ux,dz:-uz}:riverProfile(pose.x,pose.z);
   const row=reviewPose({...pose,agl:regional?12:key==='chute'?5:15,view:mode==='explorer'?'landscape':'cockpit'},
    {frame:{toSceneY:h=>h-583},elevationMsl:()=>level});
   await page.evaluate(row=>{
    const t=document.querySelector('#game').flightViewTrack;
    t.pin??=t.load;t.load=()=>t.pin([row]);t.load();
   },row);
   await page.waitForTimeout(10000);
   await page.waitForFunction(()=>{
    const s=document.querySelector('#game').readTerrainActivity();
    return !s.loadingRings&&!s.blends&&!s.pending;
   },null,{timeout:120000});
   if(!control){
    await page.waitForFunction((id)=>id?window.rapidProbe?.get(id)?.base.visible===false:window.rapidProbe?.size>0,id??null,{timeout:30000});
    const batches=await page.evaluate(()=>{
     const entries=[...window.rapidProbe].filter(([,entry])=>!entry.base.visible);
     return entries.map(([key,entry])=>[key,...entry.meshes.map(m=>m.geometry.attributes.position.count)]);
    });
    console.log(key,batches);
    assert.ok(batches.some(b=>(!id||b[0]===id)&&b[2]>0));
   }
   await page.screenshot({path:dir+'/'+mode+'-'+key+'.png'});
   assert.deepEqual(errors,[]);
   if(key!==(regional?'valley':'rapids'))continue;
   // Alternating order balances warmup and sustained GPU load. Each arm
   // replays the same trajectory with the worker data still resident.
   const blocks=[];
   for(const coarse of (paired?[true,false,false,true]:[control])){
    await page.evaluate(coarse=>{window.coarseOnly=coarse;},coarse);
    const result=await page.evaluate(async ({row,dx,dz})=>{
     const c=document.querySelector('#game'),t=c.flightViewTrack,times=[];
     let last;
     for(let i=0;i<270;i++){
      const pose=row.slice();
      for(const j of [0,7]){pose[j]-=dx*i*.25;pose[j+2]-=dz*i*.25;}
      t.load=()=>t.pin([pose]);t.load();
      const now=await new Promise(requestAnimationFrame);
      if(i>=30)times.push(now-last);
      last=now;
     }
     if(window.rapidProbe){
      const visible=[...window.rapidProbe.values()].filter(entry=>!entry.base.visible);
      if(Boolean(visible.length)===window.coarseOnly)throw Error('Wrong water mesh active');
     }
     times.sort((a,b)=>a-b);
     return {renderer:c.dataset.renderer,scale:c.dataset.renderScale,quality:c.dataset.cloudQuality??document.querySelector("#cloud-quality").value,median:times[120],p95:times[228],peak:times.at(-1),over25:times.filter(v=>v>25).length};
    },{row,dx,dz});
    console.log(mode,coarse?'original':'revised',browser.version(),result);
    assert.equal(result.renderer,'webgpu');
    blocks.push({coarse,...result});
   }
   await page.evaluate(()=>{window.coarseOnly=false;});
   writeFileSync(dir+'/'+mode+'.json',JSON.stringify(paired?blocks:blocks[0]));
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser?.close();await server.close();}
