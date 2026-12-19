# M7 terrain upload timing

The [M6 paired runs](m6-validation.md) counted atlas bytes and measured the entire CPU draw. The [opt-in probe](../src/rendering/babylon/terrain-latency.js) separates the synchronous calls from the GPU timeline during [resident atlas updates](../src/rendering/babylon/terrain-atlas.js). First texture creation lies outside this probe.

## Reproduce

```sh
node --test tests/m7-gpu.test.mjs tests/m6-upload.test.mjs tests/terrain-atlas.test.mjs
npm run build -- --outDir tmp/m7-production
node scripts/foundation-benchmark.mjs tmp/m7-production cross-country --atlas-latency
```

The resulting cross-country.json contains sample.atlasLatency. For an interactive flight set the atlaslatency query parameter to 1 and inspect the following in the browser console.

```js
document.querySelector('#game').atlasLatency.snapshot()
```

This returns the last 512 completed samples in completion order. Sort by startMs for request order. The sampler tracks up to eight outstanding updates, skips further samples under backpressure and never waits in the draw loop. The pending, dropped and failed counts indicate outstanding work, saturation and instrumentation failures respectively. Failed or unavailable spans can be null. The timestampQuery flag records a feature on the current WebGPU device. Check the positive samples in each column separately before reporting timings.

## Interpretation

Each row records performance.now() at the start of the sample, engine frameId, source version and width, incoming base-level RGBA8 bytes and whether it was a speculative hidden update. Staging allocation precedes this timing boundary. Frame IDs and texture version numbers are local counters, so use startMs to align with animation timestamps from the same page.

| Field | Boundary and unit |
|---|---|
| shiftCpuMs | CPU encoding and submission of the retained-region copies in ms, including the second marker |
| stripsCpuMs | CPU time in exposed-strip queue writes in ms |
| mipCpuMs | CPU time asking Babylon to encode mip generation in ms |
| fullCpuMs | CPU time in Babylon updateDynamicTexture for a complete replacement in ms |
| shiftGpuMs | Device timestamp difference around the staging copies in ms |
| stripsGpuMs | Device timeline between the post-shift marker and a pass following the strip writes, in ms |
| mipGpuMs | Device timestamp difference around Babylon mip passes in ms |
| queueMs | Wall delay from registering onSubmittedWorkDone until its callback in ms |

Copy commands lack pass descriptors, so the probe uses one-workgroup compute dispatches with timestamp writes. Empty passes returned all zero timestamps in the initial Chrome test. The device timestamps appear as decimal strings in timestampsNs in shift start, shift end, strip completion, mip start and mip end order. Without isolated mip generation only three entries are present. The timing field distinguishes zero, equal, decreasing and read results from unsupported, unread and full cases. It converts **positive** nanosecond deltas to milliseconds. Equal timestamps can arise with limited precision. Decreasing or equal values are discarded. A strip interval crosses queue boundaries and may include CPU submission gaps, synchronization and marker overhead. The queue completion delay includes earlier work and callback scheduling. It excludes any unsubmitted commands, including deferred frame passes. These intervals overlap and cannot be summed into frame time.

On Babylon 9.40.0 the usual mip call uses the renderer's deferred command encoder. Only the timestamp diagnostic uses the engine's internal _generateMipmaps with a dedicated encoder and separate submission, followed by a query resolve. Check this dependency on engine upgrades. Without timestamps the ordinary mip path is used. Full replacements record CPU and queue delay only. The opt-in instrumentation changes command ordering, adds passes, readbacks and allocations, and can perturb pacing. Keep timestamp runs out of production FPS comparisons. With the flag absent the atlas creates no sampler and requests no additional GPU resources or callbacks.
