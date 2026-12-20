import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('aircraft menu contains only the AS 33 Es and Me',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert.deepEqual([...html.matchAll(/data-aircraft="([^"]+)"/g)].map(m=>m[1]).sort(),['as33','as33me']);
 assert.doesNotMatch(fs.readFileSync('src/app/game.js','utf8'),/ffgl\s*:/i);
});
for(const id of ['ffgl','pa18','arcus','discus2b','discus2c','eurofox2k'])test(`old ${id} links return to selection without loading the game`,async()=>{
 const classes=[],launch={},loaded=[];
 const menu={classList:{remove(){}},remove(){throw new Error('Should retain menu');}};
 const document={body:{classList:{add:c=>classes.push(c)}},querySelector:s=>s==='#location-menu'?menu:launch,querySelectorAll:()=>[]};
 launch.addEventListener=()=>{};
 // Exercise routing without starting the real editor/network dependencies.
 const source=fs.readFileSync('src/app/bootstrap.js','utf8').replace(/^import .*;\n/gm,'').replaceAll('import(','mockImport(');
 await vm.runInNewContext(`(async()=>{${source}\n})()`,{document,URLSearchParams,requestAnimationFrame:()=>0,location:{search:'?location=bjorli&aircraft='+id},syncSharedWaterPresets:async()=>{},addFlightlineEmblem(){},mockImport:async path=>{loaded.push(path);return {createFlightPlanner(){}};}});
 assert.ok(classes.includes('location-menu-active'));
 assert.deepEqual(loaded,['../ui/planner/flight-planner.js']);
});
