import test from 'node:test';
import assert from 'node:assert/strict';
import {scannedPavement,pavingRow} from '../src/scenery/bjorli/m83-pavement.js';

test('ENLB pavement can be isolated without enabling the field79 forest trial',()=>{
 assert.equal(scannedPavement('?terrainM4=1'),true);
 assert.equal(scannedPavement('?terrainM4=1&terrainM83=0'),false);
 assert.equal(scannedPavement('?terrainM4=0'),false);
});

test('seal and wheel tracks occupy the wear alpha without overwriting aggregate and dust',()=>{
 function sample(station){
  const data=new Uint8ClampedArray(256*4).fill(128);
  pavingRow(data,256,0,station,0,0);
  for(let i=0;i<256;i++){
   assert.equal(data[i*4+1],128);
   assert.equal(data[i*4+2],128);
   // Wheel tracks are symmetric here. Paver joints wander laterally by station.
   if(i>=96&&i<160)assert.equal(data[i*4+3],data[(255-i)*4+3]);
  }
  return x=>data[4*Math.floor((6+x)*256/12)+3];
 }
 const end=sample(48),middle=sample(425);
 assert.ok(end(.98)<middle(.98));
 assert.ok(end(2.04)<150);
 assert.equal(end(0),255);
 assert.equal(end(4.5),255);
});

test('M8 pavement uses the matching 2K aggregate and normal map at equal physical scale',async()=>{
 // Use a fresh process so the per-flight module variant is selected at import.
 const {execFileSync}=await import('node:child_process');
 const result=execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:'?location=bjorli&terrainM4=1'};
  const {createBjorliRunwayMaterial}=await import('./src/scenery/runway-surface.js');
  const {SceneryMap}=await import('./src/rendering/babylon/scenery-textures.js');
  const paths=[];
  const m=createBjorliRunwayMaterial(12,850,8,{load(path){paths.push(path);return new SceneryMap();}});
  console.log(JSON.stringify([paths,m.map.repeat.x,m.normalMap.repeat.x,m.map.repeat.y===m.normalMap.repeat.y]));
  m.dispose();`],{encoding:'utf8'});
 assert.deepEqual(JSON.parse(result),[['/textures/m79/asphalt.jpg','/textures/m79/asphalt-normal.jpg'],4,4,true]);
});
