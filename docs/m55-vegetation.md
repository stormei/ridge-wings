# M55 · Vegetation at low viewing angles

M55 uses the Eikesdal picture as a guide for the depth of the low vegetation on the valley sides and the separation of branches in the forest. The image supplies no texture data.

In the Bjorli forest, the closest tree, shrub and heather templates turn their leaf sections around the stem. The shoulder of an arched tree shoot turns back toward the tip. Broad shrub and heather shoots fold lengthwise along the central twig to reduce sharp diagonal creases. Opposing triangles on shorter shoots face different directions. The lighting normals follow the transverse direction of the shoot. The roll uses the existing deterministic variation so the template retains its branch positions and does not rotate to follow the camera.

The template generator adjusts the transverse span to keep the total leaf surface area for each species within 7% of M54 across its three variants. It runs when creating a template. The GPU receives the same numbers of vertices, indices and texture samples. Intermediate and distant vegetation, habitat, weather, aircraft and terrain data are unchanged. Both Explorer and flight use this path. Use `&scenery55=0` to compare M54. Turning off M54 also turns off M55.

## Checks

Run `node --test tests/m55-foliage.test.mjs tests/m54-close-flora.test.mjs tests/m53-rock-plants.test.mjs`. The geometry check projects each two- or four-triangle leaf shoot in 37 directions, with 12 bearings at 0°, 30° and 60° plus the overhead view. It counts cases below 10% projected area. The reduction across species and quality profiles was about 61–77%. This is a geometric measure in template coordinates. It excludes texture transparency, instance scaling and occlusion. Leaf clusters can still appear thin at close range and individual leaves have no thickness.

With the M42 recording available locally, run `node scripts/m36-route.mjs --m55=control --timing` followed by `node scripts/m36-route.mjs --m55=final --timing`. Reports go to separate folders under ignored `tmp/m55/`. Both runs enable M54. The cockpit test advances one recorded second per frame. It exercises rendering and streaming without a live physics run. The close Explorer passes exercise the near meshes more directly.

## Browser inspection

On Apple M5 with Chrome 159.0.8154.113, WebGPU at 1440 × 900, the Explorer comparison used Eikesdal from 2 m on the slope, 3 m looking back, 6 m facing down-valley and 10 m looking down, plus the woodland near Rånåvegen bridge from 16 m. The first pass exposed diagonal folds in low shoots. The longitudinal crease reduced them. The broad shapes hold up better on the overhead pass. A close side view can still expose the flat texture and repeated leaf pattern.

The 46 m moving Eikesdal pass sampled 209 intervals in each profile. Both measured 33.3 ms median and 50 ms p95, with peaks of 66.7 ms for M54 and 50.1 ms for M55. Streaming yielded different final plant counts (38,671 and 40,471). Timing was under varying shared load, so the measurements cannot establish identical performance.

The accelerated 80.305 km Bjorli–Molde cockpit replay ran at cinematic quality. Both completed profiles processed 2,396 poses and 160 weather fields, maintained seven terrain levels and reported zero terrain or browser errors. After Chrome lost its execution context mid-run, the revised profile was restarted from Bjorli. M54 measured 50 ms median, 100 ms p95 and 333.3 ms peak. The completed M55 retry measured 33.4 ms median, 66.8 ms p95 and 166.7 ms peak. Load was lower on the retry. These results do not establish a speedup. The LX9070 still shows POSITION LOST during cockpit inspection. Live navigation was outside this replay.

Node 22.23.5 passed 358 focused regression tests and the Vite production build. All 25 frozen reference checksums matched.

## Two-metre detail and cliff vegetation

With M55 enabled, append `&floraDetail=0` to compare against the initial folded foliage. The finished profile uses four 256 × 256 masks stored in one RGBA texture. Red holds needle sprays, green broad leaves, blue low woody heather and alpha sedge. The texture is sampled once. Relative to the M54 RG texture this adds about 171 KiB of uncompressed texture memory including mipmaps. The authored shapes are deterministic summer approximations. Run `node scripts/m55-sprays.mjs` to regenerate the compressed file and `node --test tests/m55-*.test.mjs` to check it.

Two existing low panels per shrub or heather clump now carry short sedge. Part 1.25 selects this mask on all three vertices of each affected triangle. The mesh counts and habitat exclusions remain unchanged. Tall cinematic grass blades turn at the knee, while stones and litter retain their old shapes. Distant trees still use the original atlases.

The normal lighting profile adds a ground tint and surface relief on green slopes based on the existing grass scan, rock fractures, terrain normal and canopy relief. The weight fades on bare, snow-bright or very steep rock and reaches zero by 1,650 m viewing distance. This is a material effect beyond the streamed plants. The separate M53 experimental light profile keeps its own ledge treatment.

For the completion comparison add `--close-flora` to each M55 timing command above. The control then uses the initial M55 meshes and the reports go under `tmp/m55/finish/`.

### Completion measurements

Chrome 159.0.8154.113, Apple M5 WebGPU, 1440 × 900 cinematic. Six matched views covered Eikesdal at 2, 3, 6 and 10 m and Rånåvegen at 2 and 16 m. The 209-interval Eikesdal pass measured 16.7 ms median for both profiles and 16.7/16.8 ms p95 for control/final. The last frames submitted 50,455 and 50,364 plants respectively. At 2 m the ground still shows gaps, repeated leaf patterns and smooth trunks. The low shoot masks are an approximation of branching, and the cliff material does not produce a geometric silhouette.

The initial 80.305 km cockpit pair measured 33.3/50 ms median and 66.7/83.3 ms p95 for control/intermediate foliage. After varying heather spacing and curvature, the reverse-order repeat measured 16.7 ms median in both profiles and 33.4/16.8 ms p95 for control/final, with 92/5 intervals above 40 ms. Each processed 2,396 recorded poses, 160 weather updates and seven terrain levels with no reported rendering or terrain failures. Load and terrain residency varied, limiting attribution of timing differences. No live flight physics or navigation check was performed. The 361 focused tests and production build passed.
