// Render the actual Web Audio graph without playback or a physical sound card.
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const source=readFileSync(new URL('../src/audio/airflow-audio.js',import.meta.url),'base64');
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 const levels=await page.evaluate(async code=>{
  const {createAirflowAudio}=await import('data:text/javascript;base64,'+code);
  const results={};
  for(const [name,change] of Object.entries({
   still:{airspeedKts:0},outside:{cockpit:false},mute:{volume:0},steady:{},
   gust:{airBump:.3},brakes:{airbrake:.65},fast:{airspeedKts:90}
  })){
   const ctx=new OfflineAudioContext(1,48000*3,48000);
   const audio=createAirflowAudio(ctx);
   audio.update({airspeedKts:58,dynamicBrakes:true,...change});
   const buffer=await ctx.startRendering(),samples=buffer.getChannelData(0).subarray(48000);
   const rms=Math.sqrt(samples.reduce((s,v)=>s+v*v,0)/samples.length);
   const peak=samples.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
   results[name]={rms,peak};
   audio.dispose();
  }
  return results;
 },source);
 console.table(levels);
 for(const k of ['still','outside','mute'])assert.equal(levels[k].peak,0);
 assert(levels.steady.rms>0);
 for(const k of ['gust','brakes','fast'])assert(levels[k].rms>levels.steady.rms&&levels[k].peak<1);
}finally{await browser.close();}
