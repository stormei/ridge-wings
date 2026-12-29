// Fit the two closed console mouldings on the exported flight mesh. Run after console authoring.
import {readFileSync, writeFileSync, renameSync} from 'node:fs';
import {Ray} from '@babylonjs/core/Culling/ray.core.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

const file = new URL('../aircraft/as33-me/AS33-Me-electric.glb', import.meta.url);
const bytes = readFileSync(file);
const end = 20 + bytes.readUInt32LE(12);
const doc = JSON.parse(bytes.subarray(20, end));
const nodes = new Map(doc.nodes.map(node => [node.name, node]));
function attribute(id) {
  const a = doc.accessors[id], v = doc.bufferViews[a.bufferView];
  const type = {5126:Float32Array, 5125:Uint32Array, 5123:Uint16Array}[a.componentType];
  const width = a.type === 'VEC3' ? 3 : 1;
  const stride = v.byteStride ?? type.BYTES_PER_ELEMENT * width;
  if (stride !== type.BYTES_PER_ELEMENT * width) throw Error('Expected tightly packed console export');
  return new type(bytes.buffer, bytes.byteOffset + end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * width);
}
function primitives(name) {
  const node = nodes.get(name);
  if (!doc.scenes[doc.scene ?? 0].nodes.includes(doc.nodes.indexOf(node)) ||
      ['matrix','rotation','translation','scale'].some(key => key in node)) throw Error('Expected aircraft coordinates: '+name);
  return doc.meshes[node.mesh].primitives;
}

const sides = ['Port','Starboard'];

let changed = 0;
for (const [s, side] of sides.entries()) {
  const sign = s === 0 ? 1 : -1;
  const profiles = [];
  for (const p of primitives('Fuselage • faired shell')) {
    const indices = attribute(p.indices), xyz = attribute(p.attributes.POSITION);
    for (let i = 0; i < indices.length; i += 3) {
      const tri = [0,1,2].map(j => new Vector3().fromArray(xyz, 3*indices[i+j]));
      if (tri.every(v => v.x*sign < 0) || tri.every(v => v.y > .58) || tri.every(v => v.y < .36) ||
          tri.every(v => v.z < -1.62) || tri.every(v => v.z > -.95)) continue;
      profiles.push({tri, minZ:Math.min(...tri.map(v=>v.z)), maxZ:Math.max(...tri.map(v=>v.z))});
    }
  }
  const ray = new Ray(new Vector3(), new Vector3(sign,0,0));
  function shellWidth(y,z) {
    ray.origin.set(0,y,z);
    let width = 0;
    for (const {tri,minZ,maxZ} of profiles) {
      if (z < minZ || z > maxZ) continue;
      const hit = ray.intersectsTriangle(...tri);
      if (hit && hit.distance >= 0) width = Math.max(width, sign*ray.origin.x + hit.distance);
    }
    return width;
  }
  for (const p of primitives(side+' | fitted console liner')) {
    const positions = attribute(p.attributes.POSITION), bounds = doc.accessors[p.attributes.POSITION];
    const xs = [];
    for (let i=0; i<positions.length; i+=3) {
      const y=positions[i+1], z=positions[i+2];
      const width=shellWidth(y,z);
      if (width && sign*positions[i] > width-.003) {
        const x=Math.fround(sign*(width-.003));
        if (positions[i]!==x) changed++;
        positions[i]=x;
      }
      xs.push(positions[i]);
    }
    bounds.min[0]=Math.min(...xs);
    bounds.max[0]=Math.max(...xs);
  }
}
if (changed) {
  const json=Buffer.from(JSON.stringify(doc)), pad=(4-json.length%4)%4;
  const header=Buffer.from(bytes.subarray(0,20)), binary=bytes.subarray(end);
  header.writeUInt32LE(20+json.length+pad+binary.length,8);
  header.writeUInt32LE(json.length+pad,12);
  const tmp=new URL(file.href+'.fit.tmp');
  writeFileSync(tmp, Buffer.concat([header,json,Buffer.alloc(pad,32),binary]));
  renameSync(tmp,file);
}
console.log('Console vertices fitted:',changed);
