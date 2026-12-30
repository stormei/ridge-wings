# M127 — Resident terrain pages

The terrain layer shares immutable layout buffers across resident meshes. The imagery atlas now supports sparse repairs, and static base DEMs join the GPU landscape visibility pass. Use `?terrainpages=0` for the earlier path. Disabling `sceneryIndirect` independently keeps base DEMs on direct draws.

## Geometry and selection

- Permanent DEMs share matching UVs. Regular worker grids can also share colour data. The pool checks array identity or exact float32 bits, stride and length. It stores a separate Babylon vertex view per geometry, counts each geometry once across its camera passes, detaches on version changes and releases the backing buffer after the final owner leaves. Positions, normal fields, shore masks with different colours, biome data and packed indices retain their existing update paths.
- For an admitted static DEM tile the landscape compute pass selects a contiguous span of triangle blocks. Each tile receives extra padding for the maximum horizon jitter cancellation at its farthest extent. Existing limits on batch count, index size and rebuild work fall back to full draws. Reflections and probes retain their own submissions. Mutable rings still use the M120 CPU/WASM visibility and stitching logic. No extra compute dispatch or visibility readback was added.
- `canvas.dataset.terrainPages` reports live backing allocations, bytes, shared views, estimated duplicate attribute bytes avoided and cumulative candidates offered to the selector. Candidates include overflow and direct fallbacks. These counters cannot measure actual GPU memory use or time saved.

## Imagery

Each existing LOD atlas remains a contiguous mipmapped texture. A page corresponds to a 256 × 256 native tile. On a partial fallback or repair the GPU publication uses the same overlap planner as the CPU compositor. It preserves the sharp overlap, refreshes the feathered perimeter and replaces affected pages from the union of old and new parent substitutes. Stationary updates avoid the shift and its scratch allocation. The mip chain is regenerated once. Only a consecutive version with unchanged texture identity, size, fade and orientation qualifies. Previews, incomplete metadata, large edits, missed revisions and unsupported devices retain complete uploads. The existing hidden-upload budget includes every patched pixel.

`canvas.dataset.terrainAtlas` includes `pageUpdates` and `pageReuseBytes` for these sparse repairs. This is incremental atlas publication, with the original ring LOD transitions and physical texture sizes. It does not allocate a new global texture page table.

The Bjorli east/south flight frame, georeferencing, DTM10 and DTM1 sources, coverage, attribution, runway shaping, physical contact elevation and atmospheric relief are unchanged.

## Checks

```sh
node --test tests/m127-terrain-pages.test.mjs tests/m91-terrain.test.mjs tests/terrain-{atlas,cover-shift,stream,tile-loader,clipmap,grid,morph,physics,refinement,visibility,vertices}.test.mjs tests/m2-terrain.test.mjs tests/foundation-terrain.test.mjs
```

74 focused tests passed, including GPU attribute ownership with Babylon NullEngine, a revised UV stream, moving and stationary repairs, vertical orientation, upload limits, seam continuity, missing data, request cancellation, eviction and disposal. The sparse upload tests use a queue fixture. In that fixture a single 256 × 256 page repaired in a 1024 × 1024 atlas with a 36 pixel feather reuses 840,768 texels including the unaffected interior, avoiding 3,363,072 base-level bytes. This synthetic result excludes mip work. The combined M130 WebGPU acceptance run checks live terrain residency separately.
