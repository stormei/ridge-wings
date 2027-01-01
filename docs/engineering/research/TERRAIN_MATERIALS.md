# Terrain materials · Keeping the aerial photograph at flight scale

**Evidence.** The [Asobo slides](TERRAIN_RENDERING.md) describe class-specific detail and colouring grass from aerials. [Terrain3D shader design](https://terrain3d.readthedocs.io/en/latest/docs/shader_design.html) separates height reconstruction from surface sampling. [Deliot and Heitz](https://eheitzresearch.wordpress.com/738-2/) explain the contrast loss inherent in naive tile blending and a practical histogram transform using three one-dimensional mappings. [Filament's material model](https://google.github.io/filament/main/materials.html) distinguishes diffuse reflectance, roughness and occlusion. These are techniques to evaluate under RidgeWings' own lighting.

**Existing path.** [Terrain grain](../../../src/rendering/babylon/terrain-grain.js) uses world-space rotated fields, footprint-dependent fades, paired gradients, relief and road and water weights. [Detailed site shading](../../../src/rendering/babylon/bjorli-ground.js) adds regional surfaces. [Scan provenance](../../bjorli-ktx2.md) gives dimensions, packing, fallbacks and colour spaces. Aerials carry baked exposure, cloud and vegetation shadows. Using their full contrast as both reflectance and relief can double the apparent shadows.

| Situation | Proposed treatment and trade-off | Failure check |
| --- | --- | --- |
| Fields and farmland | Conserve large-scale field edges and cultivation direction. Modulate linear albedo with centred, metre-scaled variation. Keep field boundaries in the land mask. Use coarse dry stems and fine folded leaves at different scales. | Look across a low sun for moiré, a checkerboard or a seam rotating with the camera. |
| Forest and wet depressions | Blend humus, litter, exposed roots and moss from canopy, cover confidence and drainage. Let moisture darken diffuse modestly and alter roughness. Avoid a permanent dark ring where a tree was removed. | Remove a stand and check its ground, clearing and shadow in one revision. Re-evaluate the same patch after rain. |
| Cliff, scree, glacier forefield | Use slope and convexity with substrate class. Use dominant-axis or blended side projections on steep faces. Full triplanar sampling multiplies texture work, so restrict it to ambiguous faces. Reorient every detail normal into a common basis before blending. | Compare the same fracture from above and across the wall. Check axis boundaries, horizon shimmer and repeated strata. |
| Snow, ice and high vegetation | Combine temperature history, exposure, wind shelter, slope and elevation with mapped perennial ice. Blend coverage over surface height. Preserve exposed crests and avalanche channels. Snow in photography is time-specific. | Repeat north and south aspects at the same altitude. Bright rock and roofs must survive. Never infer glacier limits from brightness alone. |
| River bars, ditches and tracks | Couple signed distance to the water or cut with relative height, sediment class and roughness. Apply a height-aware mixture only in the transition. Preserve channel geometry and hard surfaces. | Inspect both sides of a hairpin and an island hole. Wetness should follow drainage rather than texture coordinates. |

**Sampling experiment.** Compare the current warp against stochastic sampling on homogeneous rock and litter only. Seed a triangle lattice in world metres, transform gradients with each tile, sample correlated material channels with the same offsets and preserve variance through mip levels. Keep directional furrows and bedding out of randomized rotations. Measure screen-space repeats by comparing normalized autocorrelation peaks over a fixed ground patch, then check residual shimmer in motion. Reject the variant if colour drifts, seams become visible or frame cost exceeds the [budget](../PERFORMANCE_BUDGET.md).

Store colour in sRGB and decode once. Keep height, masks, roughness and normals linear. Filter normals with normalization, preserve categorical IDs and verify ASTC and BC results independently. Avoid adding a material binding on a saturated pipeline. At low pass, favour real projected silhouettes for stones over parallax that stretches at grazing incidence. At distance, filter out subpixel normal energy and retain material statistics through roughness. See [the bounded scan experiment](../adr/0001-regional-surfaces.md).

## Height-driven surface mixtures

[The opt-in terrain study](../terrain-flow.md) combines existing height scans and ground masks at two physical scales and replaces individual tufts with clusters. It preserves the original pack and mapped exposure. The pale hillside boundary persists in both builds. Check the aerial layer and mask independently before attempting a wider transition.

## Rauma integration trial

The [adaptive M2 build](../terrain-engine-2-adaptive.md) uses the same three projections of the existing gravel scan. The source samples move together under a continuous, metre-based distortion. A wet mineral toe, outwash fines and moss interrupt the bank. The stone shader uses filtered inclusions in place of periodic bands. These treatments are visual hypotheses. Verify the bed, silhouette, root contact and nearby slopes together. Compare fixed and moving views because fine noise can look convincing in a still and shimmer during flight.

## Bjorli M3 field transitions

The [M3 experiment](../terrain-engine-2-m3.md) separates the graded verge from unmanaged grass and the mapped agricultural parcels. The generic planting exclusion includes farmland. Recover only the mapped row fraction after access vetoes. A uniform green field can otherwise remain even with all surface bindings ready. Compare both low oblique and overhead views to catch repeating stripes, excess contrast, missing parcel coverage and loss of the aerial colour.

The [ENLB atlas follow-up](../terrain-engine-2-m3-finish.md) packs a second periodic RGB plane into the linear detail map. A rotated deposit pattern gives way to metre-scale scanned gravel, fines and moss on the cut. Test full-resolution maps and the half-resolution fallback separately. Inspect both wraps at grazing incidence, since compression and coarse mipmaps can mix the two signals.

## ENLB paired pages

The [M4–M6 experiment](../terrain-engine-2-m456.md) tests whether mapped cover plus a pair of co-registered material pages can preserve field boundaries at flight scale and resolve small features on approach. It uses eight [Poly Haven source sets](../../../scripts/enlb-pbr.json). The acquisition sites, mowing dates and local moisture are unknown. Compare both physical shading and the unmodified runway, including through a change of cloud illumination. Keep the study separate from photogrammetric reconstruction of Bjorli itself.
