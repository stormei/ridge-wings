import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {clamp} from '../src/scenery/terrain/terrain-math.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {reflectedCurrentWGSL,currentWGSL,riverSurface} from '../src/rendering/babylon/bjorli-river.js';

test('M16 reflection and extended fade apply only to the selected local current',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const [current,reflected] of [[true,true],[true,false],[false,false]]){
  const pass=riverSurface(scene,{current,reflected,eye:new Vector3(),time:1,sunDirection:new Vector3(0,1,0)});
  const {fragmentSource:code}=pass.material.shaderPath;
  assert.equal(code.includes(reflectedCurrentWGSL),reflected);
  assert.equal(code.includes(currentWGSL),current&&!reflected);
  assert.equal((code.match(/fn riverReflection\(/g)??[]).length,Number(reflected));
  assert.equal((code.match(/fn channelWater\(/g)??[]).length,Number(current));
  assert.equal(code.includes('smoothstep(1470.,1590.'),!reflected);
  assert.equal(code.includes('smoothstep(3200.,5500.'),reflected);
  assert.equal(code.includes('waterClearance'),false);
  assert.equal(pass.material.options.attributes.includes('flowDirection'),current);
  pass.material.dispose();
 }
});

test('moving foam traces have continuous positions and velocities at both phase resets',()=>{
 const rates=[.29,.83];
 for(const rate of rates){
  assert(reflectedCurrentWGSL.includes('seconds*'+String(rate).slice(1)));
  const fract=x=>x-Math.floor(x);
  const noise=x=>Math.sin(x*.83)+Math.cos(x*.32);
  const tracer=(x,t,v)=>{
   const phase=fract(t*rate+.13);
   const f=p=>noise(x-v*(p-.5)/rate);
   const w=.5+.5*Math.cos(phase*2*Math.PI);
   return f(phase)*(1-w)+f(fract(phase+.5))*w;
  };
  for(const v of [-5.4,0,5.4])for(const reset of [.5,1,1.5,2]){
   const time=(reset-.13)/rate,step=.00001;
   const a=tracer(2,time-step,v),b=tracer(2,time,v),c=tracer(2,time+step,v);
   assert(Math.abs((a+c-2*b)/step)<.001);
   if(v===0)assert(Math.abs(a-c)<1e-12);
  }
 }
});

test('standing crests feed three declining downstream foam lobes',()=>{
 const positions=[...reflectedCurrentWGSL.matchAll(/riverBar\(bedPoint-axis\*([.\d]+),lateral\)/g)].map(m=>+m[1]);
 assert.deepEqual(positions,[.72,2.15,4.35]);
 assert.match(reflectedCurrentWGSL,/\.77\*lip\+\.55\*fall\+\.29\*wake/);
 assert.match(reflectedCurrentWGSL,/let froth=medium\*clamp/);
 assert.match(reflectedCurrentWGSL,/riverReflection\(p,ray,tilt,rough,fallback\)/);
});

test('both rapids variants retain the wetness terminator after empty statements are removed',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>{scene.dispose();engine.dispose();});
 for(const regional of [false,true]){
  const {material}=riverSurface(scene,{current:true},true,true,regional);
  const source=material.shaderPath.vertexSource.replace(/^\s*;\s*$/gm,'');
  assert.match(source,/let wet=[^;]+;\s*let race=wet/);
  assert.equal(source.includes('vertexInputs.waterClearance'),regional);
  material.dispose();
 }
});
