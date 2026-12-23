// Production flight with a virtual Xbox pad. Verifies browser commands only.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';

const server=await preview({build:{outDir:process.env.FLIGHTLINE_BUILD_DIR||'dist'},preview:{host:'127.0.0.1',port:4196}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({baseURL:server.resolvedUrls.local[0],viewport:{width:1200,height:800}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  const pad=window.pad={id:'Xbox Wireless Controller',index:1,mapping:'standard',connected:true,
   buttons:Array.from({length:17},()=>({value:0,pressed:false})),axes:[0,0,0,0]};
  const pulses=window.pulses=[];
  pad.vibrationActuator={effects:['dual-rumble','trigger-rumble'],
   async playEffect(type,params){pulses.push({type,...params});return 'complete';},
   async reset(){pulses.push({type:'reset'});return 'complete';}
  };
  Object.defineProperty(navigator,'getGamepads',{value:()=>[null,pad,window.secondPad]});
 });
 await page.goto('/?setup=1&section=controls');
 const open=id=>page.locator('[data-open="'+id+'"]').click();
 const back=()=>page.locator('.control-back').click();
 const feedback=page.locator('[data-open="feedback"]');
 const buttonList=page.locator('[data-open="buttons"]');
 const binding=label=>page.getByRole('button',{name:'Assign '+label,exact:true});
 const press=(index,value)=>page.evaluate(([i,v])=>{
  window.pad.buttons[i]={value:v,pressed:!!v};
 },[index,value]);
 const settings=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('flightline-input-v1')));
 await buttonList.waitFor();
 await page.evaluate(()=>{window.secondPad={...window.pad,id:'USB joystick',index:2,vibrationActuator:null};});
 const device=page.locator('#input-device');
 await device.selectOption('USB joystick');
 assert.equal(await feedback.count(),0);
 assert.ok(await buttonList.isVisible());
 await device.selectOption('Xbox Wireless Controller');
 await feedback.waitFor();
 await page.evaluate(()=>delete window.secondPad);
 await device.locator('option[value="USB joystick"]').waitFor({state:'detached'});
 assert.equal(await page.locator('#input-rumble,.control-binding,#input-deadzone').count(),0);
 await open('feedback');
 const slider=page.locator('#input-rumble');
 const test=page.getByRole('button',{name:'Test vibration'});
 await slider.waitFor();
 assert.equal(await slider.inputValue(),'60');
 const enabled=page.getByRole('checkbox',{name:'Enable vibration'});
 if(process.env.FLIGHTLINE_SMOKE_DIR)await page.screenshot({path:process.env.FLIGHTLINE_SMOKE_DIR+'/feedback.png'});
 await enabled.uncheck();
 assert.ok(await test.isDisabled()&&await slider.isDisabled());
 assert.equal((await settings()).rumbleEnabled['Xbox Wireless Controller'],false);
 await back();await open('feedback');
 assert.ok(!await enabled.isChecked());
 await enabled.check();
 assert.equal(await slider.inputValue(),'60');
 await slider.press('Home');
 assert.ok(await test.isDisabled());
 await slider.press('End');
 await slider.press('ArrowLeft');
 await test.click();
 assert.deepEqual(await page.evaluate(()=>window.pulses),[
  {type:'trigger-rumble',duration:350,startDelay:0,strongMagnitude:.95,weakMagnitude:.76,leftTrigger:.475,rightTrigger:.475}
 ]);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('flightline-input-v1')));
 assert.equal(saved.rumble['Xbox Wireless Controller'],.95);
 assert.deepEqual(saved.profiles,{});
 await back();
 await page.locator('#input-mode').selectOption('keyboard');
 assert.equal(await feedback.count(),0);
 assert.equal(await buttonList.count(),0);
 await open('keyboard');
 await page.keyboard.press('Escape');
 await page.locator('#input-mode').selectOption('auto');
 await open('feedback');
 assert.equal(await slider.inputValue(),'95');
 await page.evaluate(()=>{window.pad.vibrationActuator.effects=[];});
 await buttonList.waitFor();
 assert.equal(await feedback.count(),0);
 assert.equal(await test.count(),0);
 await page.evaluate(()=>{window.pad.vibrationActuator.effects=['dual-rumble'];});
 await open('feedback');
 assert.equal(await page.getByRole('button',{name:'Test triggers'}).count(),0);
 assert.equal(await slider.inputValue(),'95');
 await test.click();
 assert.equal(await page.evaluate(()=>window.pulses.at(-1).type),'dual-rumble');
 await back();
 await open('buttons');
 const trim=binding('Reset pitch trim');
 await trim.click();
 await page.getByRole('button',{name:'Cancel Reset pitch trim'}).click();
 assert.equal(await trim.innerText(),'Assign button');
 await trim.click();
 await page.keyboard.press('Escape');
 assert.equal(await trim.getAttribute('aria-pressed'),'false');
 await trim.click();
 await press(2,1);
 await page.waitForFunction(()=>document.querySelector('.control-message').textContent.includes('assigned'));
 await press(2,0);
 assert.equal(await trim.innerText(),'X');
 const profile=(await settings()).profiles['Xbox Wireless Controller'];
 assert.equal(profile.buttons.assistant,-1);
 assert.equal(profile.buttons.trimReset,2);
 await page.getByRole('button',{name:'Clear Reset pitch trim'}).click();
 assert.equal(await trim.innerText(),'Assign button');
 await back();
 await open('axes');
 await page.locator('#input-axis-rudder').selectOption('1');
 await page.getByRole('checkbox',{name:'Reverse Rudder'}).check();
 await page.locator('#input-deadzone').press('ArrowRight');
 await page.evaluate(()=>{window.pad.axes[1]=.8;});
 await page.waitForFunction(()=>document.querySelector('meter[aria-label="Rudder input"]').value<0);
 await back();
 await open('buttons');
 await trim.click();
 await page.evaluate(()=>{window.pad.connected=false;});
 await page.locator('#input-mode').waitFor();
 assert.equal(await feedback.count(),0);
 assert.equal(await buttonList.count(),0);
 await page.evaluate(()=>{window.pad.connected=true;});
 await open('axes');
 assert.equal(await page.locator('#input-axis-rudder').inputValue(),'1');
 assert.equal(await page.locator('#input-deadzone').inputValue(),'9');
 console.log('Input selection, assignment, calibration, disconnect and capability checks passed.');
 await page.goto('/?location=bjorli&aircraft=as33me&atmosphere=cinematic',{waitUntil:'domcontentloaded'});
 await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:150000});
 assert.equal(await page.evaluate(()=>window.pulses.length),0);
 await page.locator('#start-free').click();
 await page.waitForFunction(()=>document.querySelector('#game').dataset.as33Me);
 await page.keyboard.press('c');
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).station==='cockpit');
 assert.ok(await page.evaluate(()=>window.pulses.every(p=>p.duration!==350)));
 await page.evaluate(()=>{window.pulses.length=0;window.pad.axes[2]=0;window.pad.buttons[7].value=1;});
 await page.waitForFunction(()=>window.pulses.filter(p=>p.rightTrigger>.07).length>=3);
 const active=await page.evaluate(()=>window.pulses);
 assert.ok(active.every(p=>p.type==='reset'||p.type==='trigger-rumble'&&p.duration===135&&p.rightTrigger<=.95&&p.weakMagnitude<=.95&&p.strongMagnitude<=.95));
 await page.keyboard.press('p');
 await page.waitForFunction(()=>window.pulses.at(-1)?.type==='reset');
 const paused=await page.evaluate(()=>window.pulses.length);
 await page.evaluate(()=>new Promise(resolve=>{
  let count=0;
  function frame(){if(++count<12)requestAnimationFrame(frame);else resolve();}
  requestAnimationFrame(frame);
 }));
 assert.equal(await page.evaluate(()=>window.pulses.length),paused);
 await page.locator('#sim-tab-controller').click();
 assert.ok(await page.locator('#lift-flow-key').isHidden());
 await open('buttons');
 await trim.click();
 await press(9,1);
 await page.waitForFunction(()=>document.querySelector('.control-message')?.textContent.includes('assigned'));
 await press(9,0);
 assert.ok(await page.locator('#weather-close').isVisible());
 assert.equal(await trim.innerText(),'Menu');
 await back();
 await open('feedback');
 await page.getByRole('button',{name:'Test triggers'}).click();
 assert.deepEqual(await page.evaluate(()=>window.pulses.at(-1)),{
  type:'trigger-rumble',duration:350,startDelay:0,strongMagnitude:0,weakMagnitude:0,leftTrigger:.95,rightTrigger:.95
 });
 await page.getByRole('button',{name:'Test vibration'}).click();
 assert.equal(await page.evaluate(()=>window.pulses.at(-1).strongMagnitude),.95);
 await page.locator('#weather-close').click();
 await page.waitForFunction(count=>window.pulses.length>count&&window.pulses.at(-1).duration===135,paused);
 const setStrength=value=>page.evaluate(strength=>{
  const key='flightline-input-v1',config=JSON.parse(localStorage.getItem(key));
  config.rumble[window.pad.id]=strength;
  localStorage.setItem(key,JSON.stringify(config));
  window.dispatchEvent(new Event('flightline-input-changed'));
 },value);
 await setStrength(0);
 await page.waitForFunction(()=>window.pulses.at(-1)?.type==='reset');
 await setStrength(.25);
 await page.waitForFunction(()=>window.pulses.at(-1)?.type==='trigger-rumble');
 const pulse=await page.evaluate(()=>window.pulses.at(-1));
 assert.ok(pulse.strongMagnitude<=.25&&pulse.weakMagnitude<=.25&&pulse.rightTrigger<=.25);
 await page.evaluate(()=>{window.pad.connected=false;});
 await page.waitForFunction(()=>window.pulses.at(-1)?.type==='reset');
 assert.deepEqual(errors,[]);
 console.log('AS 33 Me Cinematic flight, silent startup, trigger, pause, in-flight tests, resume and disconnect passed.');
}finally{
 await browser?.close();
 await server.close();
}
