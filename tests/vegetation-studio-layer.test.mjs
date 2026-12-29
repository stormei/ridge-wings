import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import {normalizeVegetation} from '../src/scenery/vegetation/vegetation-studio-data.js';

test('studio data flows through the flight renderer, honours hard vetoes and stays idle after settling',()=>{
  const scene=new FlightWorld(0,0),camera=new PilotCamera(65,1,.1,16000);
  camera.position.set(0,110,200);camera.lookAt(0,30,0);
  let samples=0;
  const forest=createVegetation({scene,camera,location:{lat:62,elevationM:583},studioOnly:true,
    worldCover:()=>10,sampleHeight:()=>{samples++;return 20;},isExcluded:x=>x<0});
  function settle(){
    for(let i=0;i<200&&(!i||forest.stats.pending);i++)forest.update();
    assert.ok(!forest.stats.pending);
  }
  forest.setData(normalizeVegetation({areas:[{radius:200,density:250}]}));
  settle();
  assert.equal(forest.count,2500);
  assert.ok(forest.stats.visible>300&&forest.stats.visible<1500);
  assert.ok(forest.stats.mappedRejected>900);
  const before=samples;
  for(let i=0;i<60;i++)forest.update();
  assert.equal(samples,before);
  for(const m of forest.root.children.filter(c=>c.visible)){
    const base=m.geometry.attributes.baseHeight;
    for(let i=0;i<m.geometry.instanceCount;i++){
      assert.ok(base.getX(i)>=0);assert.equal(base.getY(i),20);
    }
  }
  forest.setData(normalizeVegetation({areas:[]}));
  settle();assert.equal(forest.stats.submitted,0);
  assert.ok(!forest.root.children.some(m=>m.visible));
  forest.dispose();assert.equal(scene.children.length,0);
});
