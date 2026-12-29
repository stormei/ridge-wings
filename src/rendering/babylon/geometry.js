import {reuseTerrainBounds,updateTerrainVertices} from './terrain-vertices.js';
import { Buffer, VertexBuffer, VertexBufferGetDataType } from '@babylonjs/core/Buffers/buffer.js';
import { Geometry } from '@babylonjs/core/Meshes/geometry.js';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { Material } from '@babylonjs/core/Materials/material.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {CopyFloatData} from '@babylonjs/core/Buffers/bufferUtils.js';
import {Matrix,Vector4} from '@babylonjs/core/Maths/math.vector.js';

// Three's first extra UV set is uv1. Babylon calls it uv2.
const kinds = {
  facadeDetail: 'facadeDetail', roofDetail: 'roofDetail',
  position: 'position', normal: 'normal', tangent: 'tangent', color: 'color',
  uv: 'uv', uv1: 'uv2', uv2: 'uv3', uv3: 'uv4', biome: 'biome', part: 'part', meDaylight: 'meDaylight', meBent: 'meBent',
  waterClearance: 'waterClearance', riverSlope: 'riverSlope', flowDirection: 'flowDirection', channelWidth: 'channelWidth',
  reachEnd: 'reachEnd', horizonA: 'horizonA', horizonB: 'horizonB',
  opposite: 'opposite', _surface: 'pfSurface', pfControl: 'pfControl', _flex: 'pfFlex', pfAtlas: 'pfAtlas',
};

function floats(attribute, size, previous, precise=false) {
  const { array, count, itemSize } = attribute;
  if (array instanceof Float32Array && !attribute.isInterleavedBufferAttribute && size === itemSize) return array;
  // Decode normalized GLB attributes here, including AS 33 Me's uint16 colours.
  // WebGPU also requires the missing fourth component of RGB to be explicit.
  const ArrayType=precise?Float64Array:Float32Array;
  const out=previous?.length===count*size&&previous instanceof ArrayType&&previous!==array
    ?previous:new ArrayType(count*size);
  const stride=attribute.data?.stride??itemSize, offset=attribute.offset??0;
  const bytes=array.BYTES_PER_ELEMENT;
  const type=attribute.isFloat16BufferAttribute?VertexBuffer.HALF_FLOAT:VertexBufferGetDataType(array);
  const wide=attribute.normalized&&(array instanceof Int32Array||array instanceof Uint32Array);
  if(array instanceof Float64Array||wide){
    // Babylon reads normalized byte and short streams directly. Keep the
    // full integer precision until the division for wide source attributes.
    const divisor=wide?(array instanceof Int32Array?2147483647:4294967295):1;
    for(let i=0;i<count;i++)for(let c=0;c<size;c++){
      const value=array[offset+i*stride+c];
      out[i*size+c]=c>=itemSize?1:wide?Math.max(-1,value/divisor):value;
    }
  }else{
    const packed=size===itemSize?out:out.subarray(0,count*itemSize);
    CopyFloatData(array,itemSize,type,offset*bytes,stride*bytes,attribute.normalized,count,packed);
    // Expand backwards so RGB and RGBA can share one allocation.
    if(size>itemSize)for(let i=count-1;i>=0;i--)for(let c=size-1;c>=0;c--){
      out[i*size+c]=c<itemSize?out[i*itemSize+c]:1;
    }
  }
  return out;
}

function pointTransform(x,y,z,m,out){
  Vector4.TransformCoordinatesFromFloatsToRef(x,y,z,m,out);
}
function directionTransform(x,y,z,m,out){
  Vector4.TransformNormalFromFloatsToRef(x,y,z,0,m,out);
}

// One palette per mesh, refreshed once for both positions and normals.
// Babylon composes inverse bind followed by the current bone world pose.
class SkinPalette {
  bind=Matrix.Identity();
  unbind=Matrix.Identity();
  world=Matrix.Identity();
  inverse=Matrix.Identity();
  bones=[];
  base=new Vector4();
  point=new Vector4();

  sync(object){
    const {skeleton,geometry}=object;
    Matrix.FromArrayToRef(object.bindMatrix.elements,0,this.bind);
    Matrix.FromArrayToRef(object.bindMatrixInverse.elements,0,this.unbind);
    for(let i=0;i<skeleton.bones.length;i++){
      Matrix.FromArrayToRef(skeleton.boneInverses[i].elements,0,this.inverse);
      Matrix.FromArrayToRef(skeleton.bones[i].matrixWorld.elements,0,this.world);
      this.inverse.multiplyToRef(this.world,this.bones[i]??=Matrix.Identity());
    }
    // Never use a previously borrowed source array as conversion scratch.
    const {skinIndex,skinWeight}=geometry.attributes;
    this.indices=floats(skinIndex,4,this.indexScratch);
    if(this.indices!==skinIndex.array)this.indexScratch=this.indices;
    // Keep normalized integer weights in double precision until unbinding.
    // Rounding their sum before world translation can move cockpit parts.
    this.weights=floats(skinWeight,4,this.weightScratch,true);
    if(this.weights!==skinWeight.array)this.weightScratch=this.weights;
  }

  apply(data,position){
    const {base,point,bones,indices,weights}=this;
    const transform=position?pointTransform:directionTransform;
    for(let i=0,j=0;i<data.length;i+=3,j+=4){
      transform(data[i],data[i+1],data[i+2],this.bind,base);
      let x=0,y=0,z=0;
      for(let k=j;k<j+4;k++){
        const weight=weights[k];
        if(!weight)continue;
        transform(base.x,base.y,base.z,bones[indices[k]],point);
        x+=weight*point.x;y+=weight*point.y;z+=weight*point.z;
      }
      transform(x,y,z,this.unbind,point);
      data[i]=point.x;data[i+1]=point.y;data[i+2]=point.z;
    }
  }
}

// The existing animation mixer owns the curved vent slides, rudder seals
// and stick gaiter. Apply morphs before skinning, in the mesh's local space.
function deform(object, name, base, previous, skin) {
  const { morphAttributes, morphTargetsRelative } = object.geometry;
  const targets = morphAttributes[name];
  const out = previous?.length === base.length ? previous : new Float32Array(base.length);
  out.set(base);
  for (let i = 0; i < (targets?.length ?? 0); i++) {
    const weight = object.morphTargetInfluences[i];
    if (!weight) continue;
    const target = floats(targets[i], 3);
    for (let j = 0; j < out.length; j++) out[j] += weight * (target[j] - (morphTargetsRelative ? 0 : base[j]));
  }
  skin?.apply(out,name==='position');
  return out;
}

// Most Me fittings use several small vertex buffers per draw. Store the
// same float32 attributes together so WebGPU can bind one vertex stream.
// Moving rigid parts still use their current matrix. Morphs, skinning and
// streamed terrain keep independent updatable buffers.
function packAircraft(state) {
  const { geometry, source, attributes } = state;
  const count = source.attributes.position.count;
  const fields = [];
  let stride = 0;
  for (const name in source.attributes) {
    const attr = source.attributes[name];
    if (!kinds[name]) continue;
    if (attr.count !== count || attr.itemSize > 4) return;
    const size = name === 'color' ? 4 : attr.itemSize;
    fields.push({ name, attr, size, offset: stride });
    stride += size;
  }
  if (fields.length < 2) return;
  const data = new Float32Array(count * stride);
  for (const { name, attr, size, offset } of fields) {
    const values = floats(attr, size);
    for (let v = 0, j = 0, start = offset; v < count; v++, start += stride) {
      for (let i = 0; i < size; i++) data[start + i] = values[j++];
    }
    attributes[name] = { attr, version: (attr.data ?? attr).version };
  }
  const engine = geometry.getEngine();
  const buffer = new Buffer(engine, data, false, stride);
  for (const { name, size, offset } of fields) {
    geometry.setVerticesBuffer(new VertexBuffer(engine, buffer, kinds[name], {
      stride, size, offset, takeBufferOwnership: true,
    }), count);
  }
}

function syncAttributes(state, object) {
  const { geometry, attributes } = state;
  const source = object.geometry;
  const gpuPilot = !!source.attributes.pfControl;
  const skin=object.isSkinnedMesh&&!gpuPilot?(state.skin??=new SkinPalette()):null;
  skin?.sync(object);
  const weights = object.morphTargetInfluences;
  const changed = weights?.some((w, i) => w !== state.weights?.[i]);
  if (changed) state.weights = weights.slice();
  let moved = false;
  for (const name in source.attributes) {
    // Both UV sets travel in the packed pilot atlas attribute.
    if (gpuPilot && (name === 'uv' || name === 'uv1')) continue;
    const kind = kinds[name];
    if (!kind) continue;
    const attr = source.attributes[name], old = attributes[name];
    const version = (attr.data ?? attr).version;
    const animated = !gpuPilot && (name === 'position' || name === 'normal') && (object.isSkinnedMesh || source.morphAttributes[name]);
    if (old?.attr === attr && old.version === version && (!animated || (!changed && !object.isSkinnedMesh))) continue;
    const size = name === 'color' ? 4 : attr.itemSize;
    const base = floats(attr, size, old?.converted);
    const data = animated ? deform(object, name, base, old?.data, skin) : base;
    if (state.forestStreams && !animated && !attr.isInterleavedBufferAttribute) {
      let stream = state.forestStreams.get(attr);
      if (!stream || stream.buffer.isDisposed || stream.version !== version || stream.size !== size) {
        stream = { buffer: new Buffer(geometry.getEngine(), data, false, size), version, size };
        state.forestStreams.set(attr, stream);
      }
      // One owning view per page. Geometry.setVerticesBuffer increments
      // Babylon's reference count and disposal releases exactly one view.
      geometry.setVerticesBuffer(new VertexBuffer(geometry.getEngine(), stream.buffer, kind, {
        size, stride: size, takeBufferOwnership: true,
      }), source.attributes.position.count);
    } else if (old?.data && old.data.length === data.length && old.size === size) {
      const stream=object.userData.terrainVertices;
      const refreshBounds = name === 'position' && !(stream && object.userData.compactTerrain &&
        old.attr === attr && !animated && reuseTerrainBounds(geometry, source));
      // A hidden ring may have missed in-place edits to the CPU array.
      // Re-sync it completely before resuming differential writes.
      if (!stream || old.attr !== attr || version !== old.version + 1 ||
          !updateTerrainVertices(geometry,kind,data,stream,refreshBounds)) {
        geometry.updateVerticesData(kind, data, refreshBounds);
      }
    } else {
      geometry.setVerticesData(kind, data, true, size);
    }
    if (name === 'position') moved = true;
    attributes[name] = { attr, version, data, size, converted: base === attr.array ? null : base };
  }
  return moved;
}

export function syncIndices(state, object) {
  const { geometry } = state;
  const index = object.geometry.index, n = geometry.getTotalVertices();
  if (state.index === index && state.indexVersion === index?.version && state.vertexCount === n) return false;
  let indices = index?.array;
  if (!indices || object.isLineLoop || indices instanceof Uint8Array) {
    const count = index?.count ?? n;
    const ArrayType = n > 65535 ? Uint32Array : Uint16Array;
    indices = new ArrayType(count + (object.isLineLoop ? 1 : 0));
    if (index) indices.set(index.array);
    else for (let i = 0; i < count; i++) indices[i] = i;
    // WebGPU has line strips but no line loops.
    if (object.isLineLoop) indices[count] = indices[0];
  }
  if (state.indices !== indices) {
    geometry.setIndices(indices, n, true);
  } else if (index.updateRanges.length && geometry.getEngine().isWebGPU) {
    // Terrain compacts visible blocks into a fixed allocation per view.
    // Both offset and length of a writeBuffer operation are 4-byte aligned.
    const bytes = indices.BYTES_PER_ELEMENT, alignment = 4 / bytes;
    for (const range of index.updateRanges) {
      const begin = Math.floor(range.start / alignment) * alignment;
      const end = Math.ceil((range.start + range.count) / alignment) * alignment;
      geometry.getEngine().updateDynamicIndexBuffer(geometry.getIndexBuffer(), indices.subarray(begin, end), begin * bytes);
    }
  } else {
    geometry.updateIndices(indices, 0, true);
  }
  index?.clearUpdateRanges();
  state.indices = indices;
  state.index = index;
  state.indexVersion = index?.version;
  state.vertexCount = n;
  return true;
}

export function syncRanges(mesh, object) {
  const { drawRange, groups } = object.geometry;
  const start = Math.max(0, drawRange.start);
  const end = Math.min(mesh.getTotalIndices(), drawRange.start + drawRange.count);
  const multi = Array.isArray(object.material);
  // The rigid cockpit shares one immutable index range per part. Avoid
  // writing the same submesh and its bounds on every colour/depth pass.
  if (!multi && mesh.subMeshes.length === 1 && start === 0 && end > 0) {
    const sub = mesh.subMeshes[0];
    if (sub.materialIndex === 0 && sub.indexStart === 0 && sub.indexCount === end &&
        sub.verticesCount === mesh.getTotalVertices() && sub.IsGlobal) return true;
  }
  let used = 0;
  for (let i = 0; i < (multi ? groups.length : 1); i++) {
    const group = multi ? groups[i] : null;
    const first = group ? Math.max(start, group.start) : start;
    const last = group ? Math.min(end, group.start + group.count) : end;
    const slot = group?.materialIndex ?? 0;
    if (first >= last || (multi && !object.material[slot]?.visible)) continue;
    const sub = mesh.subMeshes[used++] ?? new SubMesh(slot, 0, mesh.getTotalVertices(), first, last - first, mesh, mesh, false);
    sub.materialIndex = slot;
    sub.verticesCount = mesh.getTotalVertices();
    sub.indexStart = first;
    sub.indexCount = last - first;
    // Avoid a second pass over the large terrain grid every camera turn.
    if (!sub.IsGlobal) sub.setBoundingInfo(mesh.getBoundingInfo());
  }
  while (mesh.subMeshes.length > used) mesh.subMeshes.at(-1).dispose();
  return used > 0;
}

function syncInstances(mesh, state, object) {
  const { instanceMatrix, instanceColor, count } = object;
  if (state.matrix !== instanceMatrix.array) {
    state.matrix = instanceMatrix.array;
    mesh.thinInstanceSetBuffer('matrix', state.matrix, 16, false);
  } else if (state.matrixVersion !== instanceMatrix.version || count > mesh.thinInstanceCount) {
    mesh.thinInstanceCount = count;
    // Streaming batches pack their visible prefix every frame. Keep
    // the allocation stable and transfer only those active transforms.
    if (object.userData.activeInstancePrefix) mesh.thinInstancePartialBufferUpdate('matrix',count,0);
    else mesh.thinInstanceBufferUpdated('matrix');
    if (object.frustumCulled) mesh.thinInstanceRefreshBoundingInfo();
  }
  state.matrixVersion = instanceMatrix.version;
  mesh.thinInstanceCount = count;
  if (instanceColor && (state.color !== instanceColor || state.colorVersion !== instanceColor.version)) {
    const colors = floats(instanceColor, 4, state.colors);
    if (state.colors === colors) mesh.thinInstanceBufferUpdated('instanceColor');
    else mesh.thinInstanceSetBuffer('instanceColor', colors, 4, false);
    state.colors = colors;
    state.color = instanceColor;
    state.colorVersion = instanceColor.version;
  }
}

// These two shaders produce positions directly in world space. The four
// vec4 slots of Babylon's instance stream hold shader parameters instead
// of transforms. The forest streamer already culls pages and crowns.
function syncShaderInstances(mesh, state, source) {
  const { baseHeight, start, end, widthScale, tint, trailProgress } = source.attributes;
  const buffer = baseHeight?.data ?? start;
  if (!buffer || !source.instanceCount) return false;
  const count = Math.min(buffer.count, source.instanceCount);
  const direct = baseHeight && buffer.stride === 16;
  const fresh = direct ? state.matrix !== buffer.array : state.matrix?.length !== buffer.count * 16;
  if (fresh) {
    mesh.doNotSyncBoundingInfo = true;
    mesh.alwaysSelectAsActiveMesh = true;
    state.matrix = direct ? buffer.array : new Float32Array(buffer.count * 16);
  }
  const out = state.matrix;
  if (fresh || state.version !== buffer.version || count > mesh.thinInstanceCount) {
    let first = 0, last = count;
    if (baseHeight) {
      const { array, stride, updateRanges } = buffer;
      if (!fresh && updateRanges.length) {
        first = count; last = 0;
        for (const range of updateRanges) {
          first = Math.min(first, Math.floor(range.start / stride));
          last = Math.max(last, Math.ceil((range.start + range.count) / stride));
        }
      }
      if (!direct) {
        for (let i = first; i < last; i++) {
          for (let j = 0; j < 13; j++) out[i * 16 + j] = array[i * stride + j];
        }
      }
    } else {
      for (let i = 0; i < count; i++) {
        const p = i * 16;
        for (let j = 0; j < 3; j++) {
          out[p + j] = start.array[i * 3 + j];
          out[p + 4 + j] = end.array[i * 3 + j];
        }
        out[p + 3] = widthScale.array[i];
        for (let j = 0; j < 4; j++) out[p + 8 + j] = tint.array[i * 4 + j];
        out[p + 12] = trailProgress.array[i * 2];
        out[p + 13] = trailProgress.array[i * 2 + 1];
      }
    }
    if (fresh) mesh.thinInstanceSetBuffer('matrix', out, 16, false);
    // After the first indirect draw, compute owns the destination. Its
    // direct fallback restores the entire live prefix before rendering.
    else if (!mesh.forestCompacted && last > first) mesh.thinInstancePartialBufferUpdate('matrix', last - first, first);
    state.version = buffer.version;
    buffer.clearUpdateRanges();
  }
  mesh.thinInstanceCount = count;
  return count > 0;
}

export function createGeometryLibrary(scene) {
  // Babylon releases a shared geometry when its last mesh is disposed.
  const meshes = new WeakMap(), shared = new WeakMap();
  const resident = new WeakMap();
  // Forest banks reference the very same template attributes. Each page
  // still owns its index range and its independently updated instance stream.
  const forestStreams = new WeakMap();
  function sync(mesh, object, aircraftRigid=false) {
    const source = object.geometry;
    if (!source?.attributes.position?.count || source.index?.count === 0) return false;
    // An empty view is common for nested terrain rings. Do not upload
    // the full grid or discard a shared index buffer just to draw zero
    // triangles. Pending updates will be consumed on the next real draw.
    if (source.drawRange.count === 0 || (source.isInstancedBufferGeometry && source.instanceCount === 0)) return false;
    if (object.isInstancedMesh && !object.count) return false;
    const rigid = (aircraftRigid || (scene.residentProps && object.residentProp)) && source.drawRange.start === 0 &&
      source.drawRange.count === Infinity && !Array.isArray(object.material);
    const saved = resident.get(mesh);
    if (rigid && saved?.source === source && mesh.geometry === saved.geometry &&
        saved.colors === !!object.material.vertexColors && source.index === saved.index &&
        source.index.version === saved.version && saved.attributes.every(({key, attribute, version}) =>
          source.attributes[key] === attribute && attribute.version === version)) return true;
    if (saved) resident.delete(mesh);
    let state = meshes.get(mesh);
    if (state?.source !== source) {
      const share = !object.isInstancedMesh && !source.isInstancedBufferGeometry && !object.isSkinnedMesh &&
        !object.morphTargetInfluences && !object.isLineLoop;
      mesh.geometry?.releaseForMesh(mesh, true);
      state = share && shared.get(source);
      if (!state || state.geometry.isDisposed()) {
        state = { source, geometry: new Geometry(Geometry.RandomId(), scene), attributes: {} };
        if (source.isInstancedBufferGeometry && source.attributes.baseHeight?.data?.stride === 16 &&
            object.name?.startsWith('Forest ')) state.forestStreams = forestStreams;
        if (share) {
          if (source.attributes.normal && scene.mePass?.foreground.has(object.batchSource ?? object)) packAircraft(state);
          shared.set(source, state);
        }
      }
      state.geometry.applyToMesh(mesh);
      meshes.set(mesh, state);
      // glTF and the local terrain builder both emit CCW triangles.
      // Babylon compensates for negative world determinants at draw time.
      mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    }
    const moved = syncAttributes(state, object);
    const reindexed = syncIndices(state, object);
    if (object.isMesh && !source.attributes.normal && (moved || reindexed)) {
      const positions = state.attributes.position.data;
      const normals = new Float32Array(positions.length);
      VertexData.ComputeNormals(positions, state.indices, normals, { useRightHandedSystem: true });
      state.geometry.setVerticesData('normal', normals, true);
    }
    if (source.attributes.riverSlope && source.attributes.channelWidth && !state.geometry.isVerticesDataPresent('horizonA')) {
      const n = state.vertexCount;
      if (!source.attributes.reachEnd) state.geometry.setVerticesData('reachEnd', new Float32Array(n).fill(1000), false, 1);
      for (const kind of ['horizonA', 'horizonB']) state.geometry.setVerticesData(kind, new Float32Array(n * 4), false, 4);
    }
    mesh.useVertexColors = !!(Array.isArray(object.material) ? object.material.some(m => m?.vertexColors) : object.material?.vertexColors);
    mesh.hasVertexAlpha = mesh.useVertexColors && source.attributes.color?.itemSize === 4;
    if (object.isInstancedMesh) syncInstances(mesh, state, object);
    else if (source.isInstancedBufferGeometry && !syncShaderInstances(mesh, state, source)) return false;
    const drawn = syncRanges(mesh, object);
    if (drawn && rigid && source.index) resident.set(mesh, {
      source, geometry:mesh.geometry, colors:!!object.material.vertexColors,
      index:source.index, version:source.index.version,
      attributes:Object.entries(source.attributes).map(([key, attribute]) => ({key, attribute, version:attribute.version}))
    });
    return drawn;
  }
  return { sync };
}
