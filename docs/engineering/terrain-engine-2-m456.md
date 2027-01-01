# Bjorli terrain · M4 through M6

31 December 2026 · Experimental · [Decision](adr/0011-enlb-pbr.md) · [Shader](terrain-engine-2-m4-shader.md) · [Regional boundaries](terrain-engine-2-regional.md)

## Configuration

The control is the revised M3 build te28 including the daylight adjustment on the working tree based on b4cfc8c4. Te29 adds M4, M5 and M6. Te30 adds the loose shoulder, mown grass geometry and a filter that avoids fetching surface finish when its contribution is zero. Keep these trials opt-in. All use AS 33 Me with the same flight parameters.

Build using Node 22.23.5 and Vite. Use the two approved local survey packs as in [M3](terrain-engine-2-m3-finish.md). The public build does not redistribute these files. For the offline asset rebuild put the 32 JPEGs in [manifest order](../../scripts/enlb-pbr.json) under their original names in a local directory and run `BASISU=/path/to/basisu node scripts/encode-enlb-pbr.mjs <directory>` with FFmpeg on PATH. Verify means.json against [surface means](../../src/rendering/babylon/te4-surface.js) after changes. The generated 16,315,451-byte atlas has 13 mip levels. Its 4K dimensions represent sixteen padded pages with 896 × 896 usable samples each. The source materials are [CC0 references](../../ATTRIBUTION.md#enlb-m4-physical-surface-pages), not surveyed Norwegian samples. Nineteen independent materials remain outside this prototype.

## Ground detail

[Grass clusters](../../src/scenery/terrain/clutter-templates.js) use eight crowns, 40 blades, a flower and an ear. The secondary grass layer occupies the existing herb batch and fades over a patch-dependent range of 19–29 m. [Woodland](../../src/scenery/terrain/ground-clutter.js) combines fern fronds, litter, a small cone and twig. Occasional deadfall is turned upright with buried forks forming root flares. These are inexpensive approximations. The planar synthetic 5 m meadow fixture changed from 532 to 584 instances and 34,280 to 32,548 submitted triangles before culling. This is not a frame-time result.

For te30 the [airfield grass](../../src/flight/bjorli-meadow.js) varies lay, drying and height across 2.8 m swaths and keeps the same vertex count. The [shoulder](../../src/flight/me-shoulders.js) replaces the continuous unlit strip with buried three-face stones over a scanned granular transition. The aggregate projection ends at the apron and paved strip. The runway contact plane, surveyed displacement and atmospheric relief are unchanged.

## Reproduction

```sh
flags=(--terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6)
node scripts/bjorli10-lowpass.mjs "$build" "$label-film" runway --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" "$label-river" river --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" "$label-west" meadow --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" "$label-run" runway --takram --sustained "${flags[@]}"
node scripts/m140-validation.mjs "$build" "$label-live" --native "${flags[@]}"
node --test tests/te[23456]-*.test.mjs tests/{bjorli-meadow,bjorli-flora,m93-ground,m20-geology,m21-geology,m42-cliffs,babylon-scenery-textures,terrain-flight,ground-clutter,terrain-adaptive,terrain-stream,terrain-tile-loader,ground-relief,m2-terrain,relief-detail,as33-flight,as33me-flight,babylon-sky,te3-forest-light}.test.mjs
```

Use unique labels and omit the last three terrain flags for te28. Native replay uses four 20 s legs with physics paused. The recorded pass and static images are visual checks only. The runway camera reaches 5 m above airport datum and the river camera reaches 5 m above mapped water. Grove follows the smoothed DTM10 farther west and checks the current mesh separately from the last successful in-square displacement. QA captured Grove on te29 using an isolated copy of that route check.

## Results

170 focused Node checks passed including both AS 33 variants, branch gating, deterministic clutter, adaptive terrain, ASTC and BC7 mip sizes. Hardware was an Apple M5 MacBook Air, 16 GiB, AC, lid open, Chrome 159.0.8154.113 with WebGPU at native 1280 × 800. Takram cinematic clouds, 38% low cover, 640 × 400 cloud resolve, 160 × 100 march, 832 × 520 mirror, two 1024 shadow maps.

| Runway replay | Thermal | FPS | Median / p95 / p99 / max ms | Over 25 ms | Worst 10 s FPS | Result |
| --- | --- | ---: | --- | ---: | ---: | --- |
| te28 | nominal → fair | 59.62 | 16.7 / 16.8 / 16.8 / 50 | 29 | 58.9 | Fail |
| te29 | fair → fair | 58.33 | 16.7 / 16.8 / 33.4 / 83.4 | 119 | 55.9 | Fail |
| te30 | fair → fair | 57.82 | 16.7 / 16.8 / 33.4 / 66.7 | 156 | 56.5 | Fail |

The final four runway legs averaged 57.95, 58.00, 57.70 and 57.60 FPS. All three benchmark runs missed the native gate. These were sequential captures on a passively cooled machine. Different initial thermal states and streaming activity prevent isolating the cost of the material changes from the FPS differences alone.

## Visual review

The original te29 short grass delta looked small at the closest fixed runway pose. Mean absolute adjacent linearized sRGB luminance difference increased from 0.02102 to 0.02158 over pixels (40, 475) to (730, 755) using exclusive right and bottom bounds. Te30 added alternating lay, visible cut seams and more variation in stem height. The river pass showed fine gravel, shelves and a softer transition into the stones. Repetition is still visible on the bank plants. Te29 Grove at x about −1.54 km showed a clearer layer of leaf litter and shoots under the trees than te28. Its near mesh had no current M2 geometry. A prior displacement count remained in the last published statistics. Use the current mesh for this route.

The initial te30 runway recording overlapped another visual capture and had incomplete crowns on the left. Its longest recording gap exceeded a second, so it is excluded from the review footage. The river recording had 515 packets with a maximum 134 ms gap. Never infer frame rate from these recordings.

## Live flight and release decision

The native te30 AS 33 Me live flight covered 2.32 km in 63 seconds through exterior, cockpit and exterior views. Its 3,707 frames averaged 58.83 FPS with 16.7 / 16.8 / 33.3 / 66.7 ms median, p95, p99 and maximum. The first ten seconds were slowest at 54.4 FPS. The three legs averaged 57.00, 59.76 and 59.72 FPS. There were 65 frames over 25 ms and three over 50 ms. Native resolution held, the thermal state was fair at both ends and the M4 atlas was bound with zero browser errors. The performance assertion failed.

Do not promote this experiment to the default. The tests cover selected approaches and a western transect rather than every road and bank, aircraft contact on every surface, hour-long thermal behaviour or another GPU. The M6 appearance envelope is limited to Bjorli. Do not infer a simulator-wide rollout, class coverage for all nineteen materials or MSFS parity. Profile the first exterior leg and terrain publications under matched thermal conditions before assigning a cause to missed frames.

The isolated repeat te30solo used the same production build and camera. The recording had 547 packets, maximum gap 109 ms. The left crowns recovered in the five-metre still. This does not exclude intermittent streaming issues. In the same near grass rectangle the adjacent luminance difference was 0.02199 and mean luminance changed from 0.13408 to 0.13151. At middle distance the adjacent difference changed from 0.02026 to 0.02001, indicating a change of pattern without a measurable gain in fine contrast there. The mean of the runway control rectangle (1100, 410) to (1240, 545) stayed 0.13810. All four pairs in the local review page decoded at 1280 × 800 in Chrome and both recordings loaded.

## Follow-up

This record covers the original eight-set trial through te30. For the sixteen-set atlas, revised tree templates and separate 5 m grove route, see the [forest comparison](terrain-engine-2-forest.md). Rebuild the new atlas and shader together.
