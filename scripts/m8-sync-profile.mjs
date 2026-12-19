// Summarize thresholded CPU observations from diagnostic runs only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const dirs=process.argv.slice(2);
assert.ok(dirs.length,'Supply --sync-profile capture directories');
const reports=dirs.map(dir=>{
 const {sample:s,errors}=JSON.parse(readFileSync(join(dir,'cross-country.json')));
 assert.deepEqual(errors,[]);
 assert.ok(s.last-s.first>=30000&&s.syncProfile&&s.timeline.length<8192);
 const {rows,discarded}=s.syncProfile;
 assert.ok(!discarded||rows[0].at<s.first,'Profile truncated during motion');
 const during=r=>r.at>=s.first&&r.at<s.last;
 const calls=rows.filter(during),events=s.timeline.filter(during);
 const summary=list=>({count:list.length,ms:+list.reduce((n,r)=>n+r.ms,0).toFixed(2),
  max:list.length?Math.max(...list.map(r=>r.ms)):null});
 const stage={};
 for(const key of new Set(calls.map(r=>r.stage)))stage[key]=summary(calls.filter(r=>r.stage===key));
 const probes=calls.filter(r=>r.stage==='probe'&&r.terrain);
 const late=r=>r.at-s.first>=18000&&r.at-s.first<23000;
 return {dir,warm:s.warm,stage,probes:summary(probes),lateProbes:summary(probes.filter(late)),
  terrainWarm:s.end.pipelinesTerrainWarm,failed:s.end.pipelinesTerrainFailed,
  syncPipeline:events.filter(r=>r.name==='createRenderPipeline').map(r=>({offset:Math.round(r.at-s.first),ms:r.ms})),
  longFrames:summary(events.filter(r=>r.name==='longAnimationFrame'))};
});
console.log(JSON.stringify(reports,null,2));
