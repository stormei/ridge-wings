import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTerrainTransitions} from '../src/scenery/terrain/terrain-transition.js';

const box=(lo,hi)=>({minX:lo,maxX:hi,minZ:lo,maxZ:hi});
const ring=(zoom,bounds)=>({zoom,bounds,fade:.05,mesh:{visible:true,material:{userData:{},map:{userData:{}}}}});
function start(...parents){
 const child=ring(18);
 const t=createTerrainTransitions(true,()=>0,400);
 t.start(child,child.mesh,box(0,100),[child,...parents],false);
 return {t,state:child.mesh.material.userData.terrainBlend};
}

test('a newly centred ring uses the finest fully covering parent',()=>{
 const mid=ring(16,box(-100,200));
 const {state}=start(ring(17,box(-50,50)),mid,ring(15,box(-300,300)));
 assert.equal(state.parent,mid);
 assert.equal(state.mix,0);
});

test('parents moving during publication preserve the clock and release when disjoint',()=>{
 const high=ring(17,box(-50,150)),mid=ring(16,box(-100,200));
 const {state,t}=start(high,mid);
 assert.equal(state.parent,high);
 high.bounds=box(-50,50);
 t.update(200);
 assert.equal(state.parent,mid);
 assert.equal(state.mix,.5);
 mid.bounds=high.bounds=box(-500,-300);
 t.update(250);
 assert.equal(state.mix,1);
 assert.equal(state.parent,null);
 assert.equal(t.stats.active,0);
});

test('choose maximum overlap when no full parent exists and reject disjoint rings',()=>{
 const mid=ring(16,box(-50,75));
 assert.equal(start(ring(17,box(-25,25)),mid).state.parent,mid);
 assert.equal(start(ring(17,box(-100,0))).state.parent,null);
});
