# ADR 0001 · Regional surface detail within the existing terrain renderer

**Experimental, acceptance open** · 31 December 2026 · Terrain and rendering · baseline `b4cfc8c4`. This record evaluates the M2–3 work already present when the engineering review began. It preserves the [M1 decisions](../../next-generation-scenery/decisions.md).

## Problem and baseline

At a few metres above the forest floor, broad patches on the M1 grid give little parallax. The existing photo, grade, land-use mask, scan shading and local geometry serve many sites with different data coverage. A Bjorli-only override would leave the common path untouched. Native M1 flight already missed the [frame budget](../PERFORMANCE_BUDGET.md).

## Evidence and assumptions

[Published terrain work](../research/TERRAIN_RENDERING.md) supports multiple detail scales and class-based placement. [Bjorli photographs](../../next-generation-scenery/reference-research.md) support an open mown strip. [CC0 scan measurements](../../bjorli-ktx2.md) establish approximate widths and channel statistics. Wetness, placement, exposed litter and colour response are artistic estimates. No individual specimen, precipitation or soil depth was measured.

## Alternatives and provisional choice

- Keep M1 as the control. It costs no extra texture storage and lacks the small objects under study.
- A new dedicated texture binding in every variant failed on the detailed 16-texture WebGPU layout. Reject that layout. Increasing the requested device limit would narrow compatibility.
- Use one linear scan field at two scales and share its fine sample with the detailed soil slot once ready. Ordinary flight tiles use a separate sampler. This trades the detailed path's original AO and roughness image for a response inferred from litter height. Test unrelated surfaces for changed sheen and shade. Preserve the earlier path during loading and when disabled.
- Use three bounded mesh streams for herbs, deadfall and stones. Place their roots on the rendered plane, filter by use and fade before cell retirement. Avoid a scene node per object. Use a padded main-view cone. Independent reflection coverage needs verification. No change to contact, air or aircraft models.

Expected benefit is stronger close depth with controlled clearance. Moderate complexity includes shader variants, readiness, cache revision and pose handling. A 2048² 8-bit-per-texel block-compressed chain uses about 5.33 MiB. The three transform and tint arrays reserve 1,559,520 CPU bytes, excluding JS objects, batch mirrors and driver allocations. Extra fragment work, camera-dependent uploads and new material variants have unisolated cost.

## Validation and rollback

See [the M2–3 report](../../next-generation-scenery/materials.md) for measurements, acceptance status and open issues. Retain the baseline until native pacing, eligible off-site coverage, memory and temporal checks pass. To isolate the treatment use `groundMaterials=0` or `groundClutter=0`. Set both for a visual comparison. These switches do not undo the separate triangle-packing optimization. Use the baseline build for a true control. On retirement, release the three batches through their owner and the shared texture through the scenery loader. Avoid disposing a borrowed map from an instance.
