import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import {forestMaterials} from '../src/scenery/vegetation/foliage.js';
import {createTerrainLightingTrial} from '../src/scenery/terrain/terrain-lighting-trial.js';

test('forest shaders share cloud transmission and scene haze without duplicate declarations',()=>{
  const light=createTerrainLightingTrial(new PilotCamera());
  const {materials}=forestMaterials({applyCloudShade:shader=>light.apply(shader)});
  for(const m of materials.slice(0,4)){
    assert.equal((m.fragmentShader.match(/varying vec3 vTerrainWorldPosition;/g)||[]).length,1);
    assert.equal(m.uniforms.groundShadowMap,light.uniforms.groundShadowMap);
    assert.ok(m.fog&&m.depthWrite&&!m.transparent);
    assert.match(m.vertexShader,/height\*projection/);
    assert.match(m.vertexShader,/smoothstep\(\.82\*rangeEnd,rangeEnd/);
  }
  assert.ok(materials[4].transparent&&!materials[4].depthWrite);
  light.dispose();
});
function setup(){
  const scene=new FlightWorld(0,0),camera=new PilotCamera(55,1.78,.1,25000);
  let y=0;
  const layer=createVegetation({scene,camera,location:{lat:62,elevationM:583},
    worldCover:()=>10,sampleHeight:(x,z)=>Math.max(Math.abs(x),Math.abs(z))<4400?y:null,
    terrainRevision:()=>y,settings:{quality:'low'},workMs:8});
  function settle(){
    for(let n=0;n<800;n++){layer.update();if(!layer.stats.pending)return;}
    assert.fail('stream did not settle');
  }
  return {camera,layer,settle,grade(v){y=v;}};
}
test('all distance bands participate in a forest view, toggles, roll and altitude recull independently',()=>{
  const {camera,layer,settle}=setup();
  camera.position.set(0,45,0);camera.lookAt(0,0,-500);
  settle();
  assert.ok(layer.stats.visible<=40000);
  assert.equal(layer.stats.lod.reduce((a,b)=>a+b),layer.stats.submitted);
  assert.ok(layer.stats.lod.slice(0,3).every(n=>n>0));
  assert.ok(layer.stats.generated>layer.stats.visible);
  const first=layer.stats.visible;
  camera.rotateZ(Math.PI*.5);settle();
  assert.notEqual(layer.stats.visible,first);
  layer.setEnabled(false);assert.equal(layer.stats.submitted,0);
  layer.setEnabled(true);
  camera.position.set(0,3700,0);camera.lookAt(0,0,-1);settle();
  assert.deepEqual(layer.stats.lod.slice(0,3),[0,0,0]);
  assert.ok(layer.stats.lod[3]>0);
  layer.setSettings({onlyLod:0});settle();
  assert.equal(layer.stats.submitted,0);
  layer.setSettings({onlyLod:-1});
  camera.position.set(11000,80,0);camera.lookAt(12000,80,0);settle();
  assert.equal(layer.stats.submitted,0);
  layer.dispose();
});
test('updated terrain replaces the original elevations and dry land above treeline becomes empty',async()=>{
  const {camera,layer,settle,grade}=setup();
  camera.position.set(0,250,0);camera.lookAt(0,0,-200);
  settle();assert.ok(layer.stats.visible>0);
  grade(590);layer.update();
  await new Promise(r=>setTimeout(r,210));settle();
  assert.equal(layer.stats.submitted,0);
  grade(0);layer.update();
  await new Promise(r=>setTimeout(r,210));settle();
  assert.ok(layer.stats.visible>0);
  layer.dispose();
});
test('a clipmap swap grounds active trees and shadows before deferred habitat work finishes',()=>{
  const {camera,layer,settle,grade}=setup();
  camera.position.set(0,90,0);camera.lookAt(0,0,-350);
  settle();
  function check(height){
    let trees=0,shadows=0;
    for(const mesh of layer.root.children){
      if(!mesh.visible)continue;
      const g=mesh.geometry,base=g.attributes.baseHeight;
      for(let i=0;i<g.instanceCount;i++){
        if(Math.hypot(base.getX(i),base.getZ(i))>800)continue;
        assert.equal(base.getY(i),height);
        if(mesh.name.endsWith('shadows'))shadows++;else trees++;
      }
    }
    assert.ok(trees>200&&shadows>200);
  }
  check(0);
  grade(-4);layer.update();check(-4);
  camera.position.z-=28;layer.update();
  grade(8);layer.update();check(8);
  settle();check(8);
  layer.dispose();
});
