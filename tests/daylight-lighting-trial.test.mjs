import test from 'node:test';
import assert from 'node:assert/strict';
import {skyPalette} from '../src/rendering/clouds/sky-colour.js';
import {daylightLightingTrial} from '../src/rendering/daylight-lighting-trial.js';

test('disabled trial exactly preserves the palette and lighting',()=>{
 const palette=skyPalette(.6),before=skyPalette(.6);
 const result=daylightLightingTrial(palette,false);
 for(const key of ['zenith','upper','horizon'])assert.ok(palette[key].equals(before[key]));
 assert.deepEqual(result,{sun:1,sky:1,environment:1,exposure:1,neutralFill:0});
});
test('daylight trial is bounded and does not change sun/time factors',()=>{
 const palette=skyPalette(.6),original=skyPalette(.6);
 const result=daylightLightingTrial(palette,true);
 assert.equal(result.sun,1.12);assert.equal(result.sky,.9);assert.equal(result.exposure,1.045);
 assert.equal(palette.highSun,original.highSun);assert.equal(palette.golden,original.golden);
 assert.ok(palette.upper.r>original.upper.r);
});
test('night and very low sun retain the baseline, and repeated fresh applications do not accumulate',()=>{
 for(const height of [-.3,0])assert.equal(daylightLightingTrial(skyPalette(height),true).exposure,1);
 const a=skyPalette(.4),b=skyPalette(.4);
 assert.deepEqual(daylightLightingTrial(a,true),daylightLightingTrial(b,true));
 assert.ok(a.upper.equals(b.upper));
});
