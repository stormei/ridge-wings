# ADR 0006 · ENLB metre survey and reference flight

**Experimental · Terrain and rendering · 31 December 2026 · b4cfc8c4 plus local changes**
[Backlog 1 and 2](../BACKLOG.md) · [Regional evidence](0003-regional-evidence.md) · [Measured results](../terrain-engine-2.md)

## Problem and evidence

The existing 2 km DTM1 crop supplies ground heights. The low terrain mesh, material shader and access masks sample different grids. The 1 km reference square can test whether a single co-registered field helps distinguish sloping ground and deposition hollows. The [terrain review](../research/TERRAIN_RENDERING.md) supports preprocessing static derivatives. Local soil moisture, survey epoch and project vertical datum are unknown. No attribution to a proprietary MSFS implementation is intended.

## Alternatives

Retaining current rendering is the control. A new per-fragment texture would exceed the full material's 16 slots. Changing elevation, draping, collision or the clipmap at the same time would confound comparison. Instead bake the 1 m signed gradients, prominence and eligible fraction offline using a real 8 m halo. Keep source height and coverage separate for future page processing. The renderer consumes one linear vertex texture and one additional vec4 interpolator. At most one sample per in-bounds vertex, no extra geometry or pass. An opt-in field adds 4 MB of retained CPU data and nominally 4 MB of GPU texels per active loader, excluding overhead, temporary decode, digest and transfer. No extra frame time is budgeted. Mesh spacing may hide the signal and interpolation may blur small exclusions.

## Gates and rollback

Require exact source and decoded field hashes, full support for the fixture, independently matched height, road, building, runway and channel probes, neutral fully excluded texels and unchanged contact and weather code. Both shader variants must compile. Inspect matched airfield and Rauma views plus motion for edge artifacts and stability. Require the [native gates](../PERFORMANCE_BUDGET.md) on repeated independent unrecorded runs, paired returns and endurance evidence before promotion. The [local evidence tool](../../../scripts/te2-reference.mjs) covers the first pair and optional reverse-order runway repetitions. Keep the pack local pending review of the [source holds](../regional/README.md). Omit terrainV2 or remove the local pack and reload for rollback. A failed load leaves a neutral texel in the experimental variant.
