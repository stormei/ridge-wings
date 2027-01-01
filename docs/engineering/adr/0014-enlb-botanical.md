# ADR 0014 · Derive all four tree levels from botanical models

**Status and scope.** Experimental, 31 December 2026. Rendering and scenery at Bjorli. Working tree based on b4cfc8c4, following [0013](0013-enlb-shoots.md).

## Problem and baseline

[te35](../enlb-forest-volume.md) used procedural shoot placement, separately constructed middle silhouettes and historical far atlases. A tree could change form as the camera crossed a detail boundary. The grove already missed the sustained timing threshold.

## Evidence and assumptions

The [source credits](../../../ATTRIBUTION.md) cover seven CC0 masters and the shoot textures. The [vegetation review](../research/VEGETATION.md) supports pine and birch as important local forms. Fir approximates a spruce slot, and one broadleaf source serves three deciduous slots. Trunk and leaf sampling retains the shapes of the models without establishing individual local species or tree heights.

## Alternatives and decision

Rendering full-resolution source scenes would require loading over 1.4 GiB of source geometry before simplification. Retaining old distant sprites would leave silhouette changes across LODs. Instead use offline, deterministic model reduction. Derive two mesh levels from the same foliage partition and project near geometry into two atlas layouts. More middle triangles and a larger standard atlas trade memory and raster work for matching forms. Four middle variants replace eight separately constructed templates. Keep existing instancing, displacement, field placement, shader bindings and camera ranges.

## Acceptance and validation

Require nonempty view projections at coarse mip levels, matching form selection, reproducible packing, the matched grove inspection and the existing native pacing gate. See [measurement and limitations](../enlb-botanical.md). No global rollout based on geometry tests alone.

## Rollback and follow-up

Set botanical=0 on an M6 flight to restore te35 tree selection and assets. Remove the parameter for the experimental botanical path. Both packs remain available. Profile the new middle volumes and locate local broadleaf masters before wider deployment.
