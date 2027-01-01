# ADR 0007 · ENLB physical ground and Rauma cross-sections

**Experimental · 31 December 2026 · Terrain and rendering · b4cfc8c4 plus local changes**. [Backlog](../BACKLOG.md) · [M1 survey](0006-enlb-survey.md) · [Evidence](../terrain-engine-2-m2.md)

## Problem

The metre survey used in [M1](../terrain-engine-2.md) altered normals and dampness. It left the smooth riverbank silhouette and regular stone shapes intact. A nominal 1.78 m terrain spacing loses the smaller contours. The ENLB airfield is graded. Adding roughness everywhere would misrepresent the landing strip and shove scenery through pavement.

## Alternatives and decision

Retain M1 as the control. A global resolution increase would also rebuild unrelated terrain. A GPU vertex displacement texture would separate the visible triangles from the CPU geometry used for bank scatter, trees, culling and bounds. Adaptive per-cell triangulation would need a replacement for every regular-grid query, the index compactor and the JS and WASM morphers. For this reference square, refine the nearest ring when it overlaps the experiment. Keep the 8 × 8 photographic footprint. Feed the existing renderer a single stitched, displaced surface. Apply the same deltas in both the worker and synchronous recovery paths. Keep the original DTM, atmospheric relief and collision grid unchanged.

Use the [existing M1 source contract](../regional/README.md), local masks and a deterministic, centimetre-quantized offset field computed offline. No new acquisition. The [research review](../research/TERRAIN_RENDERING.md) supports filtering with neighbouring samples and geographic editing independent of imagery. Bank position and elevation come from existing masks and channel data. Individual gullies, deposits and rock forms are hypotheses. Compare visually under the same scale and lighting.

## Bounds and risks

Budget one local compressed file, 2,032,128 decoded bytes on each side of the worker boundary and one initial structured clone. A 448-square near ring holds up to 201,601 vertices and 401,408 triangles before visibility cuts. At 52 bytes per vertex for position, normal, colour, biome and UV and 12 bytes per triangle for indices this adds about 7.5 MB per copy over 320 segments. Excludes staging, additional streams, index compaction, browser caches, driver overhead and old meshes awaiting replacement. Terrain and shoreline share existing pipelines and batching. No extra frame-time allowance. Main risks are longer grid preparation, larger uploads, shadows moving with the terrain and delayed re-draping.

## Gates and rollback

Require matching decoded bytes, shared-edge continuity, unchanged contact heights and seam guards, correct rebuilt bounds, neutral access and runway, submerged wet probes, equivalence across worker and fallback, and positive publication evidence. Compare river geometry in motion and at a low fixed vantage, inspect the strip and retain native frame pacing criteria on all four returns and the live flight. No default promotion until [performance](../PERFORMANCE_BUDGET.md) and visual validation pass. Remove terrainM2 and reload to return to M1. Removing only the displacement file leaves the procedural stone variant active on the fallback terrain.
