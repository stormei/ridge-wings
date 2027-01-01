# ADR 0021 · Secondary branches with photographic needle masks

**Experimental · Rendering · te48 · 2027-01-01.** Follows [0020](0020-conifer-sprays.md). Applies to the shared botanical mesh and both flight shading paths.

## Problem and evidence

[The te47 pass](../conifer-sprays.md) showed contiguous angular lobes despite the second ridge on each spray. Single-sided cards can disappear edge-on. Reusing the full close tree would multiply the vertex count at middle distances. The Norwegian returns constrain the overall crown. They lack the detail to locate individual needles.

## Decision

Split the outer whorl into two separately textured shoots rooted on opposite shoulders. A closed triangular cross section keeps the shoots visible through turns. Each side uses a different crop of the same licensed fir atlas as the near models. Retain the existing mesh layout and share photo resources. Pass each shoot's local coordinates through the existing UV channel and identify the frame through the material tag. Use the same deformation at a joint on both surfaces. This trades extra triangles and mask lookups for more open branch tips.

Use cylindrical and spherical bounds for depth projection of fitted trees and distant cards respectively. This avoids testing empty box corners against the depth hierarchy. Retain the existing guard band, depth threshold and independent mirror test.

## Acceptance and rollback

Inspect both spruce and pine across the eight variants and test joint continuity and coverage. Compare two uninterrupted 5 m passes against the existing te47 gate. See [measurements](../secondary-needles.md). Restore the mesh pack, generator and flight shader together for rollback. Restore the depth projection helpers and forest call sites independently. Aircraft, terrain data and LOD thresholds are unchanged.
