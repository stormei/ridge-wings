// Vite dev only. Sweep fixed views to isolate first-use costs. No timing
// series or endurance flight uses this interception or these camera jumps.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {traceTransitions} from './m81-trace.mjs';
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';

const url=new URL(process.env.SCENERY_URL??'http://127.0.0.1:4173/');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
url.search='?location=molde&aircraft=as33me&cloudMode=m66';
mkdirSync('tmp',{recursive:true});
const dir=mkdtempSync('tmp/m84-views-');
console.log(dir);
const errors=[];
const b=await chromium.launch({channel:'chrome'});
try{
 const p=await b.newPage({viewport:{width:1440,height:900}});
 await traceTransitions(p);
 p.on('console',m=>{
  if(/Arrival preparation skipped|WebGPU uncaptured|SHADER ERROR/i.test(m.text()))errors.push(m.text().slice(0,300));
 });
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/src/app/game.js*',async r=>{
  const response=await r.fetch(),src=await response.text();
  const at=src.indexOf('if(replica?.live)replica.guide()');
  assert.ok(at>=0,'Expected the game dev module');
  const code=`
   if(window.pos){
    const site=scenerySites.bjorli,r=window.pos,x=(site.lon-AIRPORT.lon)*111320*Math.cos(AIRPORT.lat*Math.PI/180),z=(AIRPORT.lat-site.lat)*111320,y=site.elevationM-AIRPORT.elevationM;
    camera.position.set(x-.66*r,y+460+.072*r,z-.7513*r);worldPosition.copy(camera.position);
    camera.near=1;camera.fov=55;camera.lookAt(x,y,z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    camera.userData.landscapeOnly=true;aircraft.visible=false;
    if(!window.stats){
     window.stats=[];let row;
     function wrap(obj,k){
      const f=obj[k];
      if(!f)return;
      obj[k]=function(...args){
       const t=performance.now();
       if(k==='render'&&obj===renderer){
        row={pos:window.pos,t,entries:renderer.entries.size,draws:renderer.info.render.calls};
        window.stats.push(row);
       }
       const value=f.apply(this,args);
       const name=obj===renderer.scene?'scene':k;
       if(row)row[name]=(row[name]||0)+performance.now()-t;
       return value;
      };
     }
     for(const k of ['render','syncObject','syncMaterial','prepareShadows'])wrap(renderer,k);
     wrap(renderer,'prepareArrivalMesh');wrap(renderer.materials,'texture');wrap(renderer.scene,'render');wrap(renderer.geometry,'sync');wrap(arrivals,'update');
    }
   }
  `;
  await r.fulfill({response,body:src.slice(0,at)+code+src.slice(at)});
 });
 await p.goto(url.href,{waitUntil:'domcontentloaded'});
 await p.locator('#setup-progress.complete').waitFor({state:'attached',timeout:140000});
 for(const [pos,wait] of [[14300,9500],[13950,5000],[13100,3500],[12050,3500],[10930,10000],[8500,4000],[5400,6000],[4900,4000],[4250,5000],[4060,6500],[3500,3000]]){
  await p.evaluate(x=>window.pos=x,pos);await p.waitForTimeout(wait);
  const result=await p.evaluate(()=>({rows:window.stats,...window.transitionTrace}));
  writeFileSync(dir+'/trace.json',JSON.stringify(result));
  assert.deepEqual(errors,[]);
  const rows=result.rows.filter(s=>s.pos===pos);
  assert.ok(rows.length);
  const peak=rows.reduce((a,b)=>a.render>b.render?a:b);
  console.log({pos,frames:rows.length,peakRender:peak.render,materials:peak.syncMaterial,
   scene:peak.scene,peakArrival:Math.max(...rows.map(s=>s.update||0))});
 }
}finally{await b.close()}
