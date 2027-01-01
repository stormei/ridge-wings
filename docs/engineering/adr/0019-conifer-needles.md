# ADR 0019 · Fit swept conifer boughs and separate reflection visibility

**Experimental · Rendering · te45 · 2027-01-01.** Follows [0018](0018-conifer-boughs.md). Covers the global botanical bake and Babylon scenery passes.

## Problem and baseline

The [te44 replay](../conifer-boughs.md) showed hard facets on middle-distance spruce and pine, with 57.33 fps along the runway. Keeping the mesh preserved these facets. Subdividing every bough increased vertex work without addressing the solid cutout. Reducing density would change the forest silhouette.

## Decision

Retain five vertices per bough. Fit asymmetric sweeps to the same Norwegian crown returns, soften vertex normals and vary needle coverage along the branch. Extra fitting runs offline. Runtime uses the existing textures and attributes. Estimated overlap is a proxy for work before depth and alpha tests. The scan constrains crown shape, while individual branches are inferred.

Tighten mesh and projection bounds and separate water and main lists where indirect addressing allows it. This costs additional output capacity and pass-specific tests but can avoid drawing reflection-only trees in flight. Sort solid surfaces before forest tiers within the existing opaque queues. Risks include missing edge trees, extra material switches and overly open tips.

## Acceptance and rollback

Use the [te45 report](../conifer-needles.md) for the scan comparison, visual checks and unchanged te44 timing gate. Keep flight physics, density, draw distances and render resolution fixed. Use treeCull=0 for the botanical visibility control only. For full rollback restore the te44 bake, pack, flight shader, order and visibility code together. No terrain or aircraft migration.
