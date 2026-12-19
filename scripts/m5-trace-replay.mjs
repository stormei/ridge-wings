// Replay completed terrain rings at the exact admission boundary used by
// morphTerrain.prepare. No rendering or network delays. Microtasks settle before real timers fire.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const cwd=fileURLToPath(new URL('../',import.meta.url));
export async function archivedBudget(rev){
 const js=execFileSync('git',['show',rev+':src/rendering/babylon/flight-frame-budget.js'],{cwd});
 const module=await import('data:text/javascript;base64,'+js.toString('base64'));
 return module.createFlightFrameBudget;
}

export async function replay(createFlightFrameBudget,frames){
 let time=0,id=0;
 const budget=createFlightFrameBudget({dataset:{}},{page:new EventTarget(),now:()=>time});
 const grants=[],loads=[],distant=[],waiting=new Set();
 try{
  for(let frame=0;frame<frames.length+4;frame++){
   const {cpuMs,arrivals}=frames[frame]??{cpuMs:8,arrivals:[]};
   assert.ok(Number.isFinite(cpuMs)&&cpuMs>=0);
   for(const {zoom,force=false} of arrivals){
    assert.ok(Number.isInteger(zoom)&&typeof force==='boolean');
    const job={id:id++,zoom,force,arrival:frame};
    const delay=budget.terrain(zoom,force);
    if(delay){
     assert.ok(!force&&zoom<16,'urgent terrain was delayed');
     waiting.add(job);
     delay.then(()=>{waiting.delete(job);grants.push({...job,frame:loads.length});});
    }else grants.push({...job,frame});
   }
   budget.begin();
   time+=cpuMs;
   budget.finish();
   loads.push(budget.renderedUploads);
   distant.push(0);
   // finish() releases jobs for the following submission. Drain their
   // microtasks before admitting that frame's new completions.
   await Promise.resolve();
  }
  assert.equal(waiting.size,0,'queue did not drain');
  assert.equal(grants.length,id);
  assert.equal(new Set(grants.map(g=>g.id)).size,id);
  const counts=loads.map(()=>0);
  let maxWait=0,totalWait=0,lastDistant=-1;
  for(const {id:jobId,frame,arrival,zoom,force} of grants){
   assert.ok(frame<loads.length&&frame>=arrival&&frame-arrival<=3);
   counts[frame]++;
   if(zoom<16&&!force){
    assert.ok(jobId>lastDistant,'distant FIFO reordered');
    lastDistant=jobId;
    distant[frame]++;
   }
   maxWait=Math.max(maxWait,frame-arrival);
   totalWait+=frame-arrival;
  }
  assert.deepEqual(counts,loads);
  const metrics={
   frames:frames.length,arrivals:id,deferred:budget.stats.deferredTerrain,
   maxWait,totalWait,peak:loads.reduce((a,b)=>Math.max(a,b)),peakDistant:distant.reduce((a,b)=>Math.max(a,b)),
   stacked:loads.filter(n=>n>1).length,stackedDistant:distant.filter(n=>n>1).length,
   extra:loads.reduce((sum,n)=>sum+Math.max(0,n-1),0),
   orderHash:createHash('sha256').update(JSON.stringify(grants)).digest('hex')
  };
  return {metrics,grants,loads};
 }finally{budget.dispose();}
}
