// Compare the eight accepted reports from each build, excluding pilot runs.
// Keep the bracket controls separate from diagnostics and from one another.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import plan from '../benchmarks/m74.json' with {type:'json'};

const modes=['pace','gpu','cpu','memory','timer','pace','queue','cockpit'];
function load(path){
 const flights=JSON.parse(readFileSync(path,'utf8'));
 assert.deepEqual(flights.map(f=>f.mode),modes,'Expected the M74 sequence');
 const [first,gpu,cpu,memory,timer,repeat,queue,cockpit]=flights;
 return {first,gpu,cpu,memory,timer,repeat,queue,cockpit};
}
const args=process.argv.slice(2);
const comparison=args[0]?.startsWith('--')?args.shift():null;
const sequence=['M73','M75','M76','M77','M78','M79','M80','M81','M82','M83','M84','M85'];
const end=comparison?sequence.indexOf(comparison.slice(2).toUpperCase()):sequence.length-1;
assert.ok(!comparison||end>=3,'Use --m77, --m78, --m79, --m80, --m81, --m82, --m83, --m84 or --m85');
const builds=args.map(load);
const labels=sequence.slice(comparison&&end>=sequence.indexOf('M82')?sequence.indexOf('M81'):comparison?2:0,end+1);
assert.ok(builds.length>=2&&builds.length<=labels.length&&(!comparison||builds.length===labels.length),'Pass M73 onward, --m77 to --m81 for M76 onward, or --m82 to --m85 for M81 onward');
const num=x=>Number.isFinite(x)?x.toFixed(2):'—';
const pair=measure=>builds.map(measure).join(' → ');
function table(headers,rows){
 console.log('| '+headers.join(' | ')+' |');
 console.log('| --- |'+' ---: |'.repeat(headers.length-1));
 for(const row of rows)console.log('| '+row.join(' | ')+' |');
 console.log();
}
const phases=plan.phases;
console.log(labels.slice(0,builds.length).join(' → ')+'. Each plain flight is shown separately.\n');
table(['Phase','First FPS','Repeat FPS','First p95 ms','Repeat p95 ms','Gaps >50 ms, both runs'],phases.map(k=>[k,
 ...['fps','p95'].flatMap(field=>['first','repeat'].map(run=>pair(f=>num(f[run][k][field])))),
 pair(f=>f.first[k].long+f.repeat[k].long)]));
table(['Phase','CPU ms','Render ms','Draws','Writes','KiB','Mirror passes/s¹'],phases.map(k=>[k,
 pair(f=>num(f.cpu[k].cpu)),pair(f=>num(f.cpu[k].render)),pair(f=>Math.round(f.cpu[k].draws)),
 pair(f=>Math.round(f.memory[k].uploads.writesPerFrame)),pair(f=>Math.round(f.memory[k].uploads.KiBPerFrame)),
 pair(f=>num(f.memory[k].mirrorPasses*f.memory[k].fps/f.memory[k].uploads.frames))]));
console.log('¹ Approximation from mean phase FPS and mirror count between polls.\n');
table(['Phase','Landscape ms','Mirror ms','Graphics median ms','Graphics p95 ms','Over 16.67 ms / samples'],phases.map(k=>[k,
 ...['Me landscape and clouds','ENLB lake reflection'].map(name=>pair(f=>num(f.gpu[k].targets[name]?.lastRollingMedian))),
 pair(f=>num(f.queue[k].queue.median)),pair(f=>num(f.queue[k].queue.p95)),
 pair(f=>f.queue[k].queue.overBudget+'/'+f.queue[k].queue.n)]));
table(['Memory in MiB','Preflight after GC','Peak','Parked after GC'],
 ['heap','backing','workerHeap','rendererRSS','gpuRSS'].map(k=>[k,...['readyGC','peak','postGC'].map(field=>pair(f=>num(f.memory.memory[k][field])))]));
if(comparison&&end>=sequence.indexOf('M79')){
 table(['Phase','Cockpit FPS','Cockpit p95 ms','Transform ms','Object sync ms','Scene render ms'],phases.map(k=>[k,
  pair(f=>num(f.cockpit[k].fps)),pair(f=>num(f.cockpit[k].p95)),
  ...['transforms','syncObjects','sceneRender'].map(stage=>pair(f=>num(f.cpu[k].stages[stage])))]));
}
