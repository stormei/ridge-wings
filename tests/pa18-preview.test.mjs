import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('public/models/pa18/pa18-preview-manifest.json',root)));
test('PA-18 static variant includes bush wheels and analog cockpit, not J3 alternatives',()=>{
 const names=new Set(manifest.meshes.map(m=>m.name));
 for(const name of ['tyre_l_bush','tyre_r_bush','tail_wheel_bush','wing_l_p18','wing_r_p18','panel_p18','screen','seat_front'])assert(names.has(name),name);
 for(const name of ['wing_l','wing_r','panel_amp_p18','panel_p18_fg1000','tyre_l','tyre_r','propeller_fast_p18','wing_l_interior'])assert(!names.has(name),name);
 assert.equal(manifest.missing.length,0);
 assert(manifest.meshes.find(m=>m.name==='screen').glass);
});
test('PA-18 preview uses shared glider glass and Babylon inspection lighting',()=>{
 const source=readFileSync(new URL('src/aircraft/powered/pa18-preview.js',root),'utf8');
 for(const text of ['createExteriorCanopyMaterial(', 'await createInspectionRenderer(', 'await loadBabylonSky(renderer.scene)', 'setInspectionLight(renderer,', 'o.castShadow=true;o.receiveShadow=true'])assert(source.includes(text),text);
 assert.doesNotMatch(source,/WebGLRenderer|bakeCockpitCube/);
});
test('Cub is available in aircraft selection',()=>{
 const html=readFileSync(new URL('index.html',root),'utf8');
 assert(html.includes('data-aircraft="pa18"'),'Cub is available in aircraft selection');
});
