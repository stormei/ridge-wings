import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePasses,createFlightRenderGraph} from '../src/rendering/babylon/flight-render-graph.js';

test('cloud atlas resolves before colour, reflection and cockpit composition',()=>{
 const roles=['composite','landscape','eyeDepth','aircraft','water','cloudResolve','cloud','cloudShadowResolve','cloudShadow','shadow'];
 const {order}=compilePasses(roles);
 const passes=order.map(i=>roles[i]);
 for(const [producer,reader] of [['cloudShadow','cloudShadowResolve'],['cloudShadowResolve','cloud'],
  ['cloud','cloudResolve'],['cloudResolve','water'],['shadow','aircraft'],['aircraft','eyeDepth'],
  ['eyeDepth','composite'],['water','landscape'],['landscape','composite']]){
  assert.ok(passes.indexOf(producer)<passes.indexOf(reader));
 }
 assert.throws(()=>compilePasses(['a','b'],{a:['b'],b:['a']}),/cycle/);
});
test('transient passes release on failure and history switches without retaining the old output',()=>{
 const a={},b={},scene={customRenderTargets:[a,b]},graph=createFlightRenderGraph(scene,{dataset:{}});
 const source=scene.customRenderTargets;
 graph.register(a,'cloud');graph.register(b,'cloudResolve');
 for(const history of [{},{}]){
  graph.enqueue(a,'cloud');
  graph.enqueue(history,'resolve');
  try{graph.bind();assert.deepEqual(scene.customRenderTargets,[a,b,history]);assert.equal(scene.customRenderTargets[2],history);}
  finally{graph.release();}
  assert.equal(scene.customRenderTargets,source);
 }
 assert.equal(graph.stats.reused,1);
 assert.equal(graph.stats.duplicates,2);
 graph.bind();assert.equal(scene.customRenderTargets.length,2);graph.release();
});
test('preserve the order of independent passes, mip slices and history then upscale',()=>{
 const roles=['shadow','external','cloudShadow','cloudShadowResolve','cloud','cloudResolve','reflection','filter','filter',
  'cabin','water','aircraft','eyeDepth','landscape','resolve','resolve','composite'];
 assert.deepEqual(compilePasses(roles).order,roles.map((_,i)=>i));
});
