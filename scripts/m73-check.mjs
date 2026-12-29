import {chromium} from 'playwright';
import {mkdirSync,mkdtempSync} from 'node:fs';
import assert from 'node:assert/strict';

mkdirSync('tmp',{recursive:true});
const m79=process.argv.includes('--m79'),m78=m79||process.argv.includes('--m78'),m77=m78||process.argv.includes('--m77'),m76=m77||process.argv.includes('--m76'),m75=m76||process.argv.includes('--m75'),m74=m75||process.argv.includes('--m74');
const dir=mkdtempSync(m79?'tmp/m79-browser-':m78?'tmp/m78-browser-':m77?'tmp/m77-browser-':m76?'tmp/m76-browser-':m75?'tmp/m75-browser-':m74?'tmp/m74-browser-':'tmp/m73-browser-');
console.log(dir);
const retina=process.argv.includes('--retina');
const live=process.argv.includes('--live'),baseline=process.argv.includes('--baseline');
const browser=await chromium.launch({channel:'chrome',headless:!live,args:['--start-maximized']});
try{
 const p=await browser.newPage(live?{viewport:null}:retina?
  {viewport:{width:1710,height:913},deviceScaleFactor:2}:{viewport:{width:1440,height:900}});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 if(m77)p.on('console',msg=>{
  if(msg.type()==='error'&&/shader|wgsl|validation error/i.test(msg.text())){
   const error=msg.text().slice(0,450);
   errors.push(error);console.error(error);
  }
 });
 await p.goto((process.env.M73_URL||'http://127.0.0.1:4175/')+'?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73='+(baseline?0:1)+'&field74='+(m74?1:0)+'&field75='+(m75?1:0)+'&field76='+(m76?1:0)+'&field77='+(m77?1:0)+(m78?'&field78=1':'')+(m79?'&field79=1':'')+(process.argv.includes('--native')?'&nativeOutput=1':''),{waitUntil:'domcontentloaded'});
 await p.locator('#setup-progress.complete').waitFor({state:'attached',timeout:160000});
 await p.click('#me-cold');
 await p.locator('#landing-start').waitFor();
 await p.waitForTimeout(3000);
 console.log('ready');
 if(m74)console.log('WebGPU',await p.evaluate(()=>{const c=document.querySelector('#game');return [c.width,c.height,c.dataset.sceneryShadows,c.dataset.authoredTrees]}));
 if(m77)assert.equal(await p.locator('#compare-field').textContent(),m79?'Compare M78':m78?'Compare M77':'Compare M76');
 if(process.argv.includes('--compare')&&m77){
  for(const version of ['0','1']){
   await p.click('#compare-field');
   await p.waitForURL(url=>url.searchParams.get(m79?'field79':m78?'field78':'field77')===version);
   await p.locator('#setup-progress.complete').waitFor({state:'attached',timeout:160000});
   await p.click('#me-cold');
   await p.locator('#compare-field').waitFor();
   assert.equal(await p.locator('#compare-field').textContent(),'Compare M'+((m79?79:m78?78:77)-Number(version)));
   console.log('Comparison loaded','M'+((m79?78:m78?77:76)+Number(version)));
  }
  assert.deepEqual(errors,[]);
 }else if(live){
  await p.bringToFront();
  if(process.argv.includes('--windsock')){
   await p.click('#mast-view');
   await p.keyboard.press('o');
   await p.locator('#mast-weather-wind').waitFor();
  }
  else if(!m74){
   await p.click('#me-fold');
   await p.keyboard.press('c');
   const {width,height}=await p.evaluate(()=>({width:innerWidth,height:innerHeight}));
   await p.mouse.move(width*.45,height*.46);
   await p.mouse.down();
   await p.mouse.move(width*.45+285,height*.46-44,{steps:10});
   await p.mouse.up();
   await p.mouse.wheel(0,165);
  }
  await p.waitForTimeout(2500);
  await p.screenshot({path:dir+'/verge.jpg'});
  assert.deepEqual(errors,[]);
  console.log(m79?'M79 ready for self-launch':m78?'M78 ready for self-launch':m77?'M77 ready for self-launch':m76?'M76 ready for self-launch':m75?'M75 ready for self-launch':m74?'M74 ready for self-launch':'Open for ground inspection');
  await p.waitForEvent('close',{timeout:0});
 }else if(process.argv.includes('--weather')){
  // Open Weather directly from preflight. Exercise the visible sliders
  // and check the local reading before resuming the simulation.
  await p.keyboard.press('o');
  const report=p.locator('#mast-weather-wind');
  await report.waitFor();
  for(const [direction,speed] of [[270,0],[270,26],[90,26]]){
   for(const [name,value] of [['direction',direction],['speed',speed]]){
    const input=p.locator('#wind-'+name+'-setting');
    await input.press('Home');
    const pageStep=name==='direction'?36:3;
    for(let i=0;i<Math.floor(value/pageStep);i++)await input.press('PageUp');
    for(let i=0;i<36;i++){
     const n=Number(await input.inputValue());
     if(n===value)break;
     await input.press(n<value?'ArrowRight':'ArrowLeft');
    }
    assert.equal(Number(await input.inputValue()),value);
   }
   await p.waitForTimeout(3100);
   const text=await report.innerText();
   console.log(direction,speed,text);
   const bearing=Number(text.match(/from (\d+)°/)?.[1]);
   const kt=Number(text.match(/([\d.]+) kt/)?.[1]??0);
   if(speed)assert.ok(kt>2&&Math.abs(bearing-direction)<40,text);
   else assert.ok(kt<1,text);
   await p.screenshot({path:dir+'/wind-'+direction+'-'+speed+'.jpg'});
  }
  await p.click('#conditions-close');
  await p.getByRole('button',{name:'Windsock',exact:true}).waitFor();
  assert.equal(await p.locator('#me-leg').textContent(),'Preflight');
  assert.deepEqual(errors,[]);
 }else{
  await p.evaluate(()=>{
   window.samples={};
   let last=0,previous='';
   function frame(t){
    const phase=document.getElementById('me-leg')?.textContent??'reset';
    if(previous===phase&&last)(window.samples[phase]??=[]).push(t-last);
    last=t;previous=phase;requestAnimationFrame(frame);
   }
   requestAnimationFrame(frame);
  });
  const report=async landing=>{
   console.log(await p.evaluate(()=>{
    const canvas=document.querySelector('canvas[data-frame-budget]');
    const {gpuSamples,gpuMs}=JSON.parse(canvas?.dataset.frameBudget||'{}');
    return {scale:canvas?.dataset.renderScale,quality:canvas?.dataset.vergeQuality,gpuSamples,gpuMs};
   }));
   const samples=await p.evaluate(()=>window.samples);
   for(const phase of ['Runway','Final','Flare','Rollout']){
    if(phase==='Runway'&&process.argv.includes('--landing'))continue;
    if(phase==='Runway'||landing)assert.ok(samples[phase]?.length>5,phase);
   }
   for(const [phase,t] of Object.entries(samples)){
    t.sort((a,b)=>a-b);
    console.log(phase,t.length,(1000*t.length/t.reduce((a,b)=>a+b,0)).toFixed(1),'fps',t[Math.floor(t.length*.95)].toFixed(1),'ms p95');
   }
  };
  const next=p.locator('#me-next'),leg=p.locator('#me-leg');
  if(!process.argv.includes('--landing')){
   for(let i=0;i<240;i++){
    const phase=await leg.textContent();
    if(phase==='Climb')break;
    if(await next.isEnabled()&&await next.textContent()!=='Cut power & brake')await next.click({timeout:4000});
    await p.waitForTimeout(450);
   }
   console.log(await leg.textContent(),await next.textContent());await report();
   assert.equal(await leg.textContent(),'Climb');
   await p.keyboard.press('r');
   await p.getByRole('button',{name:'Switch on main bus'}).waitFor();
  }
  await p.selectOption('#landing-wind','right10');
  await p.click('#landing-start');
  await p.waitForTimeout(2200);
  await p.keyboard.press('c');
  await leg.getByText('Rollout',{exact:true}).waitFor({timeout:115000});
  await leg.getByText('Parked',{exact:true}).waitFor({timeout:105000});
  await report(true);
  const result=await p.locator('#me-result').innerText();
  console.log(result);
  assert.match(result,/kt IAS.*compression/);
  assert.doesNotMatch(result,/excursion|Ground loop/i);
  await p.screenshot({path:dir+'/parked.jpg'});
  assert.deepEqual(errors,[]);
 }
}finally{await browser.close()}
