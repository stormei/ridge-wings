// Independent exhaustive scheduling checks. Use a separate Node process,
// since the simulated wall clock temporarily replaces the host watchdog.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';

const cwd=fileURLToPath(new URL('../',import.meta.url));
const path='src/rendering/babylon/flight-frame-budget.js';
const historical=['6643ec5','ff52a29','dbe41e0','0cf061e','2dca4e0'];
const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
const objects=historical.map(rev=>git('rev-parse',rev+':'+path));
assert.equal(new Set(objects).size,1);
const source=git('show',historical[0]+':'+path);
const archived=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

const timers=new Map();
let time=0,id=0;
async function advance(t){
 assert(t>=time);
 for(const [n,job] of timers){
  if(job.at>t)continue;
  time=job.at;
  timers.delete(n);
  job.fire();
  await Promise.resolve();
 }
 time=t;
}

// Every arrival is a distinct completed image. Only releases are measured.
// There is no assumption about driver costs or renderer FPS.
async function windowRun(create,arrivals,pressure,close,period=1000/60){
 time=0;
 let frame=0,requested=0,completed=0,last=-1,maxWait=0,maxMs=0;
 const budget=create({dataset:{}},{page:null,now:()=>time});
 const counts=[];
 while(frame<arrivals.length+5){
  const start=frame*period;
  await advance(start);
  if(frame<arrivals.length&&close)assert.equal(budget.terrain(16,false),null);
  for(let i=0;i<(arrivals[frame]??0);i++){
   const uid=requested++,at=frame;
   const pending=budget.terrain(12+i,false);
   const released=()=>{
    assert.equal(uid,last+1,'FIFO violation');
    last=uid;
    completed++;
    maxWait=Math.max(maxWait,frame-at);
    maxMs=Math.max(maxMs,time-start);
   };
   if(pending)pending.then(released);else released();
  }
  budget.begin();
  await advance(start+((pressure>>frame)&1?16:4));
  budget.finish();
  counts.push(budget.renderedUploads);
  frame++;
  await Promise.resolve();
 }
 assert.equal(timers.size,0);
 assert.equal(completed,requested);
 assert.equal(counts.reduce((n,x)=>n+x,0),requested+(close?arrivals.length:0));
 assert.ok(maxWait<=3&&maxMs<=75.0001);
 budget.dispose();
 return {peak:Math.max(...counts),peakFar:Math.max(...counts.map((n,i)=>n-(close&&i<arrivals.length?1:0))),
  simultaneous:counts.reduce((sum,n)=>sum+n*(n-1)/2,0),maxWait,maxMs,counts};
}
async function run(){
 // The windows must run serially since they share the simulated clock.
 const paired=async(...args)=>[await windowRun(archived.createFlightFrameBudget,...args),await windowRun(createFlightFrameBudget,...args)];
 const totals={improved:0,same:0,worse:0,pairs:[0,0],maxWait:[0,0]};
 for(const close of [false,true])for(let pressure=0;pressure<32;pressure++)for(let code=0;code<243;code++){
  const arrivals=Array.from({length:5},(_,f)=>Math.floor(code/3**f)%3);
  const rows=await paired(arrivals,pressure,close);
  totals[rows[1].peak<rows[0].peak?'improved':rows[1].peak===rows[0].peak?'same':'worse']++;
  rows.forEach((r,i)=>{
   totals.pairs[i]+=r.simultaneous;
   totals.maxWait[i]=Math.max(totals.maxWait[i],r.maxWait);
  });
 }
 const stress={};
 for(const hz of [60,30,10]){
  const rows=await paired([3,0,0,0],15,true,1000/hz);
  stress[hz]=rows;
 }
 console.log(JSON.stringify({historical,object:objects[0],totals,stress},null,2));
 assert.equal(totals.worse,0);
 assert.ok(totals.pairs[1]<totals.pairs[0]);
 assert.equal(stress[60][1].peakFar,1);
}
const {setTimeout,clearTimeout}=globalThis;
try{
 globalThis.setTimeout=(fire,ms)=>{timers.set(++id,{fire,at:time+ms});return id;};
 globalThis.clearTimeout=n=>timers.delete(n);
 await run();
}finally{Object.assign(globalThis,{setTimeout,clearTimeout});}
