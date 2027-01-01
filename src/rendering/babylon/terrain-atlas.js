import {terrainPagesEnabled} from './terrain-pages.js';
import {planCoverShift} from '../../scenery/terrain/terrain-cover-shift.js';
import {createTerrainLatency} from './terrain-latency.js';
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

// Parent substitutes invalidate their own virtual page, plus the filtered
// border. Share the CPU compositor's bounded patch planner, including for a
// stationary repair. Neither previews nor legacy incomplete maps qualify.
export function terrainPagePlan(size,previous,next){
  if(size>maxSide||size%tile||previous.fade!==next.fade)return null;
  if(!previous.allDirty&&!next.allDirty)return null;
  if(!Array.isArray(previous.missing)||!Array.isArray(next.missing)||
     (previous.allDirty&&!previous.missing.length)||(next.allDirty&&!next.missing.length))return null;
  const fallbackKeys=new Set([...previous.missing,...next.missing]);
  const plan=planCoverShift({startX:previous.x,startY:previous.y,fade:previous.fade,count:size/tile,
    fallbackKeys,fallbackTiles:fallbackKeys.size},next.x,next.y);
  if(!plan?.patches)return null;
  const uploaded=plan.patches.reduce((sum,p)=>sum+p.width*p.height,0);
  return {...plan.keep,patches:plan.patches,reused:size*size-uploaded};
}

// WebGPU disallows copies within a single texture subresource. Stage two
// tile rows as one contiguous band. Read the full band before writing it.
// Walk from the edge vacated first so no write overwrites a later read.
function shiftAtlas(device, staging, texture, source, flipY, region, sample, traffic) {
  const {x, y, width, height, dx, dy} = region;
  const toGpuY = (row, count) => flipY ? source.height - row - count : row;
  if(dx||dy||sample){
    const encoder = device.createCommandEncoder({label:'Terrain atlas shift'});
    sample?.shift(encoder);
    const tmp = {texture:staging, origin:[0, 0]};
    for (let offset = 0; (dx||dy) && offset < height; offset += batchRows) {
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
    sample?.shifted(encoder);
    device.queue.submit([encoder.finish()]);
    sample?.submitted();
  }
  function strip(left, top, w, h) {
    if (!w || !h) return;
    device.queue.copyExternalImageToTexture(
      {source, origin:[left, top], flipY},
      {texture, origin:[left, toGpuY(top, h)]}, [w, h]
    );
    if (traffic) traffic.externalBytes += w * h * 4;
  }
  if(region.patches){
    for(const patch of region.patches)strip(patch.x,patch.y,patch.width,patch.height);
  }else{
    strip(0, 0, source.width, y);
    strip(0, y + height, source.width, source.height - y - height);
    strip(0, y, x, height);
    strip(x + width, y, source.width - x - width, height);
  }
  sample?.stripsDone();
}

// Keep the sampled 2D atlas, its sRGB view and all its Babylon bindings
// intact. Every ring shares the same 6 MiB scratch texture. Only allocated on
// the first shift. Counters measure base-level incoming texels, not GPU time.
export function createTerrainAtlas(engine, enabled = new URLSearchParams(globalThis.location?.search).get('terrainatlas') !== '0',
  flow = new URLSearchParams(globalThis.location?.search).get('terrainFlow') === '1') {
  const latency = createTerrainLatency(engine), pages=terrainPagesEnabled();
  const stats = {pageUpdates:0,pageReuseBytes:0,full:0, partial:0, uploadedBytes:0, reusedBytes:0, stagingBytes:0, shiftCopies:0, hidden:0, fallbacks:0,
    created:0, released:0, liveAtlases:0, atlasBytes:0, peakAtlasBytes:0};
  // Same lifetime as the material library entries. Never retain a prior
  // canvas. The source always points to the latest committed ring.
  const residents = new Map();
  let device, staging;
  // Stage one common 8 × 8 moving ring while the stitching worker prepares
  // the mesh. A single 16 MiB texture is shared across rings. Preserve the
  // original latency-marker path so it still measures the complete shift.
  const early = flow && enabled && !latency;
  const side = 8 * tile;
  let preview, previewDevice, ticket, disposed = false;
  // uploadedBytes records logical publication. externalBytes instead tracks
  // base texels sent to the device, including superseded staging writes.
  if (early) Object.assign(stats, {flowBytes:0, staged:0, stagedBytes:0, bitmapBytes:0, externalBytes:0, committed:0, stageFailures:0});
  function releasePreview() {
    preview?.destroy();
    preview = previewDevice = ticket = null;
    if (early) stats.flowBytes = 0;
  }
  function stage(image, {display, keep, patches, repairs}, strips) {
    if (disposed || !enabled || !keep || repairs || image.width !== side || image.height !== side) return;
    const nextDevice = engine._device;
    if (previewDevice && previewDevice !== nextDevice) releasePreview();
    if (!nextDevice?.queue.copyExternalImageToTexture || !engine.generateMipmaps) return;
    for (const [entry, source] of residents) {
      if (entry.image !== display || source.version !== entry.version || entry.atlas.allDirty) continue;
      const {resource, flipY} = entry.atlas;
      if (!resource || (resource.usage & copyFlags) !== copyFlags ||
          resource !== entry.texture.getInternalTexture()._hardwareTexture?.underlyingResource) return;
      const {x,y,width,height,dx,dy} = keep;
      if (!dx && !dy) return;
      // Do not mutate the visible atlas. Read the old interior exactly once,
      // then transfer only the feathered strips to the unpublished texture.
      const row = (top, h) => flipY ? side - top - h : top;
      ticket = null;
      try {
        if (preview && preview.format !== resource.format) releasePreview();
        if (!preview) {
          previewDevice = nextDevice;
          preview = nextDevice.createTexture({label:'Terrain incoming ring', format:resource.format,
            size:[side,side,1], usage:copyFlags | TextureUsage.RenderAttachment});
          stats.flowBytes = side * side * 4;
        }
        const encoder = nextDevice.createCommandEncoder({label:'Terrain stage overlap'});
        encoder.copyTextureToTexture({texture:resource,origin:[x+dx,row(y+dy,height)]},
          {texture:preview,origin:[x,row(y,height)]}, [width,height]);
        nextDevice.queue.submit([encoder.finish()]);
        for (let i=0; i<patches.length; i++) {
          const {x,y,width,height} = patches[i];
          // Take the worker's feathered strip before compose closes it.
          // Cropping the full display canvas can flush its pending 2D work.
          const part = strips?.[i];
          const direct = part?.x===x && part.y===y &&
            part.feather?.width===width && part.feather.height===height;
          const src = direct ? {source:part.feather,origin:[0,0],flipY} : {source:image,origin:[x,y],flipY};
          nextDevice.queue.copyExternalImageToTexture(src,
            {texture:preview,origin:[x,row(y,height)]}, [width,height]);
          if (direct) stats.bitmapBytes += width * height * 4;
          stats.stagedBytes += width * height * 4;
          stats.externalBytes += width * height * 4;
        }
        // Do not keep an abandoned canvas alive through a cancelled request.
        ticket = {previous:entry.atlas, image:new WeakSet([image]), keep};
        stats.staged++;
      } catch {
        stats.stageFailures++;
        releasePreview();
      }
      publish();
      return;
    }
  }
  function commitPreview(entry, image, region) {
    if (!ticket || ticket.previous !== entry.atlas) return false;
    const staged = ticket;
    ticket = null;
    if (region.patches || !staged.image.has(image) ||
        !['x','y','width','height','dx','dy'].every(k => region[k] === staged.keep[k])) return false;
    // Queue order covers the earlier external writes without waiting for the
    // GPU on the CPU. Keep the existing Babylon bindings and mip generator.
    const encoder = previewDevice.createCommandEncoder({label:'Terrain commit ring'});
    encoder.copyTextureToTexture({texture:preview,origin:[0,0]},
      {texture:entry.atlas.resource,origin:[0,0]}, [side,side]);
    previewDevice.queue.submit([encoder.finish()]);
    stats.committed++;
    return true;
  }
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
    if (ticket?.previous === entry.atlas) ticket = null;
    residents.delete(entry);
    stats.atlasBytes -= entry.atlas.bytes;
    stats.liveAtlases--;
    stats.released++;
    entry.atlas = null;
    publish();
  }
  function record(entry, source, reused = 0) {
    if (ticket && ticket.previous === entry.atlas) ticket = null;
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
    else {
      stats.full++;
      if (early) stats.externalBytes += bytes;
    }
    stats.uploadedBytes += (image.width * image.height - reused) * 4;
    stats.reusedBytes += reused * 4;
    publish();
  }
  function partialRegion(entry, source, gpu) {
    const {image, flipY} = source, old = entry.atlas;
    return enabled && image.width === image.height && source.version === entry.version + 1 &&
      old.flipY === flipY && old.resource === gpu && gpu && (gpu.usage & copyFlags) === copyFlags &&
      engine._device?.queue.copyExternalImageToTexture && engine.generateMipmaps &&
      (retainedRegion(image.width, old, source.userData.terrainAtlas) ||
       (pages && terrainPagePlan(image.width, old, source.userData.terrainAtlas)));
  }
  function update(entry, source, hidden = false) {
    const {image, flipY} = source;
    const internal = entry.texture.getInternalTexture();
    const gpu = internal._hardwareTexture?.underlyingResource;
    // A missed revision may have repaired previously missing tiles, and a
    // restored device may hold an empty atlas. Use one complete upload then.
    if (staging && device !== engine._device) releaseStaging();
    if (previewDevice && previewDevice !== engine._device) releasePreview();
    const region = partialRegion(entry, source, gpu);
    if (region) {
      let sample;
      try {
        const moving=region.dx||region.dy;
        const prepared = early && commitPreview(entry, image, region);
        if (!prepared && moving && (!staging || staging.format !== gpu.format)) {
          releaseStaging();
          device = engine._device;
          staging = device.createTexture({label:'Terrain row staging', format:gpu.format,
            size:[maxSide, batchRows, 1], usage:copyFlags});
          stats.stagingBytes = maxSide * batchRows * 4;
        }
        sample = latency?.begin(source, region, hidden);
        if (prepared) stats.shiftCopies += 2;
        else {
          shiftAtlas(engine._device, staging, gpu, image, flipY, region, sample, early && stats);
          if(moving)stats.shiftCopies += 2 * Math.ceil(region.height / batchRows);
        }
        if (internal.generateMipMaps) {
          if (sample) sample.mips(internal);
          else engine.generateMipmaps(internal);
        }
        sample?.finish();
        internal._dynamicTextureSource = image;
        if(region.patches){
          stats.pageUpdates++;
          stats.pageReuseBytes+=region.reused*4;
        }
        record(entry, source, region.reused ?? region.width * region.height);
        return;
      } catch {
        sample?.cancel();
        // Some hosts restrict cropped external image copies. Overwrite even
        // a partly shifted atlas before rendering and use full uploads later.
        stats.fallbacks++;
        enabled = false;
        releaseStaging();
        releasePreview();
      }
    }
    const full = latency?.begin(source, null, hidden);
    try { engine.updateDynamicTexture(internal, image, flipY); }
    finally { full?.finish(); }
    record(entry, source);
  }
  // A ring may be behind the viewer when its worker finishes. If this
  // reservation was not used during visible sync, spend it on one such
  // atlas now. Otherwise several updates can land on an outdoor probe.
  // A material lookup consumes a speculative upload even if it was
  // already current. The allowance belongs to the resident, not the source.
  function consume(entry) {
    entry.atlas.preparedBytes = 0;
  }
  function prepareHidden(before, limit = Infinity) {
    if (!enabled || !(limit > 0) || before !== stats.full + stats.partial) return false;
    for (const [entry, source] of residents) {
      if (!source.userData.terrainAtlas || source.version === entry.version ||
          source.image?.width !== entry.width || source.image?.height !== entry.height) continue;
      let prepared = 0;
      if (limit !== Infinity) {
        // Never speculate on full replacements, repairs or missed versions.
        const gpu = entry.texture.getInternalTexture()._hardwareTexture?.underlyingResource;
        const region = partialRegion(entry, source, gpu);
        if (!region) continue;
        // Keep cheap contiguous shifts eligible. Limit their cumulative
        // speculative cost to one base image between material lookups.
        const incoming = entry.atlas.bytes - 4 * (region.reused ?? region.width * region.height);
        prepared = (entry.atlas.preparedBytes || 0) + incoming;
        if (incoming > limit || prepared > entry.atlas.bytes) continue;
      }
      stats.hidden++;
      update(entry, source, true);
      entry.atlas.preparedBytes = prepared;
      return true;
    }
    return false;
  }
  return {record, update, release, consume, prepareHidden, stage:early ? stage : undefined, get revision() { return stats.full + stats.partial; },
    dispose() { disposed = true; latency?.dispose(); residents.clear(); releasePreview(); releaseStaging(); publish(); }};
}
