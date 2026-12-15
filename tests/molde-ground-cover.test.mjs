import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addTerrainSurfaceDetail} from '../src/scenery/terrain/terrain-surface-detail.js';
import {applyCoastTerrainMask} from '../src/scenery/water/gameplay-coast-mask.js';

function shader(){return {vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>'};}
test('Molde aerial relief is optional and filtered with distance and footprint',()=>{
 const ordinary=shader(),molde=shader();
 addTerrainSurfaceDetail(ordinary);
 addTerrainSurfaceDetail(molde,{aerialVegetation:true});
 assert.ok(!ordinary.fragmentShader.includes('coverRelief'));
 for(const token of ['coverMask','coverFade','coverFilter','groundGradient*=','coverRelief'])assert.ok(molde.fragmentShader.includes(token));
 assert.ok(!molde.vertexShader.includes('coverRelief'),'relief does not displace the terrain');
});
test('coastal terrain retains relief without spending another fragment texture unit',()=>{
 const land={...shader(),uniforms:{}},coast={...shader(),uniforms:{}};
 applyCoastTerrainMask(coast,{mask:{value:null},bounds:{value:null},loaded:{value:0}});
 for(const pass of [land,coast])addTerrainSurfaceDetail(pass,{aerialVegetation:true,forestRelief:{map:{},sun:{}}});
 assert.ok(land.uniforms.forestRelief);
 assert.ok(coast.uniforms.coastDetail8);
 assert.ok(!coast.uniforms.forestRelief);
 assert.doesNotMatch(coast.fragmentShader,/sampler2D forestRelief/);
 assert.match(coast.fragmentShader,/groundHeight\+=coverRelief/);
});
test('visual land cover cannot replace the Molde soaring classifier',()=>{
 const game=readFileSync(new URL('../src/app/game.js',import.meta.url),'utf8');
 assert.match(game,/soaringLandClass=land.landClassAt/);
 assert.match(game,/landClass:\(x,z\)=>soaringLandClass\(x,z\)/);
 assert.match(game,/loadFlightMasks\(AIRPORT/);
 assert.doesNotMatch(game,/createMoldeCanopy|createBjorliCanopy|createStudioVegetation/);
});
