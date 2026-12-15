import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addShowcaseCloudCorridor} from '../src/showcase/showcase-cloud-corridor.js';
test('corridor patches the installed Takram density and is disabled by default',()=>{
 const source=readFileSync(new URL('../node_modules/@takram/three-clouds/build/shared.js',import.meta.url),'utf8');
 const result=addShowcaseCloudCorridor(source);
 assert.ok(result.includes('if(showcaseCorridor.z>0.)'));
 assert.ok(result.includes('position.xz-showcaseCorridor.xy'));
 assert.ok(result.includes('smoothstep(.72,1.55,edge)'));
 assert.throws(()=>addShowcaseCloudCorridor('changed shader'));
});
