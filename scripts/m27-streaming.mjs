// Production preview with controlled external tiles, or live provider smoke.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {preview} from 'vite';
import {chromium} from 'playwright';
import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import config from '../benchmarks/foundation.json' with {type:'json'};

const [outDir='dist',mode='replay']=process.argv.slice(2);
assert.ok(['live','explorer','replay'].includes(mode));
const live=mode==='live',dir='tmp/m27/'+outDir.split('/').at(-1)+'-'+mode;
mkdirSync(dir,{recursive:true});
const fixture={name:'controlled-terrain',configurePreviewServer(server){
 const tile=readFileSync('tmp/m2-qa/11-1070-568.png');
 server.middlewares.use('/fixture',(req,res)=>{
  res.setHeader('Content-Type','image/png');res.end(tile);
 });
 server.middlewares.use((req,res,next)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!/^\/assets\/[\w.-]+\.js$/.test(path))return next();
  res.setHeader('Content-Type','text/javascript');
  res.end(readFileSync(outDir+path,'utf8').replaceAll('https://server.arcgisonline.com/','/fixture/photo/')
   .replaceAll('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/','/fixture/height/'));
 });
}};
const server=await preview({plugins:live?[]:[fixture],build:{outDir},preview:{host:'127.0.0.1',port:4197,strictPort:true}});
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.setDefaultTimeout(120000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|terrain imagery unavailable/.test(m.text()))errors.push(m.text().slice(0,180));});
 const url='http://127.0.0.1:4197/?location=bjorli&aircraft=as33me&foundation=1&preview=cockpit&perf=1';
 await page.addInitScript(weather=>sessionStorage.setItem('flightline-launch-plan',JSON.stringify({
  location:'bjorli',mode:'free',realism:0,weather:{...weather,dropoff:{x:67330,z:53500},'wind-speed-setting':0,'atmosphere-model':'fair','dropoff-height-ft':4000}
 })),config.weather);
 await page.goto(url+(live?'&plan=1':'&cockpitinspect=1&viewtrack=replay'+(mode==='explorer'?'&sceneryreview=explorer':'')),{waitUntil:'domcontentloaded'});
 await page.waitForTimeout(6000);
 console.log('startup',await page.evaluate(()=>[document.querySelector('#game')?.dataset.terrainLods,document.body.innerText.slice(0,160)]),errors.slice(0,4));
 await page.waitForFunction(live=>{
  const c=document.querySelector('#game');
  return c?.dataset.terrainLods?.split(',').length===7&&(live?!!c.dataset.terrainAir:!!c.flightViewTrack);
 },live,{timeout:120000});
 console.log('ready',browser.version(),errors);
 await page.waitForTimeout(4000);
 const sample=async({rows,count})=>{
  const c=document.querySelector('#game'),t=c.flightViewTrack;
  const read=()=>({activity:c.readTerrainActivity(),grid:JSON.parse(c.dataset.terrainGrid||'{}'),air:c.dataset.terrainAir});
  const start=read(),times=[];
  let clearance=Infinity;
  if(rows){t.load(rows);t.play();}
  let last=performance.now();
  do{
   await new Promise(requestAnimationFrame);
   const now=performance.now();times.push(now-last);last=now;
   if(!t&&c.dataset.terrainAir){
    const a=JSON.parse(c.dataset.terrainAir);
    clearance=Math.min(clearance,a.y+583-a.contactMslM);
   }
  }while(rows?t.playing:times.length<count);
  return {times,start,end:read(),clearance};
 };
 async function record(name,args){
  const data=await page.evaluate(sample,args);
  if(live){
   const a=JSON.parse(data.start.air),b=JSON.parse(data.end.air);
   const metres=Math.hypot(b.x-a.x,b.z-a.z);
   console.log('Live flight',a.x,a.z,b.x,b.z,metres);
   console.log('Minimum live clearance',data.clearance);
   assert.ok(metres>150&&Number.isFinite(data.clearance)&&data.clearance>100);
  }
  const times=data.times.sort((a,b)=>a-b),q=p=>+times[Math.floor(times.length*p)].toFixed(1);
  const result={name,frames:times.length,ms:Math.round(times.reduce((a,b)=>a+b,0)),p50:q(.5),p95:q(.95),p99:q(.99),over50:times.filter(t=>t>50).length,
   savedIndexBytes:data.end.activity.savedIndexBytes,
   loaded:data.end.activity.loaded-data.start.activity.loaded,grid:data.end.grid,errors};
  console.log(JSON.stringify(result));
  writeFileSync(dir+'/'+name+'.json',JSON.stringify({result,...data}));
  assert.equal(await page.locator('#game').getAttribute('data-renderer'),'webgpu');
  assert.deepEqual(errors,[]);
 }
 if(mode==='explorer'){
  const select=page.locator('.explorer select');
  for(const name of ['fjordNorth','valleyRiver','forestLake','home']){
   await select.selectOption(name);
   await record(name,{count:180});
  }
  await page.locator('.explorer [data-move]').click();
  await record('moving',{count:360});
  await page.locator('.explorer [data-move]').click();
 }else if(live){
  await page.locator('#simulation-rate').selectOption('1',{force:true});
  await record('flight',{count:420});
 }
 else{
  const rows=JSON.parse(readFileSync('tmp/m27/glide.json')).map(([x,y,z,h])=>{
   const p=new Vector3(x,y,z),plane=Quaternion.RotationYawPitchRoll(Math.PI-h,0,0);
   const eye=new Vector3(0,.9,-.5).applyRotationQuaternionInPlace(plane).add(p);
   return [...p.asArray(),...plane.asArray(),...eye.asArray(),...Quaternion.RotationYawPitchRoll(-h,-.15,0).asArray()];
  });
  await record('glide',{rows});
 }
 if(!live)await page.waitForTimeout(14000);
 await page.screenshot({path:dir+'/end.png'});
 const end=await page.evaluate(()=>{
  const c=document.querySelector('#game');
  return {activity:c.readTerrainActivity(),grid:JSON.parse(c.dataset.terrainGrid||'{}'),
   alpine:JSON.parse(c.dataset.alpineDetail||'{}'),lods:c.dataset.terrainLods};
 });
 console.log('end',end,errors);
 assert.equal(end.grid.fallbackJobs,0);
 assert.ok(end.grid.workerJobs>0);
 assert.equal(end.alpine.failed,0);
 if(!live){
  assert.equal(end.activity.failed,0);
  assert.equal(end.activity.loadingRings,0);
  assert.equal(end.lods.split(',').length,7);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close();}
