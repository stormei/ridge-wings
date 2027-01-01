import test from 'node:test';
import assert from 'node:assert/strict';
import {swaleCentre} from '../src/scenery/terrain/drainage.js';
import {landscapeMaterials,landscapeWGSL,openSurfaceWGSL} from '../src/rendering/babylon/m83-ground.js';

const enabled='?location=bjorli&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1&terrainM5=1&terrainM6=1&terrainM8=1&terrainDetail=1';
test('ENLB scan response has the same landscape samplers, taps and derivatives as its M4 control',async t=>{
 const old=globalThis.location;
 globalThis.location={search:enabled};
 t.after(()=>{if(old===undefined)delete globalThis.location;else globalThis.location=old;});
 const {tile}=await import('./fixtures/enlb-ground.mjs');
 const survey={value:{},state:'ready'};
 const groundDetail={ready:true,value:{getSize:()=>({width:4096,height:2048})}};
 const render=()=>tile(t,'SubstrateGroundSurveyM3',survey,{groundDetail});
 const candidate=render();
 const source=candidate.fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.ok(source.includes(openSurfaceWGSL));
 assert.ok(source.includes(landscapeWGSL));
 assert.ok(source.indexOf('let gravel83=')<source.indexOf('max(gravel83,'));
 assert.ok(source.indexOf('let detailRGB=')<source.indexOf('let uncovered83='));
 assert.ok(source.indexOf('let uncovered83=')<source.indexOf('dpdx(structure)'));
 const arrival=tile(t,'SubstrateArrivalGround',survey,{groundDetail,siteFrame:{}});
 const generic=arrival.fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.doesNotMatch(generic,/gravel83|reference83/);
 assert.match(generic,/let uncovered83=/);
 const {terrainGrainShader}=await import('../src/rendering/babylon/terrain-grain.js');
 const regional=terrainGrainShader(false,false);
 assert.match(regional,/let field83=plants.w/);
 assert.doesNotMatch(regional,/reference83|enlbSurface|surveyDamp|cropBed|plantBed|substrateReady/);
 globalThis.location.search+='&terrainM83=0';
 const control=render();
 const original=control.fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.doesNotMatch(original,/gravel83|uncovered83/);
 assert.deepEqual(candidate.samplers,control.samplers);
 const ops=/textureSample\w*\(\w+|dpdx\(|dpdy\(/g;
 assert.deepEqual(source.match(ops),original.match(ops));
 assert.deepEqual(regional.match(ops),terrainGrainShader(false,false).match(ops));
});

test('M8.3 preserves the survey and planting vetoes and follows the physical drainage alignment',()=>{
 assert.equal(landscapeMaterials(new URLSearchParams(enabled)),true);
 assert.equal(landscapeMaterials(new URLSearchParams(enabled+'&terrainM83=0')),false);
 assert.match(openSurfaceWGSL,/side83=-sign\(localStrip.x\)/);
 assert.match(openSurfaceWGSL,/plantBed.x\*smoothstep\(0\.,21\.,stripEnd83\)\*smoothstep\(9\.,10.8,width83\)/);
 assert.match(landscapeWGSL,/max\(reference83\*plantBed.y,plants.x\)/);
 assert.match(landscapeWGSL,/max\(roadEdge,riverEdge\)/);
 assert.match(landscapeWGSL,/headland83=smoothstep\(.38,.92,field83\).*max\(roadEdge,riverEdge\)/);
 assert.match(landscapeWGSL,/cut83=mapped83\*headland83/);
 assert.match(landscapeWGSL,/saturate\(1\.-useMask.x-useMask.y\)/);
 // Compare coefficients parsed from the production shader against the
 // offline profile through both turns, including the interrupted side.
 const pattern=/depth83=width83-\(([\d.]+)\+([\d.]+)\*sin\(([\d.]+)\*along83\+side83\)\+([\d.]+)\*cos\(([\d.]+)\*along83\)\+([\d.]+)\*sin\(([\d.]+)\*along83\+side83\)\)/;
 const [base,a,b,c,d,e,f]=landscapeWGSL.match(pattern).slice(1).map(Number);
 for(const side of [-1,1])for(let along=-408;along<=408;along+=.5){
  const centre=base+a*Math.sin(b*along+side)+c*Math.cos(d*along)+e*Math.sin(f*along+side);
  assert.ok(Math.abs(centre-swaleCentre(along,side))<.001);
 }
});
