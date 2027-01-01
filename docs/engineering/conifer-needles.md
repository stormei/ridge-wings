# Spruce and Scots pine · te45

[Decision](adr/0019-conifer-needles.md) · [te44 reference](conifer-boughs.md) · [Source and species limits](enlb-norway.md)

## Visual changes

The shared middle-distance botanical models now have asymmetric swept boughs and rounded lighting normals. Needle patterns follow each arm and open toward the tips as the projected tree grows from 18 to 65 pixels. Standard and cinematic paths reuse the existing two texture lookups. In the matched 585 frame the right-hand clearing shows more daylight through some crowns. Faceted lobes are still visible. The neutral geometry viewer omits the flight cutout, wind and atmosphere.

The bake fits twelve directions. The original six training angles and sixteen independent angles produced the following silhouette mismatch (symmetric difference divided by union).

| Species | Original angles te44 → te45 | Independent te44 → te45 |
|---|---:|---:|
| Spruce | 20.94 → 19.73% | 23.33 → 22.30% |
| Pine | 18.93 → 18.29% | 23.62 → 23.54% |

Pine changed little on independent views. Across 64 fixed views the offline raster estimate fell from 3.527 to 3.324 overlapping fragments per covered pixel. Mean covered area fell from 661 to 652 pixels. This excludes wood, alpha tests and scene occlusion. The mean remains 99 triangles including wood.

## Runway work

The te44diag45 diagnostic saw 1,010 intervals above 25 ms in 3,766 frames. Only 52 of these had CPU work over budget. The final GPU sample window showed landscape with clouds at 12.52 ms median and 14.09 ms p95, with active reflections at 7.80 and 10.68 ms respectively. These separate distributions cannot identify the cause of individual missed frames. Timing runs below omit tracing.

The main and mirror passes draw solid scenery ahead of cutout forest tiers, keeping material batches within each tier. Conservative mesh envelopes and projected fan bounds tighten culling. Shared indirect mesh draws with distinct pass IDs compact the camera and mirror separately. The fallback retains union visibility. Density, distances, reflection schedule and flight model are unchanged.

## Reproduction

Use the [te41 scan extraction](enlb-norway.md), retain the te44 control build and its te44final recording, then run the following. After baking, build tmp/p1/te45 with the same Vite settings and local field1 terrain binaries as the control. Use fresh report labels on reruns. The optional inspection viewer builds into the ignored preview only.

```bash
node scripts/bake-botanical.mjs
node scripts/bake-botanical.mjs --check
node scripts/conifer-fit.mjs tmp/p1/te44 public
node scripts/forest-overdraw.mjs --fixed tmp/p1/te44 public
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m76-rendering,m92-forest,m123-instances,bjorli10-trial,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs')
build=tmp/p1/te45
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs "$build" te45final forest --takram "${flags[@]}"
node scripts/forest-review.mjs te44final te45final --geometry
node scripts/bjorli10-lowpass.mjs "$build" te45five runway --takram "${flags[@]}" --sustained --runway-five
node scripts/bjorli10-lowpass.mjs "$build" te45grove forest --takram "${flags[@]}" --sustained
node scripts/bjorli10-lowpass.mjs "$build" te45run runway --takram "${flags[@]}" --sustained
node scripts/forest-sites.mjs "$build" default45 molde bjorli schanis
```

With the te45 preview running, use `node scripts/m126-webgpu.mjs http://127.0.0.1:4285/` for the eight GPU readbacks. The synthetic boundary tree moves to x = 22 m, between the tighter quad and fan limits. Both retained projection shapes reject the old x = 38 m point. The botanical bake check, 284 focused tests and all eight GPU cases passed. Chrome decoded both 1280 px recordings and the geometry viewer loaded all eight model pairs.

## Frame pacing

Apple M5 MacBook Air, 16 GiB, AC, lid open, Darwin 25.6.0, Chrome 159.0.8154.113, Metal WebGPU, 1280 × 800 native, Node 22.23.5. AS 33 Me, physics paused, four uninterrupted 20 s legs per timing run. The 96 m forest path uses 5 m above DTM10. The 660 m centreline uses 5 m above the flat runway reference. The historical verge route descends from 41 m to 5 m and climbs out. Recording and diagnostic tracing are separate.

The unchanged gate requires mean ≥59.5 fps, worst 10 s ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% of intervals above 25 ms.

| Build and route | Mean fps | Worst 10 s fps | p99 ms | Max ms | Over 25 ms |
|---|---:|---:|---:|---:|---:|
| te44 centreline (previous session) | 57.33 | 55.2 | 33.4 | 66.7 | 184 / 4587 |
| te45 centreline | 59.58 | 57.7 | 16.8 | 50.1 | 31 / 4768 |
| te44 grove (previous session) | 59.81 | 59.2 | 16.8 | 50.0 | 14 / 4786 |
| te45 grove | 58.54 | 51.4 | 33.3 | 66.6 | 114 / 4684 |
| te44 descending (previous session) | 56.73 | 54.4 | 33.4 | 116.6 | 204 / 4539 |
| te45 descending | 50.27 | 39.7 | 50.1 | 116.7 | 626 / 4022 |
| te44 descending paired | 50.40 | 42.3 | 50.1 | 83.4 | 631 / 4033 |
| te45 descending paired | 52.89 | 48.1 | 50.0 | 100.0 | 454 / 4232 |
| te45 grove repeat | 59.45 | 57.8 | 16.8 | 50.0 | 42 / 4757 |

For the paired runs substitute tmp/p1/te44 with te44pair45 and tmp/p1/te45 with te45pair45 in the descending command, then repeat the forest timing as te45repeat. Thermal state was fair at both endpoints for each current run. All retained timings missed the gate. Concurrent host workloads varied and the paired runs differed in resident tree counts. A faster paired mean cannot establish a fix. The descending route still needs synchronized pass-level GPU and presentation timing.

A discarded experiment (te46) also split distant billboard output, allocating another 7 MiB of vertex capacity. It produced 54.37 fps descending, 56.04 on the centreline and 59.05 in the grove. Its mixed results did not justify retaining the additional buffers.

Default Chrome WebGPU launches passed at Molde, Bjorli and Schänis. These high-altitude views exercise distant trees. The low pass and geometry viewer cover the revised middle-distance branches.
