import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceGraph,threeImporters} from '../scripts/flight-imports.mjs';

test('flight graph follows lazy modules and terminates on cycles',()=>{
 const graph=new Map([['app',['loader']],['loader',['app','three/addons/a.js']],['preview',['three']]]);
 assert.deepEqual(threeImporters(graph,'app').importers,['loader']);
 assert.deepEqual(threeImporters(graph).importers,['loader','preview']);
 assert.throws(()=>threeImporters(graph,'missing'),/Missing flight entry/);
});

test('native systems stay independent of Three and runtime Takram packages',()=>{
 const graph=sourceGraph();
 for(const [file,deps] of graph){
  for(const dependency of deps){
   assert.doesNotMatch(dependency,/^(?:@takram\/three-|postprocessing(?:$|\/))/,file);
  }
 }
 for(const file of ['src/flight/water-ballast.js','src/aircraft/wing-flex.js',
  'src/rendering/babylon/me-rigid.js','src/aircraft/native-aircraft.js','src/atmosphere/solar-direction.js',
  'src/flight/instruments/cockpit-picking.js','src/flight/towline.js',
  'src/aircraft/discus/native-companion.js','src/scenery/water/water-spray-material.js']){
  assert.deepEqual(threeImporters(graph,file).importers,[],file);
 }
 const game=threeImporters(graph,'src/app/game.js');
 assert.deepEqual(game.importers,[]);
 assert.deepEqual(threeImporters(graph).importers,[]);
});
