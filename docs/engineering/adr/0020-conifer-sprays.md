# ADR 0020 · Swept conifer sprays and depth-tested forest submission

**Experimental · Rendering · te47 · 2027-01-01.** Follows [0019](0019-conifer-needles.md). Scope is the shared botanical bake and Babylon forest pipelines.

## Problem and baseline

The [te45 comparison](../conifer-needles.md) showed faceted branch shoulders. The 5 m runway averaged 59.58 fps but exceeded the long-frame allowance. Distant crowns already use the scene depth hierarchy. Middle-distance meshes continued submitting occluded trees.

## Decision

Keep the scan-fitted branch groups. Reconstruct a second section, a lateral cleft and a terminal tuft in the original mesh format. The shape within each group is a botanical approximation. Keeping a single shoulder saved vertices but left a sharp diamond profile. Substituting close-range geometry for all trees would require thousands of triangles per instance.

Accept extra vertex work only with visibility and shader changes. Reuse existing depth reductions and add 80 bytes to the forest configuration. Only reject fitted middle meshes behind a fully covering nearer surface. Preserve fallback and reflection visibility. Reconstruct the view vector from world position and avoid secondary atlas reads that cannot pass coverage.

## Acceptance and rollback

Use the same te45 timing thresholds and compare fixed projections against [the new results](../conifer-sprays.md). Check for missing trees in reflections, excessive tuft overlap and silhouettes at the handoff. The treeDepth=0 query isolates mesh depth testing. Restore the previous pack and bake together for geometry rollback. For shader rollback restore the visibility shader, depth helper, matching configuration and flight shader. No change to aircraft or terrain data.
