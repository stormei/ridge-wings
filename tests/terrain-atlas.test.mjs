import test from 'node:test';
import assert from 'node:assert/strict';
import {createTerrainAtlas, retainedRegion} from '../src/rendering/babylon/terrain-atlas.js';
import {imageryFeatherWidth} from '../src/scenery/terrain/terrain-imagery-feather.js';
import {planCoverShift} from '../src/scenery/terrain/terrain-cover-shift.js';

test('Bjorli ring retains the overlap minus both feathered edges', () => {
  const from = {x:40, y:70, fade:.035};
  const to = {...from, x:42};
  assert.deepEqual(retainedRegion(2048, from, to),
    {x:72, y:0, width:1392, height:2048, dx:512, dy:0});
  assert.deepEqual(retainedRegion(2048, to, from),
    {x:584, y:0, width:1392, height:2048, dx:-512, dy:0});
  for (const change of [{allDirty:true}, {x:48}, {x:40}, {fade:.024}]) {
    assert.equal(retainedRegion(2048, from, {...to, ...change}), null);
  }
});

// Emulate texture copies in issue order. Each texel records the absolute
// map pixel and a border value which changes when a feather moves over it.
const side = 1024;
function mosaic({x, y, fade}, flipY, side) {
  const data = new Uint32Array(side * side);
  const edge = imageryFeatherWidth(side, fade);
  for (let j = 0; j < side; j++) {
    const row = flipY ? side - j - 1 : j;
    for (let i = 0; i < side; i++) {
      const border = Math.min(i, j, side - 1 - i, side - 1 - j, edge);
      data[row * side + i] = ((j + y * 256) << 12) + i + x * 256 + (border << 24);
    }
  }
  return {data, width:side, height:side};
}
function copy({texture:src, origin:[x, y, z=0]}, {texture:dst, origin:[u, v, w=0]}, [width, height], flipY=false) {
  assert.notEqual(src, dst);
  assert.ok(x >= 0 && y >= 0 && x + width <= src.width && y + height <= src.height);
  assert.ok(u >= 0 && v >= 0 && u + width <= dst.width && v + height <= dst.height);
  for (let i = 0; i < height; i++) {
    const a = x + (z * src.height + y + (flipY ? height - 1 - i : i)) * src.width;
    const b = u + (w * dst.height + v + i) * dst.width;
    dst.data.set(src.data.subarray(a, a + width), b);
  }
}
function fixture(flipY, flow=false) {
  const side = flow ? 2048 : 1024;
  const dataset = {};
  const calls = {created:0, destroyed:0, mips:0, submits:0, full:0, crops:0};
  const device = {
    createTexture({format, size:[width, height, layers]}) {
      calls.created++;
      return {format, width, height, data:new Uint32Array(width * height * layers), destroy(){calls.destroyed++;}};
    },
    createCommandEncoder() {
      return {copyTextureToTexture:copy, finish(){}};
    },
    queue:{
      submit(){calls.submits++;},
      copyExternalImageToTexture({source:texture, origin, flipY}, dst, size) {
        copy({texture, origin}, dst, size, flipY);
        calls.crops++;
      },
    },
  };
  const engine = {
    _device:device,
    getRenderingCanvas:()=>({dataset}),
    generateMipmaps:()=>calls.mips++,
    updateDynamicTexture(internal, image, flip) {
      copy({texture:image, origin:[0,0]}, {texture:internal._hardwareTexture.underlyingResource, origin:[0,0]},
        [side, side], flip);
      calls.full++;
    },
  };
  const terrain = createTerrainAtlas(engine, true, flow);
  const start = {x:5, y:4, fade:.035};
  const gpu = {...mosaic(start, flipY, side), format:'rgba8unorm-srgb', usage:3};
  const internal = {_hardwareTexture:{underlyingResource:gpu}, generateMipMaps:true};
  const entry = {texture:{getInternalTexture:()=>internal}};
  const source = {flipY, image:mosaic(start, false, side), version:1, userData:{terrainAtlas:start}};
  terrain.record(entry, source);
  function move(dx, dy, allDirty=false, beforeCommit) {
    const prev = source.userData.terrainAtlas;
    const next = {x:prev.x+dx, y:prev.y+dy, fade:prev.fade, allDirty};
    const image = mosaic(next, false, side);
    if (beforeCommit) {
      const plan = planCoverShift({startX:prev.x,startY:prev.y,count:8,fade:prev.fade},next.x,next.y);
      beforeCommit(image, {...plan,display:source.image});
    }
    source.userData.terrainAtlas = next;
    source.image = image;
    source.version++;
    terrain.update(entry, source);
    const expected = mosaic(next, flipY, side);
    assert.equal(Buffer.compare(Buffer.from(expected.data.buffer), Buffer.from(gpu.data.buffer)), 0);
    assert.equal(entry.version, source.version);
    assert.equal(entry.image, source.image);
    return JSON.parse(dataset.terrainAtlas);
  }
  return {move, source, terrain, device, calls, internal, gpu, engine};
}

for (const flip of [true,false]) test('worker strips transfer directly with full canvas fallback, flipY='+flip,()=>{
  const {move,terrain}=fixture(flip,true);
  const stats=move(-2,2,false,(image,plan)=>{
    const strips=plan.patches.map(({x,y,width,height})=>{
      const feather={width,height,data:new Uint32Array(width*height)};
      copy({texture:image,origin:[x,y]},{texture:feather,origin:[0,0]},[width,height],false);
      return {x,y,feather};
    });
    strips[0].x++;
    terrain.stage(image,plan,strips);
    for (const part of strips) part.feather.data.fill(0);
  });
  assert.equal(stats.committed,1);
  assert.ok(stats.bitmapBytes>0 && stats.bitmapBytes<stats.stagedBytes);
  assert.equal(stats.stageFailures,0);
});

for (const flip of [true,false]) test('early transfer leaves the live ring intact until publication, flipY='+flip,()=>{
  const {move,terrain,gpu,calls}=fixture(flip,true);
  let stats;
  for(const [dx,dy] of [[2,0],[0,-2],[-2,2],[2,-2]]){
    const old=Buffer.from(gpu.data.buffer);
    const snapshot=Buffer.from(old);
    const before=calls.crops;
    stats=move(dx,dy,false,(image,plan)=>{
      terrain.stage(image,plan);
      assert.equal(Buffer.compare(snapshot,old),0);
      assert.equal(calls.crops-before,plan.patches.length);
    });
    assert.equal(calls.crops-before,dx&&dy?4:2);
    assert.equal(stats.flowBytes,16*1024**2);
    assert.equal(stats.stagingBytes,0);
  }
  assert.equal(stats.committed,4);
  assert.equal(stats.staged,4);
  assert.equal(stats.stagedBytes,stats.uploadedBytes-16*1024**2);
  assert.equal(stats.externalBytes,stats.uploadedBytes);
  assert.equal(stats.shiftCopies,8);
  assert.equal(calls.mips,4);
  assert.equal(calls.created,1);
  terrain.dispose();
  assert.equal(calls.destroyed,1);
});

test('earlier cancelled transfers, lost devices and failed staging revert to normal ring uploads',()=>{
  const {move,terrain,calls,engine,device}=fixture(true,true);
  let stats=move(2,0,false,(image,plan)=>{
    terrain.stage({...image,data:new Uint32Array(image.data.length)},plan);
  });
  assert.equal(stats.committed,0);
  assert.equal(stats.partial,1);
  stats=move(0,2,false,(image,plan)=>{
    terrain.stage(image,plan);
    engine._device={...device};
  });
  assert.equal(stats.committed,0);
  assert.equal(stats.flowBytes,0);
  const external=device.queue.copyExternalImageToTexture;
  stats=move(2,0,false,(image,plan)=>{
    device.queue.copyExternalImageToTexture=()=>{throw Error('Blocked transfer');};
    terrain.stage(image,plan);
    device.queue.copyExternalImageToTexture=external;
  });
  assert.equal(stats.stageFailures,1);
  assert.equal(stats.partial,3);
  assert.equal(stats.flowBytes,0);
  stats=move(-2,0,true,terrain.stage);
  assert.equal(stats.full,2);
  assert.equal(stats.committed,0);
  assert.equal(stats.externalBytes,stats.uploadedBytes+stats.stagedBytes);
  terrain.dispose();
  assert.equal(calls.created,calls.destroyed);
});

for (const flip of [true, false]) test('atlas matches full uploads across all turn directions, flipY=' + flip, () => {
  const {move, source, terrain, calls, internal} = fixture(flip);
  let stats;
  for (const [dx, dy] of [[1,0], [0,-1], [-1,0], [0,1], [1,1], [-1,-1], [-2,1], [2,-1]]) {
    stats = move(dx, dy);
    assert.equal(internal._dynamicTextureSource, source.image);
  }
  assert.equal(stats.partial, 8);
  assert.equal(stats.full, 1);
  assert.equal(stats.fallbacks, 0);
  assert.equal(stats.stagingBytes, 6 * 1024 * 1024);
  assert.equal(stats.uploadedBytes + stats.reusedBytes, 9 * side * side * 4);
  assert.deepEqual(calls, {created:1, destroyed:0, mips:8, submits:8, full:0, crops:24});
  terrain.dispose();
  assert.equal(calls.destroyed, 1);
});

test('missed revisions, large moves, changed interiors and unavailable crop APIs keep complete coverage', () => {
  const {move, source, terrain, calls, device} = fixture(true);
  source.version++;
  move(1, 0);
  move(6, 0);
  move(-1, 0, true);
  move(-1, 1);
  assert.equal(calls.full, 4);
  device.queue.copyExternalImageToTexture = () => { throw new TypeError('No external crops'); };
  assert.equal(move(1, 0).fallbacks, 1);
  assert.equal(move(0, 1).full, 7);
  assert.equal(calls.full, 6);
  assert.equal(calls.submits, 1);
  terrain.dispose();
});
