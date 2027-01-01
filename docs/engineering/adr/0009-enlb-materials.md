# ADR 0009 · Bjorli surface materials and vegetation

**Experimental · 31 December 2026 · Scenery and rendering**
Parent [ADR 0008](0008-enlb-adaptive.md). Production control te23 on the working tree based on b4cfc8c4. [M3 experiments and reproduction](../terrain-engine-2-m3.md).

## Problem and evidence

At five metres above the runway, the M2 grass scan reads as a continuous mottled carpet. The river cut shows similar gravel up most of its height, with dark gaps below the tree crowns. Preserve the graded airfield, the photographed field layout and the existing physical contact model. The first native control already misses the [normal flight budget](../PERFORMANCE_BUDGET.md) at 58.95 FPS and 56.4 FPS in its worst ten seconds. Allow 0 ms additional frame time, no new fragment samplers, no extra requests and no additional clutter instance storage.

The [materials review](../research/TERRAIN_MATERIALS.md), [vegetation review](../research/VEGETATION.md) and [regional inventory](../regional/README.md) inform this experiment. Existing aerial imagery, DTM, SR16 and cover masks constrain the location. Blade lay, cutting width, soil colour, dampness, canopy fill and vegetation grouping are visual estimates. The Bjorli survey derivatives remain local. No external models, imagery or simulator assets were added.

## Decision

Keep the adaptive mesh and the same scene settings. Distinguish a maintained strip from unmanaged grass, moss, litter and the gravel bank using the existing cover, land use, local grade and scan samples. Compute the transition before surface differentiation. Select a separate Babylon material variant for the detailed ENLB departure. Keep the same vertex interface, texture formats and scan cache. Preserve the standard material for arrivals and distant layouts.

Use the existing cell and species pipelines for rooted grass, ferns, smaller groups of river plants and more open crowns. Redistribute the instance capacity of the existing clutter streams. Share the foliage batches on the river and replace one nearby crown option for each of three species. Positions and blending live in local metres. Leave the aircraft, dynamics and atmospheric relief alone.

Retaining M2 costs the least and preserves the control for comparison. Independent biome maps would require another binding strategy and more residency, downloads and provenance work. Increasing population density would change the already validated stand inventory and increase overdraw. The selected approach trades extra fragment arithmetic and up to two additional clutter draws and three near-tree page types for more varied silhouettes and ground transitions. Buffer counts alone cannot establish a net GPU saving.

## Acceptance and rollback

Use the [same visual criteria](../VISUAL_QUALITY_CRITERIA.md) and unmodified native pacing thresholds for matched low passes. Require the actual detail binding and adaptive surface on the candidate. Review both sides of the boundary, bank contact, movement, draw counts, shading and any unresolved limitations in the [results](../terrain-engine-2-m3.md). Retain the trial behind terrainM3 until both gates pass. Reload without terrainM3 to restore the adaptive M2 path. Session resources follow the original material, instancing and terrain lifetimes. There is no data migration.

**Outcome.** The [native measurements](../terrain-engine-2-m3.md#native-webgpu-measurements) missed the required pacing on both runway runs and the live flight. The zero additional time allowance is unproven. Keep the experiment disabled by default.
