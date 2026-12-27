import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {replay} from '../scripts/m66-baseline.mjs';

test('M66 air, transported moisture and Takram weather match the frozen route samples',()=>{
 const {air}=JSON.parse(readFileSync(new URL('../benchmarks/m66.json',import.meta.url)));
 const actual=replay();
 for(const site of Object.values(actual))assert.ok(site.wet>0&&site.feeding>0);
 assert.deepEqual(actual,air);
});
