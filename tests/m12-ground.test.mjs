import test from 'node:test';
import assert from 'node:assert/strict';
import {groundWGSL,groundMaps,scenery12} from '../src/rendering/babylon/bjorli-ground.js';
import {fieldDetail,wallDetail,bogDetail} from '../src/rendering/babylon/bjorli-ground-detail.js';

test('M12 Bjorli material switches retain the M11 and M10 reference variants',async()=>{
 assert.equal(scenery12,true);
 const previous=globalThis.location;
 try{
  for(const search of ['?scenery12=0','?terrainRealism=0']){
   globalThis.location={search};
   const variant=await import('../src/rendering/babylon/bjorli-ground.js'+search);
   assert.equal(variant.scenery12,false);
   assert.deepEqual(variant.groundMaps,groundMaps);
   assert.equal(variant.groundWGSL.includes('let rockProfile='),search==='?scenery12=0');
   for(const block of [fieldDetail,wallDetail,bogDetail]){
    assert.equal(variant.groundWGSL.includes(block),false);
    assert.ok(groundWGSL.includes(block));
   }
  }
 }finally{
  if(previous===undefined)delete globalThis.location;
  else globalThis.location=previous;
 }
});

test('scanned ground cover fades by slope, footprint and distance with explicit gradient filtering',()=>{
 assert.ok(groundWGSL.indexOf('naturalSurface=allow*(1.-verge)')<groundWGSL.indexOf(fieldDetail));
 assert.match(fieldDetail,/naturalSurface\*uniforms.runwaySize.w\*uniforms.forestSun.w/);
 assert.match(fieldDetail,/smoothstep\(420\.,1320\.,dist\)/);
 assert.match(fieldDetail,/smoothstep\(\.68,3\.5,footprint\)/);
 assert.match(fieldDetail,/mossBasis\*medium,mossBasis\*mx,mossBasis\*my/);
 assert.match(fieldDetail,/uv\*\.67,dx\*\.67,dy\*\.67/);
 assert.doesNotMatch(fieldDetail,/textureSample\(|dpdx|dpdy/);
});

test('bog and mineral corrections use existing masks before lighting',()=>{
 assert.match(bogDetail,/bog=marsh\*smoothstep\(425\.,458\.,-localStrip.y\)/);
 assert.match(bogDetail,/max\(peat-surfaceAlbedo,vec3f\(0\.\)\)/);
 assert.match(wallDetail,/rockFill=rockyArea\*.*shadowRecovery/);
 assert.ok(groundWGSL.indexOf('let shadowRecovery=')<groundWGSL.indexOf(wallDetail));
 assert.doesNotMatch(wallDetail+bogDetail,/normalW=|finalColor|discard|textureSample/);
});
