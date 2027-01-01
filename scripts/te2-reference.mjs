// Compare complete ENLB evidence sets. Timing, fixed poses and recordings
// come from separate Chrome sessions. This tool never drives a running game.
import {readFileSync,statSync,copyFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {assessReplay} from './lowpass-pacing.mjs';
import {compareLowPass} from './lowpass-comparison.mjs';
import {evaluateFlight} from './bjorli10-pacing.mjs';
import {surveyDigest} from '../src/scenery/bjorli/te2-field.js';
import {geometryDigest,geometrySegments} from '../src/scenery/bjorli/te2-geometry.js';
import {fieldCells,displacementAt} from '../src/scenery/bjorli/te2-displacement.js';
import {inflateSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';

const hash=data=>createHash('sha256').update(data).digest('hex');
const json=file=>JSON.parse(readFileSync(file));
const suite=json('docs/engineering/visual-scenarios.json');
const resolution='1280x800 / 1280x800';

export function checkScenario(r,candidate,geometry=false,materials=false,atlas=false){
 assert.deepEqual(r.errors,[]);
 const q=new URLSearchParams(r.query??new URL(r.url).search);
 assert.equal(q.get('aircraft'),'as33me');
 assert.equal(q.get('location'),'bjorli');
 for(const flag of ['terrainFlow','terrainDetail','gpuFlow','exteriorQueue','probeBands'])
  assert.deepEqual(q.getAll(flag),['1'],flag);
 assert.deepEqual(q.getAll('terrainV2'),candidate?['1']:[]);
 assert.equal(r.flight.terrainV2,candidate?'bound':undefined);
 assert.deepEqual(q.getAll('terrainM2'),geometry?['1']:[]);
 assert.deepEqual(q.getAll('terrainM3'),materials?['1']:[]);
 assert.equal(r.flight.terrainM3,materials?'bound':undefined);
 if(materials)assert.ok(candidate&&geometry);
 if(atlas){
  assert.ok(materials);
  assert.equal(r.flight.terrainAtlasSize,'4096x2048','ENLB atlas missing or fallback');
 }
 if(geometry){
  const m=r.flight.terrainM2;
  assert.equal(m.state,'ready');
  assert.equal(m.last.segments,geometrySegments);
  assert.equal(m.workerBytes,2*fieldCells);
  assert.ok(m.last.count>0&&m.last.maxCm>0);
 }else assert.equal(r.flight.terrainM2,undefined);
 assert.equal(r.flight.trees,'instanced-forest');
 q.delete('terrainV2');
 q.delete('terrainM2');
 q.delete('terrainM3');
 q.sort();
 return q.toString();
}

// A downloaded field alone cannot establish which index stream reached
// the camera. The live route can leave the square before its final sample.
export function checkTopology(r,adaptive,live=false){
 const surface=r.flight.terrainM2.last;
 const stats=surface.adaptive;
 if(!adaptive){
  assert.equal(stats,undefined);
  return;
 }
 const dense=2*surface.segments**2;
 assert.ok(stats.triangles>0&&stats.triangles<dense);
 assert.ok(stats.maxError>=0&&stats.maxError<=.06);
 assert.equal(stats.full+stats.merged2+4*stats.merged4,surface.segments**2/4);
 if(!live)assert.ok(stats.mainFrames>0&&stats.mainTriangles>0&&stats.mainTriangles<=stats.triangles);
 return {...stats,dense};
}

export function reference(prefix,candidate,geometry=false,runLabel=prefix+'run',detail=false,adaptive=false,materials=false,atlas=false){
 assert.match(prefix,/^[\w-]+$/);
 assert.match(runLabel,/^[\w-]+$/);
 const base='tmp/bjorli10/'+prefix;
 const run=json('tmp/bjorli10/'+runLabel+'/lowpass.json'),live=json('tmp/m140/'+prefix+'live/report.json');
 const build=run.outDir;
 const conditions={},artifacts={},meshes={};
 function record(key,r){
  assert.equal(r.outDir,build);
  conditions[key]=checkScenario(r,candidate,geometry,materials,atlas);
  if(geometry)meshes[key]=checkTopology(r,adaptive,key==='flight');
 }
 record('replay',run);
 record('flight',live);
 assert.equal(live.chrome,run.browser);
 assert.equal(live.cpu,run.host.cpu);
 assert.deepEqual(live.viewport,{width:1280,height:800});
 assert.equal(live.dpr,1);
 assert.ok(run.timingOnly&&!run.diagnostic&&!run.adapter.isFallbackAdapter&&run.legs===4&&run.route==='runway');
 assert.ok(!live.hidden&&!live.diagnostic&&live.distance>2000&&live.cycles===1);
 assert.ok(live.samples.every(v=>v.renderer==='webgpu'));
 assert.deepEqual([...new Set(live.samples.map(v=>v.station))],['exterior','cockpit']);
 const replay=assessReplay(run);
 // Reconstruct every native resolution from the recorded change points.
 let current;
 const changes=new Map(live.resizes);
 const sizes=live.gaps.map((_,i)=>current=changes.get(i)??current);
 const flight=evaluateFlight(live.gaps,sizes,'native');
 assert.deepEqual(flight,live.quality);
 assert.deepEqual(replay,run.quality);
 const {at,thermal,...power}=run.host.power;
 for(const sample of [run.powerEnd,live.power,live.powerEnd]){
  assert.equal(sample.source,power.source);
  assert.equal(sample.lid,power.lid);
 }
 conditions.host={...run.host,power};
 conditions.adapter=run.adapter;
 conditions.browser=run.browser;
 conditions.textures=run.format;
 conditions.quality=[...new Set(run.frames.map(f=>[f.clouds,f.march,f.mirror,f.trees,f.shadows].join('/')))].sort();
 conditions.flightQuality=[...new Set(live.samples.map(f=>[f.cloudResolution,f.march,f.mirror].join('/')))].sort();
 for(const [name,route] of [['film','runway'],['river','river']]){
  const dir=base+name;
  const movie=json(dir+'/lowpass.json');
  record(name,movie);
  assert.equal(movie.browser,run.browser);
  assert.equal(movie.route,route);
  assert.ok(!movie.timingOnly&&movie.seconds===20&&movie.renderer==='webgpu');
  assert.ok(movie.frames.length>=20&&movie.frames.every(([,x,,z,s])=>Math.max(Math.abs(x),Math.abs(z))<500&&s===resolution));
  assert.equal(statSync(dir+'/pass.webm').size,movie.bytes);
  artifacts[route]=hash(readFileSync(dir+'/pass.webm'));
 }
 for(const id of ['bjorli-airfield','bjorli-rauma',...(detail?['bjorli-bank']:[])]){
  const dir='tmp/visual/'+prefix+'/'+id;
  const view=json(dir+'/capture.json');
  record(id,view);
  assert.equal(view.browser,run.browser);
  assert.equal(view.version,suite.version);
  const manifest=id==='bjorli-bank'?suite.geometryDetail:suite;
  if(manifest!==suite)assert.equal(view.detailVersion,manifest.version);
  assert.deepEqual(view.s.camera,manifest.scenarios.find(s=>s.id===id).camera);
  assert.equal(view.effective.renderer,'webgpu');
  assert.equal(view.effective.scale,resolution);
  assert.ok(view.effective.fov.endsWith('/69.0h'));
  conditions[id+'Settings']=view.effective;
  artifacts[id]=hash(readFileSync(dir+'/frame.png'));
 }
 if(candidate){
  const data=inflateSync(readFileSync(build+'/terrain/te2/enlb-v1.bin'),{maxOutputLength:4000000});
  assert.equal(hash(data),surveyDigest);
  artifacts.survey=surveyDigest;
 }
 if(geometry){
  const bytes=inflateSync(readFileSync(build+'/terrain/te2/enlb-geometry-v1.bin'),{maxOutputLength:fieldCells*2});
  assert.equal(hash(bytes),geometryDigest);
  artifacts.geometry=geometryDigest;
 }
 if(atlas)artifacts.atlas=hash(readFileSync(build+'/textures/terrain/enlb-detail.ktx2'));
 artifacts.entry=hash(readFileSync(build+'/index.html'));
 artifacts.dtm1=hash(readFileSync(build+'/terrain/bjorli-dtm1.png'));
 return {build,runLabel,conditions,materials,artifacts,meshes,replay,flight,thermal:[thermal,run.powerEnd.thermal,live.power.thermal,live.powerEnd.thermal]};
}

// Keep screenshots and all survey derivatives under ignored storage. The
// original MediaRecorder files stay untouched beside the local review.
function review(pair,pack,label,seekable){
 assert.match(pack,/^[\w-]+$/);
 assert.match(label,/^[\w-]+$/);
 const dir='tmp/bjorli10/'+label,source='tmp/te2/'+pack;
 const manifest=json(source+'/manifest.json');
 assert.equal(manifest.files['survey.rgba'].sha256,surveyDigest);
 mkdirSync(dir);
 for(const name of ['height.u16le','relief.rgba','masks.rgba','survey.rgba']){
  const bytes=readFileSync(source+'/'+name);
  assert.equal(hash(bytes),manifest.files[name].sha256);
  writeFileSync(dir+'/'+name,bytes);
 }
 for(const [side,prefix] of Object.entries(pair.prefixes)){
  // MediaRecorder can omit WebM duration and cue points. Index copies
  // without transcoding so switching builds preserves the route time.
  if(seekable)for(const route of ['river','film']){
   execFileSync('ffmpeg',['-v','error','-n','-i','tmp/bjorli10/'+prefix+route+'/pass.webm',
    '-c','copy',dir+'/'+side+'-'+route+'.webm']);
  }
  for(const view of ['rauma','airfield',...(pair.candidate.artifacts.geometry?['bank']:[])])
   copyFileSync('tmp/visual/'+prefix+'/bjorli-'+view+'/frame.png',dir+'/'+side+'-'+view+'.png');
  for(const frame of pair.candidate.materials?[0,195,300,450,585]:[0,300,585])
   copyFileSync('tmp/bjorli10/'+prefix+'film/'+frame+'.png',dir+'/'+side+'-'+frame+'.png');
 }
 copyFileSync(source+'/manifest.json',dir+'/manifest.json');
 writeFileSync(dir+'/pair.json',JSON.stringify({...pair,seekable},null,2));
 if(pair.candidate.artifacts.geometry){
  const packed=readFileSync(pair.candidate.build+'/terrain/te2/enlb-geometry-v1.bin');
  const page=inflateSync(packed,{maxOutputLength:fieldCells*2});
  const field=new Int16Array(page.buffer,page.byteOffset,fieldCells);
  const raster=Buffer.alloc(2000000);
  for(let j=0;j<1000;j++)for(let i=0;i<1000;i++)
   raster.writeInt16LE(Math.round(100*displacementAt(field,i-499.5,j-499.5)),2*(j*1000+i));
  writeFileSync(dir+'/offset.i16le',raster);
 }
 copyFileSync(new URL('./te2-review.html',import.meta.url),dir+'/index.html');
}

if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)){
 // M2 compares against the archived M1 captures and live flight, with
 // a new interleaved runway control supplied after --m2.
 const [, ,a,b,pack,label,second,returnControl,mode,first]=process.argv;
 const atlas=mode==='--atlas';
 const materials=atlas||mode==='--materials';
 const adaptive=materials||mode==='--adaptive';
 const m2=adaptive||mode==='--m2';
 if(mode)assert.ok(m2&&first,'Expected --m2, --adaptive, --materials or --atlas and a fresh control label');
 const control=reference(a,m2,adaptive,first,m2,materials,atlas);
 const candidate=reference(b,true,m2,undefined,m2,adaptive,materials,atlas);
 assert.notEqual(control.build,candidate.build);
 assert.deepEqual(candidate.conditions,control.conditions,'Unmatched ENLB profiles');
 assert.equal(candidate.artifacts.dtm1,control.artifacts.dtm1);
 const passed=candidate.flight.passed&&candidate.replay.passed;
 const pair={version:suite.version,prefixes:{a:process.argv[2],b:process.argv[3]},control,candidate,passed};
 if(second){
  const order=[control.runLabel,candidate.runLabel,second,returnControl];
  pair.returns=compareLowPass(order.map((label,i)=>{
   assert.match(label,/^[\w-]+$/);
   const run=json('tmp/bjorli10/'+label+'/lowpass.json');
   const trial=i===1||i===2;
   if(m2)assert.equal(checkScenario(run,true,adaptive||trial,atlas||materials&&trial,atlas&&trial),control.conditions.replay);
   if(adaptive)checkTopology(run,materials||trial);
   return run;
  }));
  pair.passed=passed&&pair.returns.bothCandidateRunsPassed;
 }
 if(pack)review(pair,pack,label,process.argv.includes('--seekable'));
 console.log(JSON.stringify(pair,null,2));
 if(!pair.passed)process.exitCode=1;
}
