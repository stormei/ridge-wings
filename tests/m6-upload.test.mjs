import assert from 'node:assert/strict';
import test from 'node:test';
import {createTerrainAtlas} from '../src/rendering/babylon/terrain-atlas.js';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';

function fixture(enabled=true) {
  const dataset={}, calls=[];
  const device={
    createTexture({size,format}) { calls.push(['allocate',size]);return {format,destroy(){}}; },
    createCommandEncoder() {
      return {copyTextureToTexture(src,dst,size){calls.push(['shift',size]);},finish(){}};
    },
    queue:{submit(){calls.push(['submit']);},copyExternalImageToTexture(){calls.push(['strip']);}}
  };
  const engine={_device:device,getRenderingCanvas:()=>({dataset}),
    generateMipmaps(){calls.push(['mips']);},updateDynamicTexture(){calls.push(['full']);}};
  const atlas=createTerrainAtlas(engine,enabled);
  function ring() {
    const width=3072,height=3072,source={image:{width,height},flipY:true,version:1,
      userData:{terrainAtlas:{x:0,y:0,fade:.035}}};
    const gpu={format:'rgba8unorm',usage:3};
    const internal={_hardwareTexture:{underlyingResource:gpu},generateMipMaps:true};
    const entry={width,height,texture:{getInternalTexture:()=>internal}};
    atlas.record(entry,source);
    function move(){
      source.version++;
      source.image={width,height};
      source.userData.terrainAtlas.x++;
    }
    return {move,source,entry};
  }
  return {calls,atlas,ring,stats:()=>JSON.parse(dataset.terrainAtlas)};
}

test('one reserved slot prepares one dirty resident and coalesces contiguous atlas rows',()=>{
  const {calls,atlas,ring,stats}=fixture();
  const a=ring(),b=ring();
  a.move();b.move();
  const before=atlas.revision;
  assert.equal(atlas.prepareHidden(before),true);
  assert.equal(atlas.prepareHidden(before),false);
  assert.equal(a.entry.image,a.source.image);
  assert.notEqual(b.entry.image,b.source.image);
  assert.deepEqual(calls[0],['allocate',[3072,512,1]]);
  assert.equal(calls.filter(([op])=>op==='shift').length,12);
  assert.deepEqual(calls.slice(13),[['submit'],['strip'],['strip'],['mips']]);
  assert.equal(stats().shiftCopies,12);
  assert.equal(stats().hidden,1);
  assert.equal(stats().stagingBytes,6*1024**2);
  atlas.release(b.entry);
  assert.equal(atlas.prepareHidden(atlas.revision),false);
  atlas.dispose();
});

test('visible sync wins, resized atlases wait and missed versions use the current full image',()=>{
  const {atlas,ring,stats}=fixture();
  const a=ring(),b=ring();
  a.move();b.move();
  const before=atlas.revision;
  atlas.update(b.entry,b.source);
  assert.equal(atlas.prepareHidden(before),false);
  a.source.image.width=2048;
  assert.equal(atlas.prepareHidden(atlas.revision),false);
  a.move();
  assert.equal(atlas.prepareHidden(atlas.revision),true);
  assert.equal(a.entry.image,a.source.image);
  assert.equal(stats().full,3);
  assert.equal(stats().partial,1);
  assert.equal(stats().hidden,1);
  atlas.dispose();
  a.move();
  assert.equal(atlas.prepareHidden(atlas.revision),false);
});

test('disabled atlas and budget do not prepare hidden transfers',()=>{
  const {atlas,ring,calls}=fixture(false);
  ring().move();
  assert.equal(atlas.prepareHidden(atlas.revision),false);
  assert.deepEqual(calls,[]);
  const budget=createFlightFrameBudget({dataset:{}},{enabled:false});
  budget.terrain(17);
  assert.equal(budget.unusedTerrainSlot,false);
  budget.dispose();
  atlas.dispose();
});

test('preserve immediate close grants and protect busy frames and mandatory probes',()=>{
  const budget=createFlightFrameBudget({dataset:{}},{page:new EventTarget(),now:()=>0});
  for(let i=0;i<20;i++){
    assert.equal(budget.terrain(17),null);
    budget.begin();
    budget.shadows(i===1);
    const capture=budget.captures(true,true,false,i===0,i===0,i===2);
    assert.equal(budget.unusedTerrainSlot,i>2&&!capture.cabin&&!capture.outdoor);
    budget.finish();
  }
  assert.ok(budget.stats.maxProbeWait<=6);
  assert.ok(budget.stats.cabin>1&&budget.stats.outdoor>1);
  assert.equal(budget.stats.deferredTerrain,0);
  budget.dispose();
});
