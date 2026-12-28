// Run explicitly with node tests/m67-audio-browser.mjs. No hardware playback.
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const source=readFileSync(new URL('../src/audio/airflow-audio.js',import.meta.url),'base64');
const drive=readFileSync(new URL('../aircraft/as33-me/sound.js',import.meta.url),'base64');
const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage();
  const levels=await page.evaluate(async ([code,drive])=>{
    const {createAirflowAudio}=await import('data:text/javascript;base64,'+code);
    const {createElectricMotorAudio}=await import('data:text/javascript;base64,'+drive);
    const results={};
    const cases={
      calm:{},slow:{airspeedKts:40},fast:{airspeedKts:95},outside:{cockpit:false},
      slip:{betaDeg:14},leftSlip:{betaDeg:-14},vent:{ventilation:1},window:{windowOpen:1,canopyOpen:.3},tow:{feedback:{tow:.8}},
      gust:{feedback:{roughAir:.4,load:.55}},buffet:{airspeedKts:40,feedback:{buffet:.8}},
      brakes:{airbrake:.8},roll:{feedback:{surface:.7,braking:.5}},
      actuator:{airspeedKts:0,mastTravel:.05},gear:{airspeedKts:0,gear:1},
      release:{airspeedKts:0,feedback:{towRelease:.8}},
      disabled:{feedback:{load:.8,impact:.9},immersion:{mechanical:0,aerodynamic:0}},
      powered:{rpm:2500,load:.85},coast:{rpm:2500,load:0},stopped:{rpm:0,airspeedKts:0},
      silenced:{rpm:3000,load:1,volume:0},
      combined:{rpm:3000,load:1,volume:1,airspeedKts:155,gear:1,betaDeg:16,mastTravel:12,ventilation:1,
        airbrake:1,feedback:{roughAir:1,load:1,buffet:1,impact:1,surface:1,braking:1,towRelease:1}}
    };
    for(const [name,change] of Object.entries(cases)){
      const ctx=new OfflineAudioContext(2,48000*2,48000);
      const audio=createAirflowAudio(ctx);
      const motor=createElectricMotorAudio(ctx);
      motor.update(change.rpm??0,change.load??0,true,change.volume??.55,true);
      const input={feedback:{},airspeedKts:58,dynamicBrakes:true,...change};
      audio.update({...input,gear:0,mastTravel:0,feedback:{...input.feedback,towRelease:0}});
      const paused=ctx.suspend(.3);
      const settled=ctx.suspend(.34);
      const rendering=ctx.startRendering();
      await paused;
      audio.update(input);
      await ctx.resume();
      await settled;
      audio.update({...input,mastTravel:name==='actuator' ? .09 : input.mastTravel,
        feedback:{...input.feedback,towRelease:0}});
      await ctx.resume();
      const rendered=await rendering;
      const a=rendered.getChannelData(0),b=rendered.getChannelData(1);
      let peak=0,mono=0,left=0,right=0;
      for(let i=0;i<a.length;i++){
        peak=Math.max(peak,Math.abs(a[i]),Math.abs(b[i]));
        if(i<48000)continue;
        mono+=((a[i]+b[i])/2)**2;
        left+=a[i]**2;
        right+=b[i]**2;
      }
      results[name]={rms:Math.sqrt(mono/48000),peak,balance:left+right?(right-left)/(left+right):0};
      audio.dispose();motor.dispose();
    }
    return results;
  },[source,drive]);
  console.table(levels);
  for(const [name,level] of Object.entries(levels))assert.ok(level.peak<1,name);
  assert.equal(levels.disabled.peak,0);
  assert.equal(levels.silenced.peak,0);
  assert.equal(levels.stopped.peak,0);
  assert.ok(levels.powered.rms>levels.coast.rms&&levels.coast.rms>levels.calm.rms);
  assert.ok(levels.buffet.rms>2*levels.slow.rms);
  assert.equal(levels.calm.balance,0);
  assert.ok(levels.leftSlip.balance<-.01&&levels.slip.balance>.01);
  assert.ok(levels.window.balance<-.01&&levels.vent.balance>.01);
  for(const key of ['slow','outside'])assert.ok(levels[key].rms>0&&levels[key].rms<levels.calm.rms,key);
  for(const key of ['fast','slip','vent','tow','gust','brakes','roll'])assert.ok(levels[key].rms>levels.calm.rms,key);
  assert.ok(levels.buffet.rms>levels.slow.rms);
  assert.ok(levels.actuator.rms>0);
  for(const key of ['gear','release'])assert.ok(levels[key].peak>.001&&levels[key].rms<.00001,key);
}finally{await browser.close()}
