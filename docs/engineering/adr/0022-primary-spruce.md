# ADR 0022 · Swept primary branches and photographic coverage

**Experimental · Rendering · te49 · 2027-01-01.** Follows [0021](0021-secondary-needles.md). Scope is the botanical mesh bake, both flight shading paths, the inspection viewer and shared forest visibility.

## Problem and evidence

The [te48 comparison](../secondary-needles.md) showed a triangular solid centre surrounded by small textured sprays. Spruce mismatch increased against the Norwegian point clouds. A single ridge point limited control over the curvature of a branch. The shader filled the central surface even where the photographic needle texture would have left a gap.

## Decision

Split the ridge into two independently fitted points. Use corner-angle weighted normals and two existing fir frames. Preserve the two outer joints and place a tapered leader and side stems inside the photographic footprint. Reuse the UV and material channels. Both new materials and the new pack must ship together. A cheaper candidate improved the spruce fit less and a denser one increased projected overlap.

Give tree meshes first access to the existing GPU compaction slots. Use up to eight spare slots for bounded ground cover so its fully faded or offscreen geometry can be rejected before the vertex shader. This may trade extra compute and source uploads for fewer vertices on approaches. No additional instance storage, change to visibility distances or scene resolution.

## Validation and rollback

Compare against [the te49 measurements](../primary-boughs.md) with new views selected independently from training. The te48 frame pacing thresholds still apply. Inspect needle density, hard edges, missing joint coverage and transitions. Restore the generator, binary, shader and viewer together to revert the primary mapping. The forest-floor scheduling change can be reverted independently.
