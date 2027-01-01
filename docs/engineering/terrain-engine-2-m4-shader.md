# M4 · Ground material response

The revised [ground shader](../../src/rendering/babylon/te4-ground.js) combines 16 [source sets](../../scripts/enlb-pbr.json) through the existing ENLB detailed terrain variant. Use `location=bjorli&terrainV2=1&terrainM2=1&terrainM3=1&terrainDetail=1&terrainM4=1`. Remove the last parameter for the M3 comparison. The base coverage uses the kilometre square. Add `terrainM5=1&terrainM6=1` for the [regional mask](terrain-engine-2-regional.md).

## Placement and scale

The [grid](../../src/scenery/terrain/terrain-grid-kernel.js) projects ENLB-local metres east and south. Terrain height is relative to the airfield. Existing Kartverket data, fallback coverage, clipping and contact remain unchanged. The near shader uses the interpolated [land classes](../../src/scenery/bjorli/bjorli-land-cover.js), road and river margins, survey dampness, broad photographic colour, slope and height. Neither the material height channel nor the shading normal modifies aircraft contact, mesh displacement or atmospheric relief.

| Appearance target | Pages and approximate projected widths | Selection |
| --- | --- | --- |
| Norwegian meadow, cut agricultural grass, dry grass | Leafy Grass 2 m, Withered Grass 2 m | Drying and mowing patterns, agricultural rows and stem detail from the parent material |
| Forest floor, pine needles, birch litter | Forest Floor 2.14 m, Forrest Ground 03 2 m, Leaves Forest Ground 1.26 m | Litter on an organic bed. Vegetation hue, patch noise, height and moisture estimate broadleaf and conifer influence |
| Moss | Mossy Rock 3 m | Moist hollows, upper riverbank and wetland hummocks |
| Heather and alpine vegetation | Sparse Grass 2 m, Lichen Rock 2 m | Mapped scrub, with more lichen in exposed patches. High ground bias develops from 315 to 515 m above ENLB |
| Marshland | Mud Forest 2.35 m, Mossy Rock 3 m | Wetland class, excluding river and road margins |
| Wet and dry soil | Brown Mud 03 2 m, Brown Mud Dry 1.3 m | Moisture and depressions on exposed earth |
| Granite and exposed bedrock | Rock 05 1.5 m, Lichen Rock 2 m | Rocky openings and pitched ground. Existing triplanar cliffs use lichen luminance and height while M4 occupies the normal slot |
| Road aggregate and gravel | Bicolour Gravel 1.9 m, Sandy Gravel 02 2.53 m | Shoulder strips along roads and runway. The existing asphalt shader retains the paved surface |
| River sediment and wet stones | River Small Rocks 2.9 m, Sandy Gravel 02 2.53 m, Clean Pebbles 2 m | Oblique projection onto the exposed cut. Damp toes transition from cobbles to smaller pebbles. Fine sediment and moss retain their bank masks |

These are appearance proxies. No local species, geological or seasonal ground survey validates those labels. Asphalt remains an independent pre-existing material. The [M4–M6 report](terrain-engine-2-m456.md) documents the earlier eight-page-pair control.

## Blending and budget

The shader selects two layers per pixel and feathers uncertain class boundaries back to the multi-scale parent. Each layer uses a colour plus height sample and a registered normal, roughness and occlusion sample. Multiplying the contribution by the square of 0.45 plus the local height favours raised features. The normalized RGB ratio to the measured source mean preserves broad colour and exposure.

The two-metre base projection is warped before computing its pixel footprint. Corresponding tangent normals rotate back and project onto the local slope. River stones include the vertical component of the bank projection. The finish contribution fades out at an 11 cm footprint, with no finish lookup beyond that point. Field detail fades by 23 cm and bank detail by 25 cm. Page seams in the very coarse levels still need grazing-angle inspection.

The 8192 × 4096 atlas reuses the original normal-map slot. The field and river routines each contain four surface texture reads, previously 13 and six respectively. They skip layers contributing at most 0.2%. These are static source counts. Additional selection arithmetic, the wider atlas, dynamic indexing and divergent coverage can offset any GPU saving. No FPS inference follows from the counts.

## Checks

On Node 22.23.5 the following checks passed, 25 material and 51 terrain checks. A temporary fixture compiled the isolated field, bank and cliff WGSL on Chrome 159.0.8154.113 WebGPU without diagnostics. The integrated moving flight and its timing require separate checks.

```sh
node --test tests/{te2-ground,te2-bank-material,te3-binding,te3-ground,te4-ground,te6-regional,m20-geology,m21-geology,m42-cliffs}.test.mjs
node --test --test-concurrency=2 tests/{m2-terrain,m4-cache-tiles,m4-transition-coverage,terrain-adaptive,terrain-atlas,terrain-clipmap,terrain-elevation-normals,terrain-grid,terrain-stream,terrain-tile-loader}.test.mjs
```
