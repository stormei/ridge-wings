import test from 'node:test';
import assert from 'node:assert/strict';
import {approachTiles,runwayAxis,createApproachImagery} from '../src/scenery/bjorli/bjorli-approach-imagery.js';

test('corridor covers both thresholds and extended approaches in airfield metres',()=>{
 const tiles=approachTiles();
 assert.ok(tiles.length<240);
 for(const along of [-1000,-425,0,425,1000])for(const across of [-180,0,180]){
  const x=along*runwayAxis.x-across*runwayAxis.y,z=along*runwayAxis.y+across*runwayAxis.x;
  assert.ok(tiles.some(t=>x>=t.left&&x<=t.left+t.dx&&z>=t.top&&z<=t.top+t.dz));
 }
 for(const along of [-850,850]){
  const jobs=approachTiles(along*runwayAxis.x,along*runwayAxis.y);
  assert.ok(jobs[0].distance<55);
  assert.ok(jobs.every((t,i)=>i===0||t.distance>=jobs[i-1].distance));
 }
});

test('missing photo tiles leave the base visible and successful downloads release their bitmaps',async t=>{
 const drawn=[],urls=[];
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({setTransform(){},drawImage(tile){drawn.push(tile);}})})};
 t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
 const renderer={capabilities:{maxTextureSize:4096,getMaxAnisotropy:()=>8}};
 const signal=new AbortController();
 let closed=0;
 const patch=createApproachImagery(renderer,async url=>{
  urls.push(url);
  if(urls.length%2===0)throw new Error('missing');
  return {close(){closed++;}};
 },signal.signal);
 await patch.load(0,0);
 assert.equal(patch.ready.value,1);
 assert.equal(patch.map.value.image.width,4096);
 assert.equal(patch.map.value.image.height,768);
 assert.equal(urls.length,approachTiles().length);
 assert.equal(closed,drawn.length);
 assert.equal(drawn.length,Math.ceil(urls.length/2));
 await patch.load(0,0);
 assert.equal(urls.length,approachTiles().length);
 patch.dispose();assert.equal(patch.map.value,null);
});
