// Postprocess a game export. The Blender source retains its full-resolution meshes.
import {readFileSync, writeFileSync, renameSync} from 'node:fs';
import assert from 'node:assert/strict';
import {finishCockpit} from './as33me-cockpit-finish.mjs';
import {MeshoptSimplifier} from 'meshoptimizer';

const [input, output, mode = 'seat'] = process.argv.slice(2);
if (!input || !output) throw new Error('Expected input.glb and output.glb');
const file = readFileSync(input);
const size = file.readUInt32LE(12);
const doc = JSON.parse(file.subarray(20, 20 + size));
const binary = file.subarray(28 + size);
const chunks = doc.bufferViews.map(v => binary.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
assert(['seat','aircraft','as33'].includes(mode));
const nodes = doc.nodes.filter(n => n.mesh !== undefined);
const totalTriangles = () => doc.nodes.filter(n => n.mesh !== undefined).reduce((sum, node) => sum + doc.meshes[node.mesh].primitives.reduce(
  (n, p) => n + doc.accessors[p.indices].count / 3, 0), 0);
const before = totalTriangles();
const visited = new Set();
const references = new Map();
for (const mesh of doc.meshes) for (const p of mesh.primitives) {
  for (const id of [p.indices, ...Object.values(p.attributes)]) {
    references.set(id, (references.get(id) ?? 0) + 1);
  }
}
// glTF exporters reuse index accessors even for geometrically different parts.
// A compacted vertex ordering belongs exclusively to the primitive being simplified.
function writableAccessor(id) {
  if (references.get(id) === 1) return id;
  references.set(id,references.get(id)-1);
  const a = structuredClone(doc.accessors[id]);
  const view = a.bufferView;
  a.bufferView = doc.bufferViews.push({...doc.bufferViews[view]}) - 1;
  chunks.push(chunks[view]);
  return doc.accessors.push(a) - 1;
}

function retention(node, count) {
  if (mode === 'as33') {
    if (/faired shell|faired acrylic/.test(node.name)) return .94;
    if (/Inner panel|Outer panel|stabilizer|Fin crown|traced|continuous hinge|Cockpit liner/.test(node.name)) return .58;
    if (count > 1800 && /wheel rim|tyre|inner perimeter frame|gasket|upper baggage|rear shell|rear cap|under-pan|sidewall cushion|padded stitched insert|flexible rudder seal|airbrake lid outline/.test(node.name)) return .66;
    return 1;
  }
  if (mode === 'seat') return node.name === 'Seat cushion' ? Math.min(1, 9600/count) : 1;
  if (count < 400 || /seat cushion|gaiter|yarn|yaw string|stitch|bay door|rebate|instrument faces|cover glass|winter asi|mechanical vario|electronic vario|canopy vent|flap handle|remote button/i.test(node.name)) return 1;
  // The rotating assembly needs the authored blade sections and hub shading in close views.
  if (/^(AS2F1|N3 )/.test(node.name)) return 1;
  if (node.name === 'Main tyre') return .48;
  if (/fuselage.*shell/i.test(node.name)) return .84;
  if (/faired acrylic/i.test(node.name)) return .75;
  return count > 2000 ? .51 : .73;
}

function attribute(id) {
  const a = doc.accessors[id], view = doc.bufferViews[a.bufferView];
  assert(!a.sparse && !view.byteStride && !a.byteOffset);
  const Type = {5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array}[a.componentType];
  const bytes = Uint8Array.from(chunks[a.bufferView]);
  return new Type(bytes.buffer);
}

function replace(id, array, count) {
  const a = doc.accessors[id];
  assert.equal(doc.accessors.filter(v => v.bufferView === a.bufferView).length, 1);
  chunks[a.bufferView] = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  a.count = count;
  const stride = array.length / count;
  for (const [key, choose] of [['min', Math.min], ['max', Math.max]]) {
    if (!a[key]) continue;
    a[key] = Array.from(array.slice(0, stride));
    for (let i = stride; i < array.length; i++) a[key][i % stride] = choose(a[key][i % stride], array[i]);
  }
}

await MeshoptSimplifier.ready;
function simplifyPrimitive(p, node, fraction) {
  p.indices = writableAccessor(p.indices);
  const attrs = p.attributes;
  for (const key of Object.keys(attrs)) attrs[key] = writableAccessor(attrs[key]);
  const positions = attribute(attrs.POSITION);
  const world = positions.map((x, i) => x * (node.scale?.[i % 3] ?? 1));
  const ids = Object.entries(attrs).filter(([key]) => key !== 'POSITION');
  const layers = ids.map(([key, id]) => ({key, array: attribute(id), stride: key === 'NORMAL' ? 3 : 2}));
  // Normalize each UV layer to its own range so tiled leather and AO both count.
  const weights = [];
  for (const {key, array, stride} of layers) {
    for (let k = 0; k < stride; k++) {
      let low = Infinity, high = -Infinity;
      for (let i = k; i < array.length; i += stride) {low = Math.min(low, array[i]); high = Math.max(high, array[i]);}
      weights.push(key === 'NORMAL' ? .07 : .045 / Math.max(high - low, .001));
    }
  }
  const count = positions.length / 3, packed = new Float32Array(count * weights.length);
  for (let i = 0, j = 0; i < count; i++) {
    for (const {array, stride} of layers) for (let k = 0; k < stride; k++) packed[j++] = array[i * stride + k];
  }
  const source = attribute(p.indices);
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(source), world, 3,
    packed, weights.length, weights, null, 3 * Math.max(1, Math.floor(source.length / 3 * fraction)), .04, ['LockBorder']);
  const [remap, retained] = MeshoptSimplifier.compactMesh(indices);
  for (const id of Object.values(attrs)) {
    const data = attribute(id), stride = data.length / count;
    const compact = new data.constructor(retained * stride);
    for (let i = 0; i < count; i++) {
      if (remap[i] < retained) compact.set(data.subarray(i * stride, (i + 1) * stride), remap[i] * stride);
    }
    replace(id, compact, retained);
  }
  replace(p.indices, source.constructor.from(indices), indices.length);
}
for (const node of nodes) {
  if (visited.has(node.mesh)) continue;
  visited.add(node.mesh);
  const primitives = doc.meshes[node.mesh].primitives;
  const count = primitives.reduce((sum,p) => sum + doc.accessors[p.indices].count / 3, 0);
  const fraction = retention(node,count);
  if (fraction >= 1) continue;
  for (const p of primitives) {
    if (doc.accessors[p.indices].count >= 60 && !p.targets) simplifyPrimitive(p,node,fraction);
  }
}
if (mode === 'aircraft') finishCockpit(doc,chunks,attribute);
if (mode === 'as33') assert(totalTriangles() + 3377 + 1280 <= 350000, 'AS 33 exceeds budget including pilot and simulated yarn');
if (mode === 'aircraft') assert(totalTriangles() + 3377 + 1282 <= 350000, 'Game model exceeds the triangle budget');
let offset = 0;
const pieces = [];
for (const [i, chunk] of chunks.entries()) {
  const padding = (4 - offset % 4) % 4;
  pieces.push(Buffer.alloc(padding), chunk);
  offset += padding;
  Object.assign(doc.bufferViews[i], {byteOffset: offset, byteLength: chunk.length});
  offset += chunk.length;
}
pieces.push(Buffer.alloc((4 - offset % 4) % 4));
const bin = Buffer.concat(pieces);
doc.buffers[0].byteLength = bin.length;
const json = Buffer.from(JSON.stringify(doc));
const j = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
const header = Buffer.from(file.subarray(0,20)), binHeader = Buffer.from(file.subarray(20+size,28+size));
header.writeUInt32LE(28+j.length+bin.length,8); header.writeUInt32LE(j.length,12); binHeader.writeUInt32LE(bin.length);
writeFileSync(output+'.tmp',Buffer.concat([header,j,binHeader,bin]));
renameSync(output+'.tmp',output);
console.log('Aircraft triangles', before, '->', totalTriangles());
