// CPU diagnostic only. Long submission intervals can include browser waits.
// An event preceding a stall is a lead to investigate, not attribution.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {trace,quality,gaps,start:stamp}=JSON.parse(await readFile(process.argv[2],'utf8'));
assert.ok(trace?.length>=gaps.length&&trace.length<16000&&quality);
const q=(xs,p)=>xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]?.toFixed(2);
// Use the final timed RAF interval pattern for alignment. Playwright may
// sample additional renders between the final RAF callback and trace read.
let offset=0,best=Infinity;
for(let k=Math.max(1,trace.length-gaps.length-24);k<=trace.length-gaps.length;k++){
 let error=0;
 for(let i=0;i<gaps.length;i++){
  error+=Math.abs(trace[i+k][1]-trace[i+k-1][1]-gaps[i]);
 }
 if(error<best){best=error;offset=k;}
}
if(stamp!=null)offset=trace.findIndex(row=>row[1]>stamp);
assert.ok(offset>0&&offset+gaps.length<=trace.length);
let end=offset;
console.table(quality.legs.map((leg,i)=>{
 const start=end;
 end+=leg.count;
 const rows=trace.slice(start,end);
 const work=rows.map(r=>r[2]+r[3]+r[4]);
 const changes=col=>rows.at(-1)[col]-trace[start-1][col];
 const events=rows.map((r,j)=>{
  const prev=trace[start+j-1];
  return r[5]||[6,7,8,9,12].some(c=>r[c]!==prev[c]);
 });
 let slowAfter=0,after=0;
 for(let j=2;j<rows.length;j++){
  if(events[j-2]||events[j-1]){
   after++;
   if(gaps[start+j-offset]>25)slowAfter++;
  }
 }
 return {leg:i+1,fps:leg.fps.toFixed(2),slow:leg.over25,p95:q(work,.95),p99:q(work,.99),
  prepare:q(rows.map(r=>r[2]),.95),sync:q(rows.map(r=>r[3]),.95),submit:q(rows.map(r=>r[4]),.95),
  water:changes(9),outdoor:changes(7),cabin:changes(8),shadows:changes(12),
  afterEvent:after,slowAfter,triangles:q(rows.map(r=>r[11]/1e6),.5)};
}));
