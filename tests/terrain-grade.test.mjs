import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('terrain procedural detail fades below pixel resolution and preserves shadow colour',()=>{
 const source=readFileSync(new URL('../src/app/game.js',import.meta.url),'utf8');
 assert.match(source,/dFdx\(vTerrainWorldPosition\)/);
 assert.match(source,/fineNoise\*=groundFineFilter/);
 const detail=readFileSync(new URL('../src/scenery/terrain/terrain-surface-detail.js',import.meta.url),'utf8');
 assert.match(detail,/coverMask\*coverFade\*coverFilter/);
 assert.match(source,/gl_FragColor.rgb\*=terrainContrast/);
 assert.doesNotMatch(source,/gl_FragColor.rgb-vec3\(\.18\)/);
});
test('both terrain haze ramps follow effective fog density rather than fixed distances',()=>{
 const source=readFileSync(new URL('../src/app/game.js',import.meta.url),'utf8');
 assert.match(source,/terrainHazeDistance=vFogDepth\*max\(fogDensity,0\.0\)\*\(35000\.0\/1\.4\)/);
 assert.match(source,/smoothstep\(3200\.0,32000\.0,terrainHazeDistance\)/);
 assert.match(source,/\(terrainHazeDistance-4200\.0\)\/22000\.0/);
 assert.match(source,/environment.setVisibility\(rainVisibility\(/);
 assert.doesNotMatch(source,/smoothstep\(3200\.0,32000\.0,vFogDepth\)/);
 // At the same 15 km ridge, increasing visibility must reduce both ramps.
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 const haze=km=>{const d=15000*(1.4/(km*1000))*(35000/1.4);return [smooth((d-3200)/28800),Math.max(0,Math.min(1,(d-4200)/22000))];};
 for(const i of [0,1]){assert.ok(haze(35)[i]>haze(95)[i]);assert.ok(haze(95)[i]>haze(150)[i]);}
});
