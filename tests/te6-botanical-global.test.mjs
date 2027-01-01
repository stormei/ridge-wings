import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import {normalizeVegetation} from '../src/scenery/vegetation/vegetation-studio-data.js';

for(const [icao,cinematicTrees,mode] of [
 ['ENLB',false,'default'],['ENML',true,'default'],['LFXX',false,'default'],
 ['SHOWCASE',false,'default'],['ENML',false,'disabled'],['ENML',false,'missing']
])test('forest pack selection '+icao+' '+mode,async t=>{
  const engine=new NullEngine(),gpuScene=new Scene(engine);
  const requests=[];
  const prior=globalThis.location;
  globalThis.location={search:mode==='disabled'?'?botanical=0':''};
  t.after(()=>{globalThis.location=prior;gpuScene.dispose();engine.dispose();});
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(url);
    if(mode==='missing'&&url.endsWith('botanical-models.bin'))return new Response(null,{status:404});
    return new Response(await readFile('public'+url));
  });
  const warn=t.mock.method(console,'warn',()=>{});
  const camera=new PilotCamera(60,1,.1,20000);
  camera.position.set(-1556,5,-126);
  const studioData=normalizeVegetation({areas:[-36,-240,-1000,-4000].map(z=>({x:-1556,z:z-126,radius:14,density:160}))});
  const layer=createVegetation({scene:new FlightWorld(0,0),camera,renderer:{scene:gpuScene,engine,domElement:{height:800}},
    location:{icao,lat:48,lon:0,elevationM:0},sampleHeight:()=>0,worldCover:()=>0,sr16:()=>0,
    cinematicTrees,flightFlora:icao==='ENML',studioOnly:icao==='LFXX',studioData,settings:{quality:'low'}});
  try{
    await layer.ready;
    const enabled=mode==='default';
    assert.equal(layer.stats.botanical,enabled);
    assert.equal(requests.includes('/vegetation/botanical-models.bin'),mode!=='disabled');
    if(mode==='missing')assert.ok(warn.mock.calls.some(c=>c.arguments[0].startsWith('Falling back')));
    if(enabled)assert.ok(requests.includes('/vegetation/enlb-leaves.bin'));
    if(cinematicTrees)assert.ok(requests.includes('/vegetation/botanical-cinematic-depth.bin'));
    for(let i=0;i<200&&layer.stats.pending;i++)layer.update();
    const pages=layer.root.children.filter(p=>p.visible);
    const first=pages.find(p=>p.level===0);
    assert.ok(first);
    assert.equal(!!first.geometry.template.botanical,enabled);
    for(const page of pages)assert.equal(!!page.material.userData.botanical,enabled);
    if(enabled){
      assert.equal(first.material.userData.floraDetail,true);
      assert.equal(first.material.userData.summer,false);
      assert.ok(first.material.uniforms.firPhotos.value[0].url.endsWith('/fir-detail.jpg'));
    }
    if(!cinematicTrees)assert.equal(first.material.uniforms.crownMap.value.image.height,enabled?1536:768);
  }finally{layer.dispose();}
  assert.equal(gpuScene.textures.length,0);
});
