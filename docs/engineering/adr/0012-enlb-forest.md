# ADR 0012 · Retain the ENLB forest and material changes as an experiment

**Status and scope.** Experimental, rendering and scenery, 31 December 2026. Working tree based on b4cfc8c4. Extends [0011](0011-enlb-pbr.md).

## Problem and baseline

The te30 fly-through shows similar pale branch masses and poor internal separation at close range. More varied forest litter and needles must fit the existing material bindings. The runway control already falls below sustained 60 fps.

## Evidence and assumptions

See [vegetation research](../research/VEGETATION.md), [template statistics](../forest-m6-geometry.md), [material selection](../terrain-engine-2-m4-shader.md) and [source credits](../../../ATTRIBUTION.md). Crown occlusion is an artistic estimate. Litter type is inferred from habitat. There is no individual crown or soil survey.

## Alternatives and decision

Retaining te30 leaves the visible repetition in place. Extra cards increase fill and an additional material sampler costs a binding. Instead branch and cluster geometry reuse the instancing path. A vertex estimate varies direct illumination through a crown. Projected-size filtering and overlapping fades risk extra pixel work. Two selected materials share a single 8 × 4 atlas. This doubles compressed resident memory to about 42.7 MiB but bounds per-fragment texture lookups. The larger survey cache trades another 4.5 MiB of CPU memory for fewer repeated interpolations.

## Acceptance and validation

Keep the existing native timing gate and preserve placement, aircraft and quality settings. The [comparison](../terrain-engine-2-forest.md) fails the runway gate, blocking rollout. Prototype triangle counts alone cannot predict flight cost.

## Rollback and follow-up

Omit M6 to disable regional and crown changes. Omit M4–M6 for the M3 material path. To reproduce te30 exactly, use its retained build with its original matching atlas. The atlas dimension check rejects mismatched packs. Profile material divergence, overdraw and streaming separately before selecting the next change.
