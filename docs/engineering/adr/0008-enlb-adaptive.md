# ADR 0008 · Adaptive terrain triangles in the ENLB near ring

**Experimental · 31 December 2026 · Terrain and rendering** · [Previous decision](0007-enlb-mesh.md) · [Research](../research/TERRAIN_RENDERING.md) · [Evidence](../terrain-engine-2-adaptive.md)

## Problem and alternatives

The M2 grid spans about 570 m. Its 448 × 448 cells submit up to 401,408 triangles before culling, including flat graded surfaces. The previous paired control showed a 2.12 FPS mean loss with the combined M2 changes. It did not isolate geometry cost.

Keeping the dense mesh preserves every triangle and remains the control. Reducing the grid size globally would also coarsen the bank, transitions and drainage lips. Moving the whole process onto the GPU would need a duplicate elevation query implementation or readback for placement and editor picking. View-dependent splits could save more at long range but require continuous mesh management, new visibility contracts and a strategy against popping during camera changes.

## Decision

Keep the 448 grid as the authoritative input to stitching, bounds, material codes, slope normals and flight contact sampling. Select render indices in the existing morph worker after displacement. Publish the geometry, adaptive lookup, error statistics and visibility offsets atomically. Use the same code for worker failure and synchronous restitching. The default simulator remains unchanged. The experiment runs on complete opaque ENLB near grids that overlap the 1 km square with M2 enabled. The adaptive index selection extends to the moving ring's edges, including any part of that ring outside the square. The new material treatment fades to zero over the last 35 m inside the square.

- [Adaptive grid](../../../src/scenery/terrain/terrain-adaptive.js) keeps the outer two cells dense and chooses compatible shared midpoints on two-cell patches. Keep intermediate vertices above 6 cm vertical error and tighten the side test to 1.7 cm across steep steps. Check where changed diagonals intersect the source grid. Recover the original split and propagate edge requests to neighbours where necessary. Coalesce four eligible patches over near-planar ground, reserving half the tolerance for neighbouring midpoints. Six centimetres is a chosen visual tolerance against the dense mesh, independent of DEM accuracy.
- Keep every triangle inside its original 32-cell visibility block. Row offsets follow the minimum triangle coordinates. A topology change invalidates main, mirror and cube visibility caches even when the frustum is unchanged. Reuse the three fixed-capacity ranges and restore the full CPU index after each selection. Precomputed full-grid bounds conservatively enclose the simplified surface.
- Visual drape queries interpolate the same triangle template as the renderer. Instance tilt uses its gradient. Editor rays use the complete adaptive index before frustum rejection. JSBSim retains the original contact heights and fixed step. Atmospheric relief and the water surface are unchanged. Terrain shading interpolates the source normals, so a coarse geometric face may have finer lighting variation than its underlying plane.

## Cost and rollback

At 448 segments the per-publication payload is 12 bytes per triangle, 50,176 bytes of template codes and 26,880 bytes of row offsets. The Rauma fixture transfers 2,393,968 bytes in addition to the existing vertex data. The worst case for the extra arrays is 4,893,952 bytes per prepared surface. Transfer ownership from the worker. Superseded data is released with the old surface and camera caches, subject to pending jobs and garbage collection. There is no additional GPU buffer, sampler or draw call for tessellation. Existing vertex arrays and maximum packed-index capacity remain allocated. CPU grid generation and vertex upload work therefore remain possible bottlenecks.

Use terrainAdaptive=0 with M2 to isolate the dense index path while retaining the new materials. Remove terrainM2 to revert to M1. A missing displacement field cannot activate the adaptive path. Procedural stone and gravel variants remain independently enabled by the M2 URL. Use the saved te22 build for the original materials and dense control. Require the [native timing gates](../PERFORMANCE_BUDGET.md), cross-view continuity, numerical agreement, no new water breaches and visual review before promoting or scaling the trial.
