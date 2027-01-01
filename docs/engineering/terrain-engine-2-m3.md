# Bjorli M3 · Ground materials and vegetation

**31 December 2026 · Experimental** · [ADR 0009](adr/0009-enlb-materials.md) · [Adaptive M2 control](terrain-engine-2-adaptive.md) · [Visual criteria](VISUAL_QUALITY_CRITERIA.md) · [Performance budget](PERFORMANCE_BUDGET.md)

The [M3 follow-up](terrain-engine-2-m3-finish.md) covers te27, revised conifer lighting, foliage geometry and the river mineral atlas. This original report records te25.

## Scope and evidence

The trial covers a 1,000 m square centred on the ENLB departure origin. It uses the [survey](terrain-engine-2.md), [adaptive geometry](terrain-engine-2-adaptive.md), mapped cover, existing licensed scans and tree inventory. The local [material](research/TERRAIN_MATERIALS.md) and [vegetation](research/VEGETATION.md) reviews provide the qualitative reference. Matching the visual quality of MSFS 2024 remains an aspiration. No direct paired simulator capture or local plant photometry was available.

The control te23 includes adaptive M2. Before M3 work the tracked diff and untracked inventory were recorded under tmp/te2m3 on the working tree based on b4cfc8c4. Pilot build te24 showed an unconvincingly uniform farm field across the river. The general planting exclusion includes agricultural polygons. The final te25 trial uses the mapped crop channel separately and reduces the visibility of wheel tracks beside the runway. Both survey binaries are unchanged. No new assets, network calls, flight model, ground contact, water level or atmospheric changes.

- [Ground response](../../src/rendering/babylon/te3-ground.js) uses the existing land mask and survey at the site, two scales of the existing detail map, and scanned grass, gravel and litter. Scan height and soil exposure affect colour, roughness and differentiated relief. Mower paths follow the runway at an inferred 2.8 m pitch. Parcel cutting follows the existing polygon axis. Damp moss, humus and dry litter cover the forest floor. The bank varies with slope, wash and dampness. The mask fades across the outer 35 m.
- [Meadow and understory](../../src/scenery/terrain/ground-clutter.js) use six-root grass tufts with seed heads and flowers, plus a separate fern. The 68 and 55 triangle templates replace existing herbs across a 62 m transition. Cell candidate and refresh limits stay at 18 and 14. Instance slots across the batches fall from 19,494 to 19,377. Up to two more draws and increased meadow triangle counts are possible.
- [Forest](../../src/scenery/vegetation/habitat.js) changes crown width and baked exposure, groups heather and low grass, and replaces one of three close tree forms for spruce, pine and birch. The 48 m transition or authored placements can require up to three extra page types. [Shore vegetation](../../src/scenery/bjorli/te3-riparian.js) places curved sedges and forked willows in broken bands, retaining the mineral geometry, batching and clearances. These choices express plausible local habitats. They do not survey individual plants.
- The [trial switch](../../src/scenery/bjorli/te3-trial.js) needs location=bjorli, terrainV2=1, terrainM2=1 and terrainM3=1. Add terrainDetail=1 for the full substrate. Without detail the plant changes can still run. Arrival terrain keeps its previous material. Missing survey data suppresses the measured contribution. The strip, bank and plant treatments can follow their independent masks. The reference harness rejects missing fields and unbound materials. Reload without terrainM3 for adaptive M2.

## Reproduction

Use Node 22.12 or later on the 22 line and Chrome with hardware WebGPU. Start with the archived te23 build, stills, recordings, live run and locally permitted survey packs from the [M2 workflow](terrain-engine-2-adaptive.md). Use new output labels for another session. Keep provider data, survey derivatives, builds, captures and reports in ignored local storage.

```sh
npm run build -- --outDir tmp/p1/te25
mkdir -p tmp/p1/te25/terrain/te2
cp tmp/te2m2/field1/enlb*.bin tmp/p1/te25/terrain/te2/
node --test --test-concurrency=3 tests/{departure-prime,exterior-queue,probe-bands,babylon-pmrem,babylon-as33-performance,babylon-frame-budget,lowpass-pacing,gpu-flow,terrain-flight,tree-survey,as33-flight,as33me-flight,stall-profile}.test.mjs tests/*terrain*.test.mjs tests/bjorli10*.test.mjs tests/te2-*.test.mjs tests/regional-manifest.test.mjs tests/babylon-scenery-textures.test.mjs tests/foundation-sim.test.mjs tests/m3-visual-ground.test.mjs tests/ground-relief.test.mjs tests/bjorli-shores.test.mjs tests/ground-clutter.test.mjs tests/m17-river.test.mjs tests/te3-*.test.mjs tests/{bjorli-forest,bjorli-vegetation-budget,m126-forest,m131-forest-output,vegetation-species,vegetation-lod,vegetation-batches,vegetation-colour,vegetation-motion,vegetation-spacing,vegetation-sr16}.test.mjs
node scripts/te2-mesh-audit.mjs tmp/te2m2/field1/enlb-geometry-v1.bin
npm run test:foundation -- --webgpu
npm run test:babylon
npm run typecheck:water
npm run test:water
npm run test:ls8
```

Keep timing separate from recordings and headless tests. Pacing failures return nonzero after writing reports. Continue collecting the remaining runs. Comparison checks the 1 m field hashes, camera path, quality settings, actual material binding, adaptive mesh and order. The gallery uses FFmpeg to add seek tables to copies of the recordings.

```sh
control=(--terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2)
trial=("${control[@]}" --terrain-m3)
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te23 m3ctrl1 runway --takram --sustained "${control[@]}"
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te25 bjorli-bank te25 --geometry-detail "${trial[@]}"
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te25 bjorli-rauma te25 "${trial[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te25 te25river river --takram "${trial[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te25 te25film runway --takram "${trial[@]}"
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te25 bjorli-airfield te25 "${trial[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te25 te25run runway --takram --sustained "${trial[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te25 te25return runway --takram --sustained "${trial[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te23 m3ctrl2 runway --takram --sustained "${control[@]}"
caffeinate -s node scripts/m140-validation.mjs tmp/p1/te25 te25live --native "${trial[@]}"
node scripts/te2-reference.mjs te23 te25 survey1 m3-review te25return m3ctrl2 --materials m3ctrl1 --seekable
node_modules/.bin/vite preview --host 127.0.0.1 --port 4193 --strictPort --outDir tmp/bjorli10
```

## Automated and independent checks

The production build and 367 focused tests passed on Node 22.23.5. The foundation command stopped after 426/428, before its browser stage. The standalone Babylon suite passed 185/188. The five failures match the saved M2 names in m2-render, m35-region, babylon-ridge-light and two babylon-temporal checks. Water type checking, 42 water tests and 8 LS8 tests passed. The mesh audit still reported 8,022 bank samples with mean error about 5 mm relative to the dense visual reference.

An independent Node audit used the local scripts under tmp/te2m3/qa. It checked 120 Babylon NullEngine shader compositions and binding transitions across six layouts, two profiles, five flag combinations and two builds. Only the detailed survey material changed. Both variants have the same sampler lists, plugin varyings and texture sampling expression counts, 52 standard and 61 cinematic. This static count excludes extra arithmetic and gives no GPU time estimate.

Across 36 canopy tiles and 36 understory tiles on a constant test surface using local SR16 and WorldCover, 7,066 canopy rows changed appearance. Tree positions, heights, species and rejection counts were stable. All 28,514 outside rows matched. An adaptive DTM fixture with a constant green thumbnail recorded 29,991 meadow and fern placements with no sampled runway, apron or channel violations. At 32 m above the ground near the Rauma, estimated visible clutter dropped from 7,783 to 6,047 triangles. Across 17 overlapping shoreline cells plant geometry fell from 77,732 to 72,230 triangles. The fixture omits asynchronous game exclusions and parent stitching. These are CPU checks, separate from the browser counts.

## Low-pass inspection

The fixed review uses 21 June at 14:00, 12 kt wind, fair atmosphere, cinematic volumetric clouds, high trees, a 69° horizontal field of view and 1280 × 800 pixels. The camera tracks cover 660 m along the runway at 5–41 m above airfield datum and 404 m east along the river at 5–31 m above the mapped water. Both tracks remain inside the reference square. The AS 33 Me is the selected aircraft. These views isolate the landscape and pause flight physics.

On the approach the mown margin can be followed along the strip. Lower down, pale seed heads and tufts are interspersed with worn paths. The markings are still regular in places and some tree trunks stand in relatively bare soil. Across the Rauma the revised crop response breaks up the green with patches of dry grass along the mapped axis. On the opposite side, openings show more vegetation beneath the crowns. The high gravel cut still appears uniform in sections, especially near the bend where several conifers merge in shadow. Some close river plants reveal their cutout construction. The visit does not establish continuity at every edge of the square.

The WebM recordings target 30 FPS for 20 seconds. The candidate river and runway clips contain 462 and 498 video packets, compared with 488 and 522 for te23. Packet timestamps show gaps up to 258 and 140 ms in the candidate captures. Use them for visual inspection only. Unrecorded measurements follow.

## Native WebGPU measurements

Apple M5, 16 GiB, Darwin 25.6.0, lid open, AC power, Chrome 159.0.8154.113. Native 1280 × 800, cloud buffers 640 × 400 with 160 × 100 marching, 832 × 520 reflection, instanced forest and two 1024 shadow maps. The normal gate requires mean ≥59.5 FPS, P99 ≤17.5 ms, at most 0.5% of intervals over 25 ms, maximum ≤50 ms and every full 10 s window ≥58 FPS. The four 80 s runway sessions use four 20 s legs each. The 63 s live sessions alternate exterior, cockpit and exterior for 21 s each and leave the square. The M2 live result comes from the previous session. The RTX 5070 Ti and hour-long residency test remain unmeasured.

| Run | Thermal start → end | Intervals | FPS | Median / P95 / P99 / maximum ms | Over 25 / 33.33 ms | Worst 10 s FPS | Leg FPS | Gate |
| --- | --- | ---: | ---: | --- | --- | ---: | --- | --- |
| m3ctrl1 | nominal → fair | 4717 | 58.95 | 16.7 / 16.8 / 33.3 / 66.7 | 76 / 32 | 56.4 | 59.90 / 59.60 / 59.15 / 57.15 | Fail |
| te25run | fair → fair | 4478 | 55.97 | 16.7 / 33.3 / 49.9 / 83.3 | 255 / 121 | 51.6 | 54.06 / 56.55 / 56.10 / 57.15 | Fail |
| te25return | fair → fair | 4460 | 55.74 | 16.7 / 33.3 / 49.9 / 83.4 | 281 / 120 | 53.1 | 54.36 / 56.85 / 56.80 / 54.95 | Fail |
| m3ctrl2 | fair → fair | 4308 | 53.84 | 16.7 / 33.3 / 50.0 / 83.2 | 406 / 196 | 46.0 | 48.46 / 55.20 / 55.50 / 56.20 | Fail |
| te23live | fair → fair | 3639 | 57.75 | 16.7 / 16.8 / 33.4 / 83.3 | 127 / 53 | 52.2 | 54.24 / 59.67 / 59.34 | Fail |
| te25live | fair → fair | 3622 | 57.48 | 16.7 / 16.8 / 33.4 / 83.3 | 142 / 60 | 51.3 | 54.58 / 59.34 / 58.53 | Fail |

The M3 runway mean was **55.85 FPS** against **56.40 FPS** on M2. Paired changes were −2.99 and +1.90 FPS. The mean difference of −0.54 FPS was smaller than the 5.11 FPS spread between controls. Neither a reliable speedup nor a reliable cost estimate follows from the pair. Both M3 sessions had 38 intervals over 25 ms at 4–6 s into each 20 s leg combined, and 41 and 39 at 14–16 s. The return control also had 58 and 51 misses in those two windows. This suggests a useful repeated window for profiling without assigning a cause. The live M3 session covered 2,324 m with no reported browser errors. Neither test sustained 60 FPS.

Both M3 replays ended with one uncommitted atlas stage, 35/36 and 36/37 respectively, with zero reported stage failures or fallback uploads. The live flight ended with 29/33 committed. The last replay mesh had 178,536 triangles and 42,113 in the last nonempty main selection. Sampled JS heap peaks were 2,017 and 2,331 decimal MB on M3, excluding unreported native allocations. No memory plateau or GPU attribution is inferred.

## Decision

Keep M3 opt-in. The [comparison page](../../scripts/te2-review.html) was checked in Chrome with eight matched image pairs, four recordings, a draggable divider, seek across builds at 7.5 s, all four map layers and six timing rows. The comparison command writes the gallery and returns a failing pacing status. Preserve the full quality profile. Next isolate terrain publication and reflection submission around the two repeatable windows, with GPU diagnostics kept separate from native measurements. Revisit thin foliage, dark conifers and uniform gravel in the same waterline view before regional rollout.
