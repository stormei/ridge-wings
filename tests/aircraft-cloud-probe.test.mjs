import test from 'node:test';
import assert from 'node:assert/strict';
import {captureSequence,cubeStorageDirection,cubeHistoryFragment} from '../src/aircraft/aircraft-cloud-probe.js';

function setup(size=128,cloudSize=size){
 const samples=[],views=Array.from({length:6},(_,i)=>({face:i})),state={shadows:true,target:null};
 const passes={output:{name:'cube'},previous:{name:'history'},samples,views,state,
  begin(){const saved={...state};state.shadows=false;return saved;},
  world(view){state.target=view;samples.push(['world',view.face]);return {width:size,height:size};},
  copy(i){samples.push(['copy',i]);},
  composite(i,clouds,weight){samples.push(['compose',i,weight,clouds]);},
  end(saved){Object.assign(state,saved);}
 };
 passes.render=captureSequence(passes,cloudSize);
 return passes;
}
test('six independent cloud views write the existing cube and restore renderer',()=>{
 const p=setup();let count=0;
 assert.equal(p.render(p.views,(view,size,depth)=>{
  assert.equal(view,p.views[count++]);assert.equal(size,128);assert.equal(depth.width,128);return null;
 }),p.output);
 assert.equal(count,6);assert.deepEqual(p.state,{shadows:true,target:null});
});
test('capture failure restores state and rejects partial history',()=>{
 const p=setup();
 p.render(p.views,()=>null);
 assert.throws(()=>p.render(p.views,()=>{throw Error('capture failed');}));
 assert.deepEqual(p.state,{shadows:true,target:null});
 assert.equal(p.render(p.views,()=>null),p.output);
});
test('optional reflection accumulation starts after a complete capture',()=>{
 const p=setup();
 for(let i=0;i<2;i++)p.render(p.views,view=>view.face,{historyWeight:.55});
 const samples=p.samples.filter(([kind])=>kind==='compose');
 assert.deepEqual(samples,Array.from({length:12},(_,i)=>['compose',i%6,i<6?0:.55,i%6]));
});
test('sharper terrain reflections retain the existing cloud ray-march resolution',()=>{
 const p=setup(256,128);
 p.render(p.views,(_,size,depth)=>{assert.equal(size,128);assert.deepEqual(depth,{width:256,height:256});});
});
test('canopy history adds only six tiny copies, never additional cloud renders',()=>{
 const p=setup();let count=0;
 const cloud=()=>{count++;return null;};
 assert.equal(p.render(p.views,cloud),p.output);assert.equal(p.samples.length,12);
 assert.equal(p.render(p.views,cloud),p.previous);assert.equal(p.samples.length,30);
 assert.deepEqual(p.samples.slice(12,18),p.views.map(v=>['copy',v.face]));assert.equal(count,12);
 assert.equal(p.render(p.views,cloud,{resetHistory:true}),p.output);
});
test('history copy preserves off-centre cubemap texel coordinates on all six faces',()=>{
 // Inverse of native cube sampling face/UV selection. Off-centre samples
 // catch the mirrored history that caused each timed blend to pulse.
 for(let face=0;face<6;face++)for(const [u,v] of [[.13,.24],[.72,.81],[.5,.5]]){
  const [x,y,z]=cubeStorageDirection(face,u,v);
  const [s,t,m]=[[ -z,-y,x ],[ z,-y,-x ],[ x,z,y ],[ x,-z,-y ],[ x,-y,z ],[ -x,-y,-z ]][face];
  assert.ok(Math.abs((s/m+1)/2-u)<1e-12);assert.ok(Math.abs((t/m+1)/2-v)<1e-12);
 }
 assert.ok(cubeHistoryFragment.includes('textureSampleLevel(source,sourceSampler,d,0.)'));
 assert.ok(!cubeHistoryFragment.includes('basis'));
});
