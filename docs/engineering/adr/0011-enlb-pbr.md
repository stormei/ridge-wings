# ADR 0011 · Paired surface pages on ENLB near terrain

Experimental · 31 December 2026 · [Results](../terrain-engine-2-m456.md)

The detailed flight terrain already uses all 16 fragment texture bindings. Independent colour, height, normal and finish textures for every layer would exceed that limit. A texture array would need a new load and transcode path. The existing [two-plane detail map](0010-enlb-bank-atlas.md) preserves the larger placement patterns but loses the independent colour and material response.

## Decision

Use one 4096 × 4096 linear UASTC atlas in the existing normal slot on eligible M4 terrain. Pack linear RGB with height and pair it with normal XY, roughness and occlusion half an atlas away. Use the same UV derivatives and rotation on both pages. M4 substitutes lichen stone for the cliff channels normally supplied in this slot. Use verified input checksums, fixed ordering and measured channel means from the [encoder](../../../scripts/encode-enlb-pbr.mjs). The [shader notes](../terrain-engine-2-m4-shader.md) cover blending.

The M3 sampler layout survives loading or format failure. M4 adds about 21.33 MiB of native mip data while retaining the legacy texture for other materials. Worst-case fragment work rises by two samples for each active layer. The pages trade source resolution for multiple material channels in one binding. A 64-texel periodic margin limits bleed but cannot isolate the coarsest levels. Reject visible seams, regression in protected surfaces or performance failure for default deployment.

## Rollback

Remove terrainM6 to restore the kilometre square. Remove terrainM5 to use previous clutter. Remove terrainM4 for the M3 surface and cliff path. No raw survey pack or licensed orthophotography is bundled by the encoder. Aircraft contact and atmospheric relief remain separate.
