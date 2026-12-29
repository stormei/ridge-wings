import {flightModel} from './fixtures/flight-model.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createYawStringVisual} from '../src/flight/yaw-string-visual.js';

for (const [file, propellerDisc] of [
  ['as33/AS33-18m.glb', 0],
  ['as33-me/AS33-Me-electric.glb', 2]
]) {
  test(file + ' aircraft triangle budget', t => {
    let triangles = propellerDisc;
    for(const path of ['../aircraft/' + file]) {
      const bytes = readFileSync(new URL(path, import.meta.url));
      const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
      for (const node of doc.nodes) {
        if (node.mesh === undefined) continue;
        for (const primitive of doc.meshes[node.mesh].primitives) {
          assert.equal(primitive.mode ?? 4, 4);
          triangles += doc.accessors[primitive.indices ?? primitive.attributes.POSITION].count / 3;
        }
      }
    }
    const yarn = createYawStringVisual({scene:flightModel(t).node.getScene(),includeTape:false});
    yarn.group.traverse(part => {
      if (part.isMesh) triangles += part.geometry.index.count / 3;
    });
    yarn.dispose();
    assert.ok(triangles <= 350000, file + ' uses ' + triangles + ' triangles');
  });
}
