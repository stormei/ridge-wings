import {TextureUsage} from '@babylonjs/core/Engines/WebGPU/webgpuConstants.js';
import {imageryFeatherWidth} from '../../scenery/terrain/terrain-imagery-feather.js';

const tile = 256, maxSide = 12 * tile, batchRows = 2 * tile;
const copyFlags = TextureUsage.CopySrc | TextureUsage.CopyDst;

// In canvas coordinates, the pixel (x,y) was at (x+dx,y+dy). At each
// shifted edge the feather blends different pixels in the new mosaic, so
// both the old and new border need to come from the newly feathered image.
export function retainedRegion(size, previous, next) {
  if (size > maxSide || size % tile || previous.allDirty || next.allDirty ||
      !Number.isFinite(next.fade) || previous.fade !== next.fade) return null;
  const dx = (next.x - previous.x) * tile, dy = (next.y - previous.y) * tile;
  if ((!dx && !dy) || !Number.isInteger(dx) || !Number.isInteger(dy)) return null;
  const edge = imageryFeatherWidth(size, next.fade);
  const x = dx ? Math.max(0, -dx) + edge : 0;
  const y = dy ? Math.max(0, -dy) + edge : 0;
  const width = dx ? size - Math.abs(dx) - 2 * edge : size;
  const height = dy ? size - Math.abs(dy) - 2 * edge : size;
  if (width <= 0 || height <= 0) return null;
  return {x, y, width, height, dx, dy};
}

// WebGPU disallows copies within a single texture subresource. Stage two
// tile rows as one contiguous band. Read the full band before writing it.
// Walk from the edge vacated first so no write overwrites a later read.
function shiftAtlas(device, staging, texture, source, flipY, region) {
  const {x, y, width, height, dx, dy} = region;
  const toGpuY = (row, count) => flipY ? source.height - row - count : row;
  const encoder = device.createCommandEncoder({label:'Terrain atlas shift'});
  const tmp = {texture:staging, origin:[0, 0]};
  for (let offset = 0; offset < height; offset += batchRows) {
    const count = Math.min(batchRows, height - offset);
    const row = y + (dy < 0 ? height - offset - count : offset);
    const src = {texture, origin:[x + dx, toGpuY(row + dy, count)]};
    const dst = {texture, origin:[x, toGpuY(row, count)]};
    const size = [width, count];
    encoder.copyTextureToTexture(src, tmp, size);
    encoder.copyTextureToTexture(tmp, dst, size);
  }
  // Submit before writing the exposed strips. Queue writes run ahead of
  // pending Babylon encoders, including the one that will regenerate mips.
  device.queue.submit([encoder.finish()]);
  function strip(left, top, w, h) {
    if (!w || !h) return;
    device.queue.copyExternalImageToTexture(
      {source, origin:[left, top], flipY},
      {texture, origin:[left, toGpuY(top, h)]}, [w, h]
    );
  }
  strip(0, 0, source.width, y);
  strip(0, y + height, source.width, source.height - y - height);
  strip(0, y, x, height);
  strip(x + width, y, source.width - x - width, height);
}

// Keep the sampled 2D atlas, its sRGB view and all its Babylon bindings
// intact. Every ring shares the same 6 MiB scratch texture. Only allocated on
// the first shift. Counters measure base-level incoming texels, not GPU time.
export function createTerrainAtlas(engine, enabled = new URLSearchParams(globalThis.location?.search).get('terrainatlas') !== '0') {
  const stats = {full:0, partial:0, uploadedBytes:0, reusedBytes:0, stagingBytes:0, shiftCopies:0, hidden:0, fallbacks:0,
    created:0, released:0, liveAtlases:0, atlasBytes:0, peakAtlasBytes:0};
  // Same lifetime as the material library entries. Never retain a prior
  // canvas. The source always points to the latest committed ring.
  const residents = new Map();
  let device, staging;
  function publish() {
    const data = engine.getRenderingCanvas()?.dataset;
    if (data) data.terrainAtlas = JSON.stringify(stats);
  }
  function releaseStaging() {
    staging?.destroy();
    staging = device = null;
    stats.stagingBytes = 0;
  }
  function release(entry) {
    if (!entry.atlas) return;
    residents.delete(entry);
    stats.atlasBytes -= entry.atlas.bytes;
    stats.liveAtlases--;
    stats.released++;
    entry.atlas = null;
    publish();
  }
  function record(entry, source, reused = 0) {
    const {image, version, flipY} = source;
    entry.image = image;
    entry.version = version;
    // Count base-level RGBA8 texels per resident texture, including focus
    // patches. A new image in an existing GPU texture is not a new atlas.
    const bytes = image.width * image.height * 4;
    if (!entry.atlas) {
      if (enabled) residents.set(entry, source);
      stats.created++;
      stats.liveAtlases++;
      stats.atlasBytes += bytes;
      stats.peakAtlasBytes = Math.max(stats.peakAtlasBytes, stats.atlasBytes);
    }
    entry.atlas = {...source.userData.terrainAtlas, flipY, bytes,
      resource:entry.texture.getInternalTexture()._hardwareTexture?.underlyingResource};
    if (reused) stats.partial++;
    else stats.full++;
    stats.uploadedBytes += (image.width * image.height - reused) * 4;
    stats.reusedBytes += reused * 4;
    publish();
  }
  function update(entry, source) {
    const {image, flipY} = source, old = entry.atlas;
    const internal = entry.texture.getInternalTexture();
    const gpu = internal._hardwareTexture?.underlyingResource;
    // A missed revision may have repaired previously missing tiles, and a
    // restored device may hold an empty atlas. Use one complete upload then.
    if (staging && device !== engine._device) releaseStaging();
    const region = enabled && image.width === image.height && source.version === entry.version + 1 &&
      old.flipY === flipY && old.resource === gpu && gpu && (gpu.usage & copyFlags) === copyFlags &&
      engine._device?.queue.copyExternalImageToTexture && engine.generateMipmaps &&
      retainedRegion(image.width, old, source.userData.terrainAtlas);
    if (region) {
      try {
        if (!staging || staging.format !== gpu.format) {
          releaseStaging();
          device = engine._device;
          staging = device.createTexture({label:'Terrain row staging', format:gpu.format,
            size:[maxSide, batchRows, 1], usage:copyFlags});
          stats.stagingBytes = maxSide * batchRows * 4;
        }
        shiftAtlas(device, staging, gpu, image, flipY, region);
        stats.shiftCopies += 2 * Math.ceil(region.height / batchRows);
        if (internal.generateMipMaps) engine.generateMipmaps(internal);
        internal._dynamicTextureSource = image;
        record(entry, source, region.width * region.height);
        return;
      } catch {
        // Some hosts restrict cropped external image copies. Overwrite even
        // a partly shifted atlas before rendering and use full uploads later.
        stats.fallbacks++;
        enabled = false;
        releaseStaging();
      }
    }
    engine.updateDynamicTexture(internal, image, flipY);
    record(entry, source);
  }
  // A ring may be behind the viewer when its worker finishes. If this
  // reservation was not used during visible sync, spend it on one such
  // atlas now. Otherwise several updates can land on an outdoor probe.
  function prepareHidden(before) {
    if (!enabled || before !== stats.full + stats.partial) return false;
    for (const [entry, source] of residents) {
      if (!source.userData.terrainAtlas || source.version === entry.version ||
          source.image?.width !== entry.width || source.image?.height !== entry.height) continue;
      stats.hidden++;
      update(entry, source);
      return true;
    }
    return false;
  }
  return {record, update, release, prepareHidden, get revision() { return stats.full + stats.partial; },
    dispose() { residents.clear(); releaseStaging(); publish(); }};
}
