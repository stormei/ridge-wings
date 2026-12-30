# M134 — Terrain visibility and indirect submission

The reference is [M133](https://github.com/stormei/ridge-wings/commit/026d532f3750677de04d5437e3b3706d4696f61a). Bjorli remains in east/south metres relative to ENLB with local Y referenced to 583 m MSL. DTM10 and Terrarium coverage, terrain contact, atmospheric relief, worker streaming and data attribution are unchanged.

## Selection

The permanent DEM uses the same world XZ hole as the terrain fragment shader. Tile transforms are vertical translations only. When the full bounding box of the current position revision sits strictly inside the hole with an extra two metres on each edge, the renderer skips binding and uploading that tile. A later change of coverage makes it eligible again. Missing or stale boxes keep the draw. The GPU can trim the first and last blocks of partly covered base tiles using the same margin, plus projection jitter padding. The CPU surface remains available for picking.

Moving photo rings retain the original WASM or JavaScript block selection and packing order. A changed main-camera selection or vertex revision invalidates a small table of occupied row bands. Each entry uses the union of the padded grid blocks and the actual first and exclusive last indices of that band, so shoreline gaps and partial rows are preserved. A single indirect command covers the first through last surviving bands. It can retain interior occluded geometry. Neither the lake nor the cube capture consumes that command.

The compute layout retains its 44-float header, including the previous depth projection and viewport. Each batch is now 28 words with the additional clip rectangle. The existing storage slots distinguish instances (step 0), variable-length bands (step 1) and ordinary triangle blocks (step ≥192). A change of format forces a new upload. Band offsets are exact through 2²⁴ indices in float32. Overflow, nonzero main offsets, unsupported compute, cold shaders and exhausted capacity fall back to the original Babylon range. No runtime readback is required.

Use `?terrainpages=0` to bypass this path and M127 buffer sharing. The periodic game canvas `terrainPages` counters include cumulative `covered` early exits and `ringCandidates` handed to the visibility layer. The `sceneryIndirect.rings` value reports packed draws in a sampled dispatch. These counters do not measure saved GPU time.

## Checks

The following focused suite passed 125 tests, including cross-tile seams, missing coverage, queue limits, eviction, cancellation, disposal, clipping, vertex revisions, independent reflection slots and indirect fallback. The WebGPU fixtures require the running Vite server. M134 reads back two consecutive draw commands with different layouts, changes the clip and packed rows, then switches a slot to ordinary indices and back. M125 covers the shared depth path.

```sh
node --test --test-concurrency=3 tests/m134-terrain.test.mjs tests/m124-visibility.test.mjs tests/m125-depth.test.mjs tests/m127-terrain-pages.test.mjs tests/m132-rendering.test.mjs tests/terrain-*.test.mjs tests/m2-*.test.mjs tests/m3-perf-stream.test.mjs tests/m4-cache-tiles.test.mjs tests/m4-transition-coverage.test.mjs tests/m91-terrain.test.mjs tests/m115-terrain.test.mjs
node scripts/m134-webgpu.mjs http://127.0.0.1:4178/
node scripts/m125-webgpu.mjs http://127.0.0.1:4178/
```

Both WebGPU fixtures passed in Chrome. M134 returned the expected commands after the packed → fixed → packed transition. The integrated flight recorded 3–6 indirect terrain rings and 59,744 cumulative covered tile skips by the final sample. See [M140](m140-validation.md) for the measurement window.
