# ADR 0017 · Vary projected crowns and skip unused foliage samples

1 January 2027. Applies to the [global botanical path](0016-global-forest.md).

## Problem

Four source trees per family remain recognizable when their projections repeat. The previous low-angle test also showed inconsistent timing. Terrain admission, GPU rendering, reflected views and other work overlap. A slow frame does not identify the responsible pass.

## Decision

Use the stored tree seed to control leader lean, taper, crown start and left/right lift before sampling either projection. Keep the trunk foot fixed and fade the variation away below two pixels. This replaces the two older botanical silhouette adjustments with one mapping. New scans could expand the library, but would also require another mesh and atlas layout. No source or texture changes here.

Select samples by surface type after computing gradients in uniform control flow. Reject fully faded cinematic near fragments before the branch lookups. Only read an azimuth depth if its blend weight is nonzero. On standard distant crowns, use the final mip-dependent cutoff for conservative early rejection as well. Keep density, shadow, reflection and LOD settings unchanged.

## Limits

The change targets projection variety and redundant shader work. It cannot create a new measured growth habit. Fine-grained shader branching can diverge, so avoided lookups do not guarantee savings on a given GPU. The previous experimental build remains the matched control. See [checks and timings](../forest-projection.md).
