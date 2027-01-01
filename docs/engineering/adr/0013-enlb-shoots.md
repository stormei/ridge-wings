# ADR 0013 · Layered tree foliage and advance reflection scheduling

**Status and scope.** Experimental. Rendering and scenery, 31 December 2026. Bjorli M6 working tree based on b4cfc8c4, following [0012](0012-enlb-forest.md).

## Problem and baseline

The te32 grove produced 59.58 fps but exceeded the 25 ms frame allowance. Adjacent shots showed planar foliage and almost transparent stems. Median red to green ratio on the stand was .785. The separate runway trace showed expensive reflection work alongside a heavy main pass.

## Evidence and assumptions

See [vegetation research](../research/VEGETATION.md) and [asset rights](../../../ATTRIBUTION.md). Photography guides hue and shape. It cannot identify leaf reflectance, absorption coefficients or absolute scene illumination.

## Alternatives and decision

Keeping the old render leaves repeated silhouettes. Adding ray-marched crown volumes would require additional per-pixel work on the already constrained landscape pass. Use asymmetric folded shoots at close range, closed branch volumes in the middle and depth and mask based shading on impostors. Beer–Lambert attenuation approximates path loss through foliage. Projected thickness and species response are artistic estimates. This does not simulate multiple scattering inside a voxel grid.

Replacing two 1K textures with two 2K maps adds about 32 MiB with RGBA8 mip chains. Packing twig normals into two mask channels preserves sampler and read counts. New shader arithmetic and silhouette coverage can increase cost. A one-frame forecast moves optional work away from expected warm mirror submissions. False predictions can delay optional work. Hard deadlines win.

## Acceptance and validation

Use the existing native 80 s gate, local colour comparison, triangle and silhouette bounds and paired browser poses. See [results and limits](../enlb-forest-volume.md). No rollout while sustained timing fails.

## Rollback and follow-up

Remove terrainM6 to revert to the kilometre-scale M5 trial. Disable only mirror prediction using mirrorSchedule=0. For exact historical comparison use the retained te32 build and assets. Do not mix packed normals with the old grayscale mask.
