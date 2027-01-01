# ADR 0025 · Local reflected light and tree shadow geometry

Accepted for M7. See [baseline](../m7-occlusion.md), [lighting research](../research/LIGHTING_AND_SHADOWS.md) and [validation](../m7-contact-return.md).

## Decision

Use the two wide horizon pairs of [ADR 0024](0024-screen-occlusion.md) to estimate a small local colour return at contacts. Sample both sides in linear scene colour, weighted toward the nearer surface, before temporal feedback or display conversion. Use the same depth rejection as the occlusion test. Limit the incident proxy to 0.65 per channel and the returned light to 74% of the removed channel energy. These are artistic bounds, not measured material reflectances. Keep the fine-scale term as contact shading. This costs up to four additional colour reads without a new full-screen target, history buffer or scene traversal.

For local tree shadows, rasterize a separate stem and species-dependent crown in the light projection. Retain eight triangles per selected tree and the existing atlas schedule. Reuse the previous mesh when selected rows and light orientation match. Share the index prefix within the 16-bit vertex range.

During flight preparation, submit the hidden standing-wave vertex layout and real material to the existing async landscape pipeline queue. Include the two depth samplers in the descriptor. The representative triangle never joins a draw list.

Babylon 9.40 keeps mutable alpha state arrays while constructing a descriptor. Restoring the prior mode too early disabled blending in the async descriptor. Group departure and arrival requests by blend mode and hold that mode only during synchronous descriptor creation. Restore both alpha mode and depth mask in a finally block before waiting for GPU work. Keep water displacement, worker admission, reflection and visibility thresholds unchanged. This addresses a late pipeline observed near the runway without preloading a complete reach.

## Tradeoffs and rollback

Screen colour contains specular light and lacks off-screen radiance. Thin geometry may still leak colour. This approximation cannot replace hemispherical sky and terrain lighting. Tree shadows approximate foliage mass and omit individual leaf gaps. Preflight spends additional compilation time and retains a layout and effect for the active river. On cache misses the normal draw path still works.

Use ssao=0 to isolate screen contact, including the return. Use shadowpack=1 to exercise uncached packing. For a source rollback restore the shared kernel and both consumers together, revert the crown packer independently, and remove the river layout and matching airfield and pipeline handling together.

## Departure scheduling

At the streamed Bjorli AS 33 Me departure, give the existing two imagery lanes up to 4.5 s during briefing to finish missing or preview layers. Loading overlaps pipeline preparation. The earlier 2 s experiment timed out on some machines. Keep primeTerrain=1 for that comparison and primeTerrain=0 for the original lazy launch. Only start after successful base loading. Late work retains existing publication and cancellation guards. This trades a longer briefing for less contention in the first seconds of live flight. See the earlier [departure experiment](0005-exterior-submission.md).
