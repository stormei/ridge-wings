# ADR 0010 · A second material plane for the Rauma

**Experimental · 31 December 2026 · Scenery and rendering**

The control is [M3 te25](../terrain-engine-2-m3.md) on b4cfc8c4 with local changes. This decision extends [ADR 0009](0009-enlb-materials.md) for the ENLB trial. See [measurements and reproduction](../terrain-engine-2-m3-finish.md).

## Problem and constraints

Dark conifers merge on the river bend. Exposed cuts have nearly uniform gravel and the largest plants reveal their construction close to the camera. The [material research](../research/TERRAIN_MATERIALS.md) and [vegetation review](../research/VEGETATION.md) suggest changing the distribution of real surface detail and the response to indirect light. Keep the current runway, aircraft, simulation step, contact elevations, atmospheric relief, river level, resolution and shadow settings. The detailed terrain path already uses the fragment binding budget. Target zero additional frame time in the [native pacing test](../PERFORMANCE_BUDGET.md).

## Alternatives and selection

Keeping te25 avoids texture cost but leaves an almost single-scale mineral surface. Adding three uncompressed texture sets would require more bindings and residency. Replacing the whole region’s gravel would affect unrelated roads and courtyards. Instead substitute one two-plane texture in the existing detail slot on the M3 departure. Preserve the original square fallback, regional shaders and arrival variant.

The left plane retains the three previous surface signals. The right plane carries three additional CC0 references for stone, sand and moss. See [asset provenance](../../../ATTRIBUTION.md#enlb-m3-six-scan-atlas). Each plane stores 1920 × 2048 usable pixels. Periodic gutters and explicit gradients protect the horizontal wrap. This trades 6.25% horizontal sample density in the original plane for better isolation of filtered neighbouring texels. Very coarse mips can mix pages. Only the second plane's contribution is confined to the reference square. The resampled left plane can cause minor differences elsewhere on the same departure material.

The close bank uses two extra filtered reads at most. Suppress the synthetic four-corner cobble search where the new scan fully replaces it. The 13-level atlas adds about 5.33 MiB over the original compressed detail texture on ASTC or BC7 when only the replacement is resident. Both maps can be resident if another material requests the standard one. A loader caches at most one of each. The two additional static shader lookups only run over relevant bank fragments. Crown lighting reuses available directional and diffuse terms. Vegetation and stones use existing draw batches.

## Acceptance and rollback

Require the active 4096 × 2048 map and adaptive mesh in every new reference capture. Compare the original and revised bank, open field, canopy shadows and runway without globally lifting exposure. Check all four runway replays and live flight. Report readiness and pacing separately. The [test report](../terrain-engine-2-m3-finish.md) records the outcome. Keep this trial off by default. Remove terrainM3 from the query and reload to restore adaptive M2. The archived te25 preview preserves the original M3 appearance. Existing scene disposal owns texture retirement. No scan is bundled in the terrain survey binary.

**Measured outcome.** Te27 passed its binding and adaptive geometry checks. Both unrecorded runway sessions and the live flight fell short of sustained pacing. The [full comparison](../terrain-engine-2-m3-finish.md#native-frame-delivery) retains the control spread and limits of the thermal comparison.
