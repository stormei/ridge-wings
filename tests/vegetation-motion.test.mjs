import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera,FlightWorld} from '../src/rendering/babylon/flight-world.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {NEAR, MIDDLE, SHIFT, detailMask} from '../src/scenery/vegetation/forest-detail.js';
import {createVegetation} from '../src/scenery/vegetation/vegetation.js';
import {normalizeVegetation} from '../src/scenery/vegetation/vegetation-studio-data.js';
import {CIRCUIT_SECONDS, forestCircuit} from '../src/scenery/vegetation/viewer-camera.js';

test('a moving tree retains every visible representation until the next compaction', () => {
  // Compare the packed mask with the GPU intervals across an entire movement
  // reserve, including the case where all three levels can be needed.
  for (const scale of [.155, .46, 1, 1.81]) {
    for (const seed of [0, Math.fround(1/SHIFT), .25, .59, .98]) {
      const product = Math.fround(seed * SHIFT), shift = product - Math.floor(product);
      const near = NEAR.start + shift * NEAR.spread, mid = MIDDLE.start + shift * MIDDLE.spread;
      for (let d = 1; d < 1700; d += 7) {
        const mask = detailMask(d, scale, seed, 38);
        for (let step = -38; step <= 38; step += 2) {
          const distance = Math.max(0, d + step) / scale;
          if (distance < near + NEAR.width) assert.ok(mask & 1);
          if (distance > near && distance < mid + MIDDLE.width) assert.ok(mask & 2);
          if (distance > mid) assert.ok(mask & 4);
        }
      }
    }
  }
});

function setup(extra = {}) {
  const scene = new FlightWorld(0,0), camera = new PilotCamera(60, 1, .1, 20000);
  camera.position.y = 20;
  const layer = createVegetation({
    scene, camera, location: {lat: 48, lon: 0, elevationM: 0}, workMs: 8,
    sampleHeight: (x,z) => Math.abs(x) < 700 && Math.abs(z) < 700 ? 0 : null,
    worldCover: () => 10, settings: {quality: 'low'}, ...extra
  });
  function settle() {
    for (let n = 0; n < 400; n++) {
      layer.update();
      if (!layer.stats.pending) return;
    }
    assert.fail('forest did not finish streaming');
  }
  return {camera, layer, settle};
}

test('a turn stages crowns beyond the leading edge without counting them as visible', () => {
  const angle = Math.PI/180*(47);
  for (const sign of [-1, 1]) {
    const {camera, layer, settle} = setup({
      studioOnly: true, studioData: normalizeVegetation({areas: [{
        x: sign * 900 * Math.sin(angle), z: -900 * Math.cos(angle), radius: 20, density: 170
      }]}), sampleHeight: () => 0
    });
    settle();
    assert.equal(layer.stats.submitted, 0);
    Quaternion.RotationYawPitchRollToRef(-sign * Math.PI/180*(6),0,0,camera.quaternion);
    settle();
    assert.equal(layer.stats.visible, 0);
    assert.ok(layer.stats.submitted > 10);
    Quaternion.RotationYawPitchRollToRef(-sign * Math.PI/180*(26),0,0,camera.quaternion);
    settle();
    assert.ok(layer.stats.visible > 10);
    layer.dispose();
  }
});

test('new tiles share a reveal time with their shadows and retain it on repack', () => {
  const {camera, layer, settle} = setup();
  function read() {
    const starts = new Map();
    let overlaps = 0;
    for (const m of layer.root.children.filter(child => child.visible)) {
      const {baseHeight, arrival} = m.geometry.attributes;
      for (let i = 0; i < m.geometry.instanceCount; i++) {
        const key = baseHeight.getX(i) + ',' + baseHeight.getZ(i);
        const stamp = arrival.getX(i);
        const time = stamp < 0 ? Math.fround(m.material.uniforms.bankStart.value) : stamp;
        if (starts.has(key)) {
          assert.equal(starts.get(key), time);
          overlaps++;
        }
        starts.set(key, time);
      }
    }
    assert.ok(overlaps > 100);
    return starts;
  }
  settle();
  const first = read();
  layer.refresh();
  settle();
  assert.deepEqual(read(), first, 'streamed masks must not restart the crown and shadow fade');
  camera.position.z -= 13;
  settle();
  let compared = 0;
  for (const [key, stamp] of read()) if (first.has(key)) {
    assert.equal(stamp, first.get(key));
    compared++;
  }
  assert.ok(compared > 100);
  layer.dispose();
});

test('overlapping scenery revisions keep airborne stands visible until exclusions arrive', t => {
  let excluded = false;
  const {camera, layer, settle} = setup({isExcluded: () => excluded});
  camera.position.y = 240;
  camera.rotateX(-.55);
  // Let the initial turn reserve decay before measuring a fixed view.
  for (let frame = 0; frame < 40; frame++) layer.update();
  layer.refresh();
  settle();
  const full = layer.stats.submitted;
  assert.ok(full > 100);
  let clock = performance.now();
  const timer = t.mock.method(performance, 'now', () => clock += .15);
  for (let frame = 0; frame < 80; frame++) {
    if (frame % 17 === 0) layer.refresh();
    clock += 30;
    layer.update();
    assert.equal(layer.stats.submitted, full);
  }
  timer.mock.restore();
  excluded = true;
  layer.refresh();
  settle();
  assert.equal(layer.stats.submitted, 0);
  layer.dispose();
});

test('a sudden look behind draws cached stems once and hands them to the main view', t => {
  const {camera, layer, settle} = setup();
  settle();
  const first = layer.stats.visible;
  const start = performance.now();
  // Make a pack span several frames regardless of machine speed.
  let clock = start;
  const timer = t.mock.method(performance, 'now', () => clock += .95);
  const behind = new Set();
  Quaternion.RotationYawPitchRollToRef(Math.PI,0,0,camera.quaternion);
  for (let frame = 0; frame < 10; frame++) {
    layer.update();
    const seen = new Set();
    let total = 0;
    for (const mesh of layer.root.children.filter(child => child.visible)) {
      const {baseHeight, arrival} = mesh.geometry.attributes;
      total += mesh.geometry.instanceCount;
      for (let i = 0; i < mesh.geometry.instanceCount; i++) {
        const x = baseHeight.getX(i), z = baseHeight.getZ(i);
        const key = mesh.name + '/' + x + '/' + z;
        assert.ok(!seen.has(key), 'two copies of ' + key);
        seen.add(key);
        if (z > 300 && Math.abs(x) < z * .35 && !mesh.name.endsWith('shadows')) {
          assert.ok(arrival.getX(i) <= start / 1000 + .001);
          behind.add(x + '/' + z);
        }
      }
    }
    const s = layer.stats;
    assert.equal(total, s.submitted + s.groundCover + s.shadowInstances);
    assert.equal(s.lod.reduce((sum, n) => sum + n), s.submitted);
    if (s.turnInstances > 0 && behind.size > 100) break;
  }
  assert.ok(layer.stats.turnInstances > 0 && behind.size > 100);
  timer.mock.restore();
  settle();
  assert.equal(layer.stats.turnInstances, 0);
  assert.ok(layer.stats.visible > first / 2);
  for (const mesh of layer.root.children.filter(m => m.visible && !m.name.endsWith('shadows'))) {
    const p = mesh.geometry.attributes.baseHeight;
    for (let i = 0; i < mesh.geometry.instanceCount; i++) behind.delete(p.getX(i) + '/' + p.getZ(i));
  }
  assert.equal(behind.size, 0);
  layer.dispose();
});

test('a changing height field keeps the stand while replacement habitat is streaming', t => {
  let height = 0;
  const {layer, settle} = setup({
    terrainRevision: () => height,
    sampleHeight: (x,z) => Math.max(Math.abs(x), Math.abs(z)) < 1450 ? height : null
  });
  settle();
  const initial = layer.stats.visible;
  let clock = performance.now();
  t.mock.method(performance, 'now', () => clock += .08);
  height = 5;
  layer.update();
  clock += 250;
  let packs = 0, last;
  for (let i = 0; i < 400; i++) {
    layer.update();
    if (last !== layer.stats.lod) {
      last = layer.stats.lod;
      packs++;
      assert.ok(layer.stats.visible > initial * .95, 'unexpected loss of tree cover');
    }
    if (!layer.stats.pending) break;
    clock += 35;
  }
  assert.ok(packs > 2);
  assert.equal(layer.stats.pending, false);
  layer.dispose();
});

test('the moving inspection view loops without a cut or a change in heading', () => {
  const eye = new Vector3(), target = new Vector3();
  const surface = (x,z) => 22 + x * .1 + z * .21;
  forestCircuit(0, surface, eye, target);
  const initial = eye.clone(), direction = target.subtract(eye).normalize();
  const previous = eye.clone();
  for (let frame = 1; frame <= CIRCUIT_SECONDS * 30; frame++) {
    forestCircuit(frame / 30, surface, eye, target);
    assert.ok(Vector3.Distance(eye,previous) < 2);
    assert.ok(eye.y - surface(eye.x, eye.z) > 48);
    previous.copyFrom(eye);
  }
  assert.ok(Vector3.Distance(initial,eye) < 1e-8);
  assert.ok(Vector3.Distance(direction,target.subtract(eye).normalize()) < 1e-8);
});

test('continuous flight seeds distant visible slopes before the local forest finishes',t=>{
  const {camera,layer}=setup({
    workMs:2,settings:{quality:'high',adaptive:true},
    sampleHeight:(x,z)=>Math.abs(x)<3600&&z>-8000&&z<800?0:null
  });
  t.after(()=>layer.dispose());
  camera.position.y=340;
  camera.lookAt(0,0,-2600);
  let clock=performance.now();
  t.mock.method(performance,'now',()=>clock+=.025);
  let far=0,first;
  for(let frame=0;frame<100;frame++){
    clock+=30;
    camera.position.z-=2;
    layer.update();
    if(frame%5!==4)continue;
    far=0;
    for(const m of layer.root.children){
      if(!m.visible||m.name.endsWith('shadows'))continue;
      const p=m.geometry.attributes.baseHeight;
      for(let i=0;i<m.geometry.instanceCount;i++)if(p.getZ(i)<-5000)far++;
    }
    if(far>50){first=frame;break;}
  }
  assert.ok(first!==undefined,'no distant cover during motion');
  assert.ok(layer.stats.pending,'full density should still be streaming');
});
