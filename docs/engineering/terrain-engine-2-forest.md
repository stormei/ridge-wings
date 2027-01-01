# ENLB forest and ground comparison

31 December 2026 · [ADR 0012](adr/0012-enlb-forest.md) · [Previous trial](terrain-engine-2-m456.md)

## What changed

- M4 uses 16 [Poly Haven CC0](https://polyhaven.com/license) surface sets with 64 inputs, including new needle litter, leaves, sparse grass, mud, rock, two grades of loose stone and dry soil. The [material table](terrain-engine-2-m4-shader.md) distinguishes the 19 appearance targets from the source scans. Asphalt retains the road path. The scans are proxies, with no claim of local provenance. The 8192 × 4096 KTX2 file contains 14 levels and occupies 36,104,182 bytes on disk. Each tile has an 896 px core and 64 px gutters. Inspect both surface classification and filtering before changing tile scale.
- M5 keeps the existing physical stumps, fallen limbs, ferns and meadow placement over the revised substrate. The M4 shoreline uses the expanded library for sediment and stone. The material path selects up to two layers with up to four atlas reads for ground and four for the bank path, excluding existing imagery. This is a source-level count. Divergent fragments can still be expensive.
- M6 changes near and middle spruce, birch and pine [geometry](forest-m6-geometry.md), clump normals, crown depth cues and transitions. Natural tree templates are shared throughout an enabled Bjorli flight. The [regional appearance mask](terrain-engine-2-regional.md) covers the 10 km square with feathered edges. The high-resolution geometry remains local to the original kilometre square. Tree placement and aircraft parameters are unchanged.
- Te31 combined the new templates, revised sunlight response and surfaces. Te32 adds sun-facing and radial depth estimates using the existing lighting varying. The effect attenuates direct light in the interior while preserving exposed tips. No ray tracing or extra texture fetch is involved. See [research](research/VEGETATION.md).

## Visual check

The forest review follows a 96 m grove opening outside the inner survey square. The camera uses 601 scripted poses at 5 m above DTM10 over 20 seconds. This is model-relative clearance with paused physics. It cannot establish clearance from individual trees, the refined mesh or measured ground. The runway route uses the strip reference. The live run is a separate JSBSim flight.

Matched frames 195, 450 and 585 show a more layered central conifer and more distinct whorls in the revised stand. In frame 195 the 10th, 50th and 90th percentiles of linearized sRGB luminance in x [540,766), y [275,527) were as follows.

| Revision | p10 | Median | p90 |
| --- | ---: | ---: | ---: |
| te30 control | .0635 | .1576 | .2415 |
| te31 | .0750 | .1599 | .2416 |
| te32 | .0511 | .1350 | .2250 |

The crop includes gaps and different silhouettes. These are rendered image values, unrelated to measured outdoor illuminance. Te32 darkens the middle of the distribution compared with te31. Fine edges still stipple against bright sky, some birch clusters look angular and pine tips can be pale. The te32 recording contains 599 packets with a maximum presentation gap of 69 ms. Use the stills to judge detail. Video cadence is independent of the timing checks.

## Reproduction

Use Node 22.23.5. The packed atlas is included. To regenerate it use `node scripts/encode-enlb-pbr.mjs "$sourceDir"` with all 64 verified JPEGs in the [manifest](../../scripts/enlb-pbr.json). Build with Vite and include both approved local survey binaries as in [M3](terrain-engine-2-m3-finish.md). The runs used a separate build under tmp/p1 with public cloned into it and the two local enlb*.bin files copied from tmp/te2m2/field1 into terrain/te2. Keep those files local.

```bash
build=tmp/p1/te32
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 )
node scripts/bjorli10-lowpass.mjs "$build" te32forest forest --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te32run runway --takram --sustained "${flags[@]}"
node scripts/m140-validation.mjs "$build" te32live --native "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te32grove forest --takram --sustained "${flags[@]}"
node scripts/forest-review.mjs te30forest te32forest
```

Run the recordings with fresh labels and a fresh review directory. The comparison requires a matching te30forest recording using the same camera driver against the retained te30 build. Keep captures and reports in ignored tmp storage.

## Timing

Apple M5 MacBook Air, 16 GiB, AC, lid open, Chrome 159.0.8154.113, WebGPU, native 1280 × 800, AS 33 Me. No capture during timing. Each replay runs four 20 s legs. Live flight uses exterior, cockpit and exterior for 21 s each. The gate requires at least 59.5 fps overall, worst 10 s at least 58 fps, p99 at most 17.5 ms, at most 0.5% above 25 ms and maximum at most 50 ms.

| Scenario | Mean fps | Worst 10 s fps | p95 ms | p99 ms | Max ms | Frames >25 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| te30 runway | 57.82 | 56.5 | 16.8 | 33.4 | 66.7 | 156 / 4626 |
| te32 runway | 54.83 | 50.3 | 33.3 | 50.0 | 133.3 | 344 / 4387 |
| te30 live | 58.83 | 54.4 | 16.8 | 33.3 | 66.7 | 65 / 3707 |
| te32 live | 57.97 | 51.4 | 16.8 | 33.4 | 99.9 | 109 / 3653 |
| te32 grove | 59.58 | 58.3 | 16.8 | 16.8 | 50.0 | 33 / 4767 |

All three te32 runs bound the expanded M4 atlas and reported zero browser errors. Thermal state was fair at the start and end. The grove alone met all timing criteria except the share over 25 ms (0.69%). Its four legs averaged 59.85, 59.70, 59.70 and 59.05 fps. The live legs averaged 54.86, 59.62 and 59.43 fps. Runway pacing and live flight regressed in these samples. The single runs do not isolate a cause. Keep the trial off by default.

## CPU checks

The M6 survey cache grows from 65,536 to 262,144 entries. For the runway, hits increased from 6.44 million to 10.33 million while misses fell from 13.87 million to 7.44 million. The number of requests varies with streaming. A separate warmed 60,000-root synthetic fixture measured median 5.20 ms versus 2.94 ms over 20 iterations. The adaptive geometry path also skips the old height query at full replacement weight. In 20,000 Rauma and 20,000 airfield fixture samples the heights matched exactly, with 27,685 redundant lookups avoided. These checks do not measure frame rate.

## Instrumented runway diagnosis

A separate run substituted `--stalls` for `--sustained` in the runway command. GPU timestamps recorded landscape and clouds at median 13.17 ms and p95 14.75 ms over 3,279 samples. ENLB lake reflection cost median 7.34 ms and p95 9.18 ms over 534 samples. Forest billboard depth alone cost median 0.13 ms. The landscape pass includes forest rasterization. The trace cannot attribute the entire cost to trees. Pass medians are not synchronized frame totals.

The trace itself changed pacing substantially. Of 1,311 intervals above 25 ms, 191 had CPU time above budget and 1,120 were unresolved. The 603 intervals scheduling water included 189 misses. Reflection work alone cannot explain the observed misses. Isolate landscape fragment cost and reflection draw lists in separate tests while preserving native resolution and identical silhouettes. Keep the existing mirror refresh, density and quality settings until a matched comparison verifies a replacement.

## Regression checks

205 passed with no skips. The local comparison passed Chrome decode checks for all ten stills and both 1280 px wide WebM streams.

```bash
node --test --test-concurrency=3 tests/te[23456]-*.test.mjs tests/{tree-survey,bjorli-forest,m126-forest,m131-forest-output,vegetation-batches,vegetation-lod,vegetation-cinematic,vegetation-crown-atlas,vegetation-colour,vegetation-species,bjorli-meadow,bjorli-flora,m93-ground,m20-geology,m21-geology,m42-cliffs,babylon-scenery-textures,terrain-flight,ground-clutter,terrain-adaptive,terrain-stream,terrain-tile-loader,ground-relief,m2-terrain,relief-detail,as33-flight,as33me-flight,babylon-sky,te3-forest-light}.test.mjs
git diff --check
```
