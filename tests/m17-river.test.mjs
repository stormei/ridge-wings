import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {riverPanel} from '../src/scenery/bjorli/m16-surface.js';
import {channelAt,carveRiver} from '../src/scenery/bjorli/m16-channel.js';
import {riverSurface,integratedCurrentWGSL} from '../src/rendering/babylon/bjorli-river.js';
import {bankFragment,cobblesWGSL} from '../src/rendering/babylon/rauma-banks.js';

test('only M17 Rauma shares refracted cobbles, damp mineral tint and bank wake inputs',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const integrated of [false,true]){
  const terrain=bankFragment(integrated);
  assert.equal(terrain.includes(cobblesWGSL),integrated);
  assert.equal(terrain.includes('let damp='),integrated);
  for(const reflected of [false,true]){
   const {material}=riverSurface(scene,{current:true,reflected},integrated);
   const {fragmentSource:s}=material.shaderPath;
   assert.equal(s.includes(cobblesWGSL),integrated&&reflected);
   assert.equal(s.includes('bank*3.'),integrated&&reflected);
   assert.equal(s.includes('let wash='),integrated&&reflected);
   assert.equal(s.includes('let bedXZ=p.xz+path.xz*travel'),integrated&&reflected);
   assert.equal((s.match(/fn channelWater\(/g)??[]).length,1);
   material.dispose();
  }
 }
});

test('optical bank distance decodes Rauma UVs in metres and matches the nominal carved bed',()=>{
 const params=integratedCurrentWGSL.match(/bedDepth=max\(.+?,([.\d]+)\+clamp\(bankM\*([.\d]+),0\.,([.\d]+)\)/);
 const [base,gradient,cap]=params.slice(1).map(Number);
 const panel=riverPanel(-256,-512,583);
 const {position,uv}=panel.attributes;
 let shelf=0,deep=0;
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),z=position.getZ(i),p=channelAt(x,z);
  if(p.distance>60||p.bank<=0)continue;
  const metres=uv.getX(i)*3;
  assert.ok(Math.abs(metres-p.bank)<1e-5);
  const optical=base+Math.min(cap,metres*gradient);
  const actual=position.getY(i)-carveRiver(x,z,p.level-583,583);
  assert.ok(Math.abs(optical-actual)<1e-5);
  if(metres<5)shelf++;
  if(metres>10)deep++;
 }
 panel.dispose();
 assert.ok(shelf>0&&deep>0);
});
