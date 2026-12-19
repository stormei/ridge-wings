# M8 terrain synchronization

The Bjorli terrain worker already computes the local bounding box from the final stitched float32 positions. On publication the terrain morpher records the position attribute version alongside the box. A subsequent synchronous morph advances that version and invalidates the shortcut.

The Babylon bridge now uses this box when updating an existing, compacted, streamed terrain grid. It updates the shared geometry extent for later attachments and restores the whole grid bounds for both the main camera and outdoor probe. A compacted draw can cover a small subset of the grid. Allowing Babylon to refresh each subset independently previously narrowed the parent bounds because a submesh can share its parent's bounding info.

The first upload, attribute replacements, missing or invalid boxes, changed versions without a new box and biased geometry use the existing Babylon bounds path. Hidden revisions still force a full buffer update. Both whole and partial position writes still clear the point cache. The change assumes the current untransformed terrain grids and Babylon 9.40.0's internal `_extend` and `_updateBoundingInfo` behavior. Recheck these on engine upgrades. It leaves terrain triangles, draw ranges, material updates, buffer lifetimes and aircraft data unchanged.

## Verification

```sh
node --test tests/m8-sync.test.mjs tests/babylon-*.test.mjs tests/terrain-vertices.test.mjs tests/terrain-morph.test.mjs
node scripts/foundation-benchmark.mjs "$BUILD" cross-country --sync-profile
node scripts/foundation-benchmark.mjs "$BUILD" cross-country --sync-profile --warm
```

The focused tests cover version invalidation, both views, late mesh attachment, profile capacity and disposal. For the browser use a separate diagnostic build with the probe enabled on each side of a change. Keep these measurements separate from the [normal frame comparison](m8-comparison.md).

`?syncprofile=1` adds `canvas.syncProfile.snapshot()`. The benchmark saves its output under `sample.syncProfile`. Totals cover all completed stage calls from initialization. The last 512 individual calls lasting at least 1 ms carry frame, start time, duration, object name, terrain flag, vertex count and position version. The discarded counter reports overwritten rows. Disposal removes the API. The probe keeps no object references.

Times are CPU wall intervals and include interruptions. The probe stage includes cube index selection, synchronization, transform and registration. The main view separates compacting from geometry synchronization. Visibility calls that exit before the first mark and traversal overhead are outside these totals. Instrumentation reads the clock repeatedly for every synchronized object and may change frame pacing. A slow call alone cannot establish a GPU stall or explain every 20–36 ms frame observed in M7.
