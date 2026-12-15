import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('water responds to wind and retains opaque mapped shore geometry',()=>{
 const s=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.match(s,/uWaterWind.value.set\(Math.sin\(toward\),-Math.cos\(toward\)\)/);
 assert.match(s,/uWaterWindStrength.value=THREE.MathUtils.smoothstep\(knots,0,25\)/);
 assert.match(s,/longest=1024/);assert.match(s,/waterMaterial.transparent=false/);
 assert.match(s,/float bankBlend=/);
});
