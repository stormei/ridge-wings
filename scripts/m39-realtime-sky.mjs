// Untimed visual follow-up for bjorli-molde-realtime.mjs --evening.
// Read back the sky only in this separate inspection browser. The two
// strips avoid the yaw string and cockpit instruments at the flight FOV.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {bandMetrics} from './m39-edge-metrics.mjs';

// Exclude the inspection toolbar at the upper left and the yaw string.
const strips=[[204,672,16,268],[768,1236,16,268]];

async function transition({index,from,to,boundary,clocks,strips}){
 const c=document.querySelector('#game'),{rows,sky}=window.route;
 const frame=()=>new Promise(requestAnimationFrame);
 const buffer=document.createElement('canvas');
 buffer.width=312;buffer.height=84;
 const ctx=buffer.getContext('2d',{willReadFrequently:true});
 const deltas=[];
 let previous,previous2;
 for(let i=from;i<=to;i++){
  // The clock gap leading up to this window belongs to the old wind.
  const weather=i===from?sky[index-1].weather:i===boundary?sky[index].weather:null;
  c.m36Step(clocks[i-from],weather);
  c.flightViewTrack.load([rows[i]]);
  await frame();
  if(i<boundary-10)continue;
  strips.forEach(([x,end,y,bottom],k)=>ctx.drawImage(c,x,y,end-x,bottom-y,156*k,0,156,84));
  const pixels=ctx.getImageData(0,0,buffer.width,buffer.height).data;
  const values=new Float32Array(pixels.length/4);
  let energy=0,sum=0,change=0,transient=0;
  for(let j=0;j<values.length;j++){
   const k=4*j;
   const luma=values[j]=.2126*pixels[k]+.7152*pixels[k+1]+.0722*pixels[k+2];
   sum+=luma;
   if(previous){
    const d=luma-previous[j];
    energy+=d*d;change+=d;
    if(previous2)transient+=(previous[j]-(previous2[j]+luma)*.5)**2;
   }
  }
  const n=values.length;
  if(sum/n<5)throw Error('Empty sky sample');
  if(previous)deltas.push({offset:i-boundary,history:c.dataset.cloudHistory,mean:change/n,
   rms:Math.sqrt(energy/n),priorResidual:previous2?Math.sqrt(transient/n):null});
  previous2=previous;previous=values;
 }
 return {index,time:sky[index].time,deltas};
}

export async function inspectFlightSky(page,dir,poses,sky){
 const transitions=[],views=[];
 const stops=new Set([1,...[.2,.4,.6,.8,1].map(f=>Math.floor((sky.length-1)*f))]);
 for(let index=1;index<sky.length;index++){
  const boundary=poses.findIndex(row=>row[2]===index);
  assert.ok(boundary>0&&poses[boundary-1][2]===index-1);
  const from=Math.max(0,boundary-32),to=Math.min(boundary+10,poses.length-1);
  const clocks=poses.slice(from,to+1).map(row=>row[1]);
  const result=await page.evaluate(transition,{index,from,to,boundary,clocks,strips});
  const update=result.deltas.find(d=>d.offset===0);
  assert.ok(update);
  transitions.push(result);
  if(index%10===0||stops.has(index)){
   console.log('Weather',index,'at',result.time,'s',update.history,update.rms);
   writeFileSync(dir+'transitions.json',JSON.stringify(transitions));
  }
  if(!stops.has(index))continue;
  // Hold the recorded view and cloud clock. Give scenery time to settle.
  await page.waitForTimeout(4000);
  const path=dir+index;
  await page.screenshot({path:path+'.png'});
  for(let i=0;i<8;i++){
   await page.evaluate(()=>new Promise(requestAnimationFrame));
   await page.screenshot({path:path+'-rim-'+i+'.png',clip:{x:0,y:0,width:1440,height:304}});
  }
  views.push({index,time:poses[to][0],...bandMetrics(path,strips)});
  writeFileSync(dir+'bands.json',JSON.stringify(views,null,2));
 }
 assert.equal(transitions.length,sky.length-1);
 console.log('Settled sky',views);
}
