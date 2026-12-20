// Short static visual checks only. No frame-rate measurements.
import {chromium} from 'playwright';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {cpus,totalmem} from 'node:os';
import assert from 'node:assert/strict';
import {presets} from '../src/ui/scenery-review/presets.js';

const [base='http://127.0.0.1:4173/',...flags]=process.argv.slice(2);
const m16=flags.includes('--m16');
const m15=m16||flags.includes('--m15');
const m14=m15||flags.includes('--m14');
const m13=m14||flags.includes('--m13');
const m12=m13||flags.includes('--m12');
const names=m12?[...Object.keys(presets).filter(k=>k!=='eikesdal'&&(m16||!['rapids','current','chute'].includes(k))&&(m15||k!=='mirror')&&(m14||!['tarn','basin','upland'].includes(k))&&(m13||!['farm','bend','pass'].includes(k))),'cockpit']:['valley','runway','forest','canopy','ridge','alpine','cockpit'];
const selected=flags.find(f=>f.startsWith('--views='))?.slice(8).split(',')??(m16?['river','current','chute','rapids']:m15?['mirror','shore','river','bend','basin','tarn','upland']:m14?['tarn','basin','river','upland']:names);
assert.ok(selected.every(k=>names.includes(k)));
const wind=Number(flags.find(f=>f.startsWith('--wind='))?.slice(7)??12);
assert.ok(Number.isInteger(wind)&&wind>=0&&wind<=30);
const hour=Number(flags.find(f=>f.startsWith('--time='))?.slice(7)??14);
assert.ok(hour>=0&&hour<=23.75&&Number.isInteger(hour*4));
await mkdir('tmp',{recursive:true});
const folder=await mkdtemp(m16?'tmp/m16-views-':m15?'tmp/m15-views-':m14?'tmp/m14-views-':m13?'tmp/m13-views-':m12?'tmp/m12-views-':'tmp/m11-views-');
console.log(folder);
const browser=await chromium.launch({channel:'chrome'});
const viewport={width:1440,height:900};
try{
 for(const mode of flags.includes('--candidate')?['after']:flags.includes('--reference')?['before']:['before','after']){
  const page=await browser.newPage({viewport,deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message.slice(0,300));});
  page.on('console',m=>{
   if(/WebGPU uncaptured|SHADER ERROR|Validation Error|Flight startup failed|Error compiling/.test(m.text())){
    errors.push(m.text().slice(0,300));console.error(errors.at(-1));
   }
  });
  const url=new URL(base);
  url.search=new URLSearchParams({location:'bjorli',aircraft:'as33me',preview:'cockpit',
   cockpitinspect:1,viewtrack:'replay',sceneryreview:'valley',wind,time:hour,foundation:1,
   ...(flags.includes('--cinematic')?{atmosphere:'cinematic'}:{}),
   scenery16:m16&&mode==='after'?1:0,
   scenery15:m16||m15&&mode==='after'?1:0,
   scenery14:m15||m14&&mode==='after'?1:0,
   ...(m14?{scenery12:1,scenery13:1}:m13?{scenery12:1,scenery13:mode==='before'?0:1}:m12?{scenery13:0,scenery12:mode==='before'?0:1} : {scenery12:0,...(mode==='before'?{terrainRealism:0,forestRealism:0}:{})})});
  try{
   await page.goto(url.href,{waitUntil:'domcontentloaded'});
   await page.waitForSelector('#scenery-review',{timeout:65000});
   const panel=page.locator('#scenery-review');
   if(await panel.isVisible())await page.keyboard.press('h');
   for(const key of selected){
    const preset=key==='cockpit'?'valley':key;
    await page.evaluate(({key,preset})=>{
     const panel=document.querySelector('#scenery-review');
     panel.querySelector('[data-preset="'+preset+'"]').click();
     if(key==='cockpit')panel.querySelector('[data-view="cockpit"]').click();
    },{key,preset});
    await page.waitForTimeout(m14?(key==='upland'?9500:5400):m13&&key==='village'?5200:2100);
    await page.evaluate(async preset=>{
     const g=document.querySelector('#game');
     let idle=0;
     for(let i=0;i<120;i++){
      const s=g.readTerrainActivity(),v=JSON.parse(g.dataset.vegetationStats||'null');
      const settled=g.dataset.sceneryReview===preset&&g.dataset.terrainLods&&v&&!v.pending&&
       !s.active&&!s.pending&&!s.heightRequests&&!s.heightUpdates&&!s.loadingRings&&!s.blends;
      idle=settled?idle+1:0;
      if(idle===4)return;
      await new Promise(resolve=>setTimeout(resolve,200));
     }
     throw Error('Failed to settle '+preset+' '+g.dataset.vegetationStats);
    },preset);
    const view=await page.evaluate(()=>{
     const g=document.querySelector('#game'),d=g.dataset;
     return {mirror:JSON.parse(d.lakeMirror||'null'),hydro:JSON.parse(d.hydro||'null'),elevation:JSON.parse(d.regionalElevation||'null'),url:location.href,renderer:d.renderer,station:d.sceneryStation,ridge:JSON.parse(d.ridgeLight||'null'),buildings:d.sceneryBuildings,roads:d.sceneryRoads,terrain:{...JSON.parse(d.terrainStream),...g.readTerrainActivity()},
      vegetation:JSON.parse(d.vegetationStats||'null'),lods:d.terrainLods,settings:Object.fromEntries(
       ['wind-speed-setting','trees-setting','time-of-day','condition-date','cloud-quality'].map(id=>[id,document.getElementById(id).value]))};
    });
    const file=folder+'/'+mode+'-'+key;
    if(await panel.isVisible())await page.keyboard.press('h');
    await panel.waitFor({state:'hidden'});
    await page.screenshot({path:file+'.png'});
    if(flags.includes('--motion')&&['river','bend','current','rapids','chute'].includes(key)){
     await page.waitForTimeout(250);
     await page.screenshot({path:file+'-later.png'});
    }
    await writeFile(file+'.json',JSON.stringify({mode,key,viewport,browser:browser.version(),cpu:cpus()[0].model,
     memory:totalmem(),...view,errors},null,2));
    console.log(mode,key,view.station,view.lods,view.vegetation?.forestRealism,view.terrain.fallbackTiles);
    assert.equal(view.terrain.failed,0);
    assert.equal(view.terrain.fallbackTiles,0);
    assert.equal(view.vegetation.pending,false);
    assert.equal(Number(view.settings['time-of-day']),hour);
    if(m15){
     assert.equal(Number(view.settings['wind-speed-setting']),wind);
     if(mode==='after'){
      assert.ok(view.hydro.shoreUpdates>0);
      assert.equal(view.hydro.shoreFailures,0);
      if(['mirror','shore'].includes(key))assert.ok(view.mirror?.passes>0&&view.mirror.terrain>0);
     }
    }
    if(m13)assert.equal(view.vegetation.detailedFlora,m14||mode==='after');
    if(m14&&mode==='after'){
     assert.ok(view.hydro.resident>=9&&view.hydro.lakes>0);
     assert.equal(view.hydro.failed,0);
     assert.ok(view.elevation.nhm>0);
    }
    assert.equal(view.renderer,'webgpu');
    assert.equal(view.station,key==='cockpit'?'cockpit':'landscape');
    assert.equal(view.vegetation?.forestRealism,m12||mode==='after');
    assert.deepEqual(errors,[]);
   }
   if(!await panel.isVisible())await page.keyboard.press('h');
   await page.locator('#scenery-review [data-view="landscape"]').click();
   await page.waitForTimeout(500);
   await page.screenshot({path:folder+'/'+mode+'-viewer.png'});
  }catch(e){
   await page.screenshot({path:folder+'/'+mode+'-error.png'}).catch(()=>{});
   throw e;
  }finally{await page.close();}
 }
}finally{await browser.close();}
