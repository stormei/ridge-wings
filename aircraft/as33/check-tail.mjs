// Run with node aircraft/as33/check-tail.mjs after exporting the model.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AS33Mechanisms } from './mechanisms.js';

const file = readFileSync(new URL('./AS33-18m.glb', import.meta.url));
const size = file.readUInt32LE(12);
const doc = JSON.parse(file.subarray(20, 20 + size));
// Headless geometry check. Load the original binary buffer, omitting textures.
doc.buffers[0].uri = 'data:application/octet-stream;base64,' + file.subarray(28 + size).toString('base64');
delete doc.images;
delete doc.textures;
doc.materials = doc.materials.map(() => ({}));
globalThis.ProgressEvent ??= class { constructor(type, init) { Object.assign(this, init, { type }); } };
const { scene, animations } = await new GLTFLoader().parseAsync(JSON.stringify(doc), '');
const controls = new AS33Mechanisms(scene, animations);
const rest = { pitch: 0, yaw: 0, roll: 0, flapIndex: 4, gearUp: 0, brake: 0, groundDistance: 0 };
function pose(inputs) {
  controls.pose({ ...rest, ...inputs });
  scene.updateMatrixWorld(true);
}
pose({});
const left = new Box3().setFromObject(scene.getObjectByName('Port_stabilizer_tip'), true);
const right = new Box3().setFromObject(scene.getObjectByName('Starboard_stabilizer_tip'), true);
const span = left.union(right).getSize(new Vector3()).x;
assert(Math.abs(span - 2.300) < 0.0001);

function heightBound(name, channel, sign, clipName) {
  const mesh = scene.getObjectByName(name);
  const vertices = mesh.geometry.getAttribute('position');
  const track = animations.find(clip => clip.name === clipName).tracks.filter(t => t.name === mesh.parent.name + '.quaternion');
  assert.equal(track.length, 1);
  assert(track[0].name.endsWith('.quaternion'));
  const times = track[0].times;
  const duration = times.at(-1);
  const centre = mesh.parent.getWorldPosition(new Vector3());
  let radius = 0;
  const point = new Vector3();
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
    radius = Math.max(radius, point.distanceTo(centre));
  }
  let bound = Infinity;
  const q = mesh.parent.quaternion.clone();
  for (let key = 1; key < times.length; key++) {
    const start = 2 * times[key - 1] / duration - 1;
    const end = 2 * times[key] / duration - 1;
    pose({ [channel]: start });
    q.copy(mesh.parent.quaternion);
    pose({ [channel]: end });
    const angle = q.angleTo(mesh.parent.quaternion);
    const steps = Math.max(1, Math.ceil(angle / (0.05 * Math.PI / 180)));
    // SLERP on each authored key interval has constant angular speed. Any point
    // moves at most radius * half an angular step from the nearest sample.
    const margin = radius * angle / (2 * steps);
    for (let k = 0; k <= steps; k++) {
      pose({ [channel]: start + (end - start) * k / steps });
      const m = mesh.matrixWorld.elements;
      for (let i = 0; i < vertices.count; i++) {
        const y = m[1] * vertices.getX(i) + m[5] * vertices.getY(i) + m[9] * vertices.getZ(i) + m[13];
        bound = Math.min(bound, sign * y - margin);
      }
    }
  }
  pose({});
  return bound;
}
const gap = heightBound('Elevator_•_continuous_hinge', 'pitch', 1, 'Elevator')
  + heightBound('Rudder_•_traced', 'yaw', -1, 'Rudder');
assert(gap > 0, 'Rudder/elevator vertical separation could not be established');
console.log('Tailplane span %s m. Continuous rudder/elevator clearance >= %s mm.',
  span.toFixed(4), (Math.floor(gap * 10000) / 10).toFixed(1));
