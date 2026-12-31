import assert from 'node:assert/strict';
import test from 'node:test';
import {bjorliTrial} from '../src/rendering/babylon/bjorli10.js';
import {forestScanSource} from '../src/rendering/babylon/forest-visibility.js';

test('only requested Bjorli Me trials change the production path',()=>{
 const get=(trial,location='bjorli',aircraft='as33me')=>bjorliTrial(new URLSearchParams({location,aircraft,b10trial:trial}));
 const off={ground:false,forest:false,exterior:false};
 assert.deepEqual(get(''),off);
 assert.deepEqual(get('combined','voss'),off);
 assert.deepEqual(get('combined','bjorli','as33'),off);
 for(const k of Object.keys(off))assert.deepEqual(get(k),{...off,[k]:true});
 assert.deepEqual(get('scenery'),{ground:true,forest:true,exterior:false});
 assert.deepEqual(get('combined'),{ground:true,forest:true,exterior:true});
 assert.doesNotMatch(forestScanSource(true,false),/config\.density/);
 assert.match(forestScanSource(true,true),/config\.density/);
});
