# ENLB botanical forest · te39

Historical build. For current inputs and baking commands see [te41](enlb-norway.md).

[Decision](adr/0014-enlb-botanical.md) · [te35 baseline](enlb-forest-volume.md) · [Source credits](../../ATTRIBUTION.md)

## Representation

The Bjorli M6 flight loads botanical trees by default. Other sites and the normal Bjorli launch without M6 retain their previous vegetation. The switch applies to tree kinds 0–4 throughout the enabled flight. Existing density masks, placements, dimensions, ground contact and shadow projection remain in use. The physical survey still covers only the original kilometre square. Shader colour and transmission retain their regional controls.

1. [Source extraction](../../scripts/botanical-source.mjs) reads the three fir models, three pine models and one broadleaf tree, verifies six glTF and buffer files and measures the trunk at horizontal sections. Each tree contributes 12,288 stratified foliage triangle samples weighted by face area. Alpha is applied later during projection. The individual leaf triangles and exact branch connectivity are approximated.
2. [Mesh reduction](../../scripts/botanical-mesh.mjs) partitions crown samples along principal axes in physical proportions. The near mesh follows the trunk profile and supports folded sprays on tapered wood. The broadleaf model has a strongly one-sided crown, so a shorter rotated fork uses its own measured samples. Four forms per kind use alternate masters where available plus orientation and habit changes. These are 20 forms from seven masters, including a fir proxy for spruce and broadleaf proxies for birch, mountain birch and other hardwoods.
3. LOD 0 uses 2,386 triangles for evergreens and 2,946 for broadleaf. LOD 1 fits closed volumes and a simplified trunk to the same sampled canopy. te38 used 14 groups and 136 triangles per form. te39 uses an [offline six-view fit](../../scripts/botanical-fit.mjs) comparing occupied 40 × 40 cells to the sampled crown from four side angles, an oblique angle and overhead. The fit accepts a smaller partition only if pooled silhouette error does not increase and summed projected coverage remains within 5.5% of the 14-group reference. It ignores alpha clipping and lighting. The final 20 middle forms use 82–130 triangles, mean 104 compared with te35's 80–83. The earlier per-cluster deformation is disabled or reduced so that the model governs the outline.
4. [Projection](../../scripts/botanical-atlas.mjs) rasterizes the LOD 0 wood and cutout sprays with depth testing. LOD 2 and 3 share the projected crown data. The standard 768 × 1536 layout has four seed groups and four elevations. Cinematic mode uses two azimuths and six crown forms, with a matching depth map for parallax. Existing shrub and ground slots are retained. The standard RGBA8 mip chain grows by about 3 MiB. Only the selected layout is fetched.
5. The [batch selector](../../src/scenery/vegetation/forest-batches.js) shares the same seed and abundance as the shader. Both near levels use one immutable set of meshes per flight. The render thread receives packed geometry and performs no source extraction or foliage clustering.

## Inspection

The first trial exposed missing leaves at small mip sizes. Correcting leaf coordinates and retaining coverage during filtering restored distant broadleaf groups. te37 showed thick angular wood near upper forks. te38 builds branch cross sections in crown-width units, scales vertical offsets into height units and tapers terminal wood to a shared tip. This removes 210 triangles per near tree. Rebuilding with the verified source buffers reproduced the preliminary source samples.

The 5 m inspection follows the same 96 m grove route as te35, with a scripted camera and physics paused. Altitude is relative to DTM10. The separate runway route descends from 41 m to 5 m and climbs away. These runs do not measure live aircraft physics. In te38 the camera at the end of the recorded grove traversal reported 399, 5,285, 44,366 and 18,128 instances across levels 0–3. These are batch counts, including other vegetation in shared streams, not a count of individually visible trees.

Compared with the control, the conifers show more open upper branches and the deciduous crowns have less exaggerated droop. Some broadleaf groups are still similar and the highest pine forks can look sparse. Atmospheric and wind variation prevent a pixel-identical comparison. Lighting calibration and material sources are unchanged.

## Reproduction

Use Node 22.23.5 and FFmpeg. Download requires network access only for missing sources. Keep the original models, builds, binaries from the licensed local survey, photos and review recordings under ignored tmp storage. For a new run choose fresh labels and output directories. Use Vite production bundling with public assets cloned and the same two local ENLB survey files as in [the M3 preparation](terrain-engine-2-m3-finish.md).

```bash
node scripts/botanical-source.mjs --download
node scripts/bake-botanical.mjs
node scripts/bake-botanical.mjs --check
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs')
git diff --check
build=tmp/p1/te39
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs "$build" te39forest forest --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te39grove forest --sustained --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te39run runway --sustained --takram "${flags[@]}"
node scripts/forest-review.mjs te35forest te39forest
```

The botanical argument adds a post-run assertion that the packed models actually loaded. The existing M6 flags activate them. The comparison requires a te35 recording from the retained control build using identical URL parameters.

## Timing

Apple M5 MacBook Air, 16 GiB, Chrome WebGPU at native 1280 × 800. Each timed run has four 20 s legs, separate from recording. The existing gate requires mean ≥59.5 fps, slowest 10 s ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% above 25 ms. Compare the raw results as separate runs, with no statistical claim from a single traversal.

| Route | Mean fps | Worst 10 s fps | p99 ms | Max ms | Frames above 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| te35 grove | 59.38 | 56.6 | 16.8 | 66.7 | 45 / 4751 |
| te35 runway | 53.07 | 47.4 | 50.0 | 83.4 | 447 / 4247 |
| te38 grove | 57.09 | 52.4 | 33.4 | 66.7 | 219 / 4568 |
| te38 runway | 43.05 | 35.5 | 66.7 | 116.7 | 1094 / 3445 |
| te39 grove | 56.22 | 50.9 | 33.4 | 66.6 | 292 / 4499 |
| te39 runway | 53.62 | 51.1 | 50.0 | 83.3 | 432 / 4290 |

Chrome 159.0.8154.113 reported WebGPU, native resolution, zero browser errors and fair thermal state at both endpoints on both te39 runs. All four tree levels were active. Neither timing run passed. The final grove batch snapshot counted 2,689,640 triangles versus 2,859,530 on te38. The lower count did not translate into a higher grove average. Runway performance recovered in the lighter trial. The earlier run and final run have different instance counts and cannot isolate the effect of triangle cost.

Keep te39 experimental. It preserves the new silhouettes while limiting the worst runway slowdown seen on te38. It still loses 3.16 fps in the grove compared with the previous te35 sample. The local five-pose slider and both recordings decoded in Chrome. 236 tests passed with zero skips and the offline verification matched all four packed files.
