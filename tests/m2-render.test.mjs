import test from 'node:test';
import assert from 'node:assert/strict';
import {createTerrainAtlas} from '../src/rendering/babylon/terrain-atlas.js';
import {groundWGSL} from '../src/rendering/babylon/bjorli-ground.js';

function scenario(){
 const dataset={},gpu={usage:3,format:'rgba8unorm'},internal={_hardwareTexture:{underlyingResource:gpu}};
 let destroyed=0;
 const device={
  createTexture:({format})=>({format,destroy(){destroyed++;}}),
  createCommandEncoder:()=>({copyTextureToTexture(){},finish(){}}),
  queue:{submit(){},copyExternalImageToTexture(){}}
 };
 const engine={_device:device,getRenderingCanvas:()=>({dataset}),generateMipmaps(){},
  updateDynamicTexture(t,image){t._dynamicTextureSource=image;}};
 const atlas=createTerrainAtlas(engine,true);
 const entry=()=>({texture:{getInternalTexture:()=>internal}});
 const source=x=>({image:{width:1024,height:1024},version:x+1,userData:{terrainAtlas:{x,y:0,fade:.035}}});
 return {entry,source,atlas,device,engine,stats:()=>JSON.parse(dataset.terrainAtlas),destroyed:()=>destroyed};
}

test('permanent atlas fallback releases the shared staging allocation before teardown',()=>{
 const {entry,source,atlas,device,stats,destroyed}=scenario(),tile=entry();
 atlas.record(tile,source(0));
 atlas.update(tile,source(1));
 assert.equal(stats().stagingBytes,6*1024**2);
 device.queue.copyExternalImageToTexture=()=>{throw new Error('No crop support');};
 atlas.update(tile,source(2));
 assert.equal(stats().fallbacks,1);
 assert.equal(stats().stagingBytes,0);
 assert.equal(destroyed(),1);
 atlas.update(tile,source(3));
 assert.equal(stats().full,3);
 atlas.dispose();
 assert.equal(destroyed(),1);
});

test('terrain atlas residency excludes retained shifts and tracks each released focus texture once',()=>{
 const {entry,source,atlas,engine,device,stats,destroyed}=scenario(),resident=entry();
 atlas.record(resident,source(0));
 for(let i=1;i<=100;i++){
  const patch=entry();
  atlas.record(patch,source(i));
  atlas.update(resident,source(i));
  atlas.release(patch);
  atlas.release(patch);
 }
 assert.equal(stats().liveAtlases,1);
 assert.equal(stats().atlasBytes,4*1024**2);
 assert.equal(stats().peakAtlasBytes,8*1024**2);
 assert.equal(stats().created,101);
 assert.equal(stats().released,100);
 engine._device={...device};
 atlas.update(resident,source(101));
 assert.equal(destroyed(),1);
 atlas.release(resident);
 atlas.dispose();
 assert.equal(destroyed(),2);
 assert.equal(stats().atlasBytes,0);
 assert.equal(stats().stagingBytes,0);
});

test('standard ground texture selection is continuous around the former 0.1 material switch',()=>{
 assert.doesNotMatch(groundWGSL,/if\(verge>\.1\)/);
 assert.match(groundWGSL,/smoothstep\(\.06,\.14,verge\)/);
 assert.match(groundWGSL,/smoothstep\(\.06,\.14,max\(max\(land.r,land.g\),max\(grass,verge\)\)\)/);
});
