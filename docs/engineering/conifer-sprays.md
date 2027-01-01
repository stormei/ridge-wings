# Forked spruce and pine sprays · te47

[Decision](adr/0020-conifer-sprays.md) · [Prior measurements](conifer-needles.md) · [Source and species limits](enlb-norway.md)

## What changed

All sites use the same eight revised middle-distance conifers. The 94 stem-connected boughs have a second ridge station and an asymmetric split leading into the terminal tuft. Spruce branches drop before turning upward and pine forks rise. Each closed spray has seven vertices and ten triangles. Scan points constrain their orientation and spread. Individual twigs are inferred. The close models and distant projection banks are unchanged.

The matched right edge of frame 585 shows more separation at the ends of sprays. Some branches still read as solid clusters, especially on the skyline. The geometry viewer uses neutral lighting without the flight needle cutout or wind. The recording shows the actual flight materials.

| Measurement | te45 | te47 |
|---|---:|---:|
| Mean triangles including wood | 99 | 135.5 |
| Estimated fragments per covered pixel | 3.324 | 3.201 |
| Spruce silhouette error | 22.41% | 21.81% |
| Scots pine silhouette error | 23.10% | 22.84% |

The last two rows use symmetric difference divided by union over 54 new directions after selecting the mesh. The previous 16 angles informed selection. The overlap estimate excludes wood, cutouts and scene occlusion. Neither metric predicts GPU time.

## GPU work

The forest pass shares previous-frame depth minima already produced for scenery. It tests the box surrounding a fully animated crown against every covered depth cell, with the same motion guard and 8% depth margin used by distant trees. The nearest face must clear 300 m. Missing history, incomplete coverage or missing bounds keep the tree. Mirror visibility bypasses the main depth test. This adds no CPU readback in flight.

The shader interpolates fewer fields, reconstructs the view vector and checks an upper bound on alpha before sampling the secondary view. A synthetic atlas fixture skipped 30,899 of 70,498 secondary lookups with zero false rejections. This is a shader fixture, separate from the timing measurements.

## Reproduction

Use the [te41 scan extraction](enlb-norway.md), retain the te45 control build and its te45final recording, then run the following. After baking, build tmp/p1/te47 with the same Vite settings and local field1 terrain binaries as the control. Use fresh report labels on reruns. The optional inspection viewer builds into the ignored preview only.

```bash
node scripts/bake-botanical.mjs
node scripts/bake-botanical.mjs --check
node scripts/conifer-fit.mjs tmp/p1/te45 public
node scripts/forest-overdraw.mjs --fixed tmp/p1/te45 public
build=tmp/p1/te47
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs "$build" te47final forest --takram "${flags[@]}"
node scripts/forest-review.mjs te45final te47final --geometry
node scripts/bjorli10-lowpass.mjs "$build" te47five runway --takram "${flags[@]}" --sustained --runway-five
node scripts/bjorli10-lowpass.mjs "$build" te47grove forest --takram "${flags[@]}" --sustained
node scripts/forest-sites.mjs "$build" default47 molde bjorli schanis
```

```bash
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m76-rendering,m92-forest,m123-instances,bjorli10-trial,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs') tests/babylon-cinematic-land.test.mjs $(rg -l 'scenery-depth.js' tests --glob '*.mjs')
node scripts/conifer-depth.mjs http://127.0.0.1:4287/
node scripts/m76-visibility.mjs http://127.0.0.1:4287/
```

The bake matched, 299 tests passed and Chrome on Apple WebGPU passed seven mesh-depth readbacks and the legacy visibility test. The latter now writes density at the actual uniform offset and tests the current 168 m grass cutoff plus the 2 m guard. The first build passed default launches at Bjorli, Molde and Schänis. These high-altitude launches check asset delivery and distant rendering.

## Frame timing

Apple M5 MacBook Air, 16 GiB, AC power, lid open, Darwin 25.6.0, Chrome 159.0.8154.113, Metal WebGPU, native 1280 × 800, Node 22.23.5. AS 33 Me scripted camera with physics paused, four uninterrupted 20 s legs. Centreline height is 5 m above the flat runway and grove height is 5 m above DTM10. The gate requires mean ≥59.5 fps, worst 10 s ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% of intervals above 25 ms.

In a separate inspection the hardware reported shared indirect draws and active depth testing. Direct submissions still included 2,386 and 2,946 triangle trees in small batches. The second build keeps one to three close botanical instances on the shared GPU stream. This avoids changing bindings as counts cross four. Capacity, unsupported devices and other fallback rules remain in force. Repeat the two timing commands with te47bfive and te47bgrove. The recorded comparison predates this submission change and uses the same geometry and materials.

| Route | Mean fps | Worst 10 s fps | p99 ms | Max ms | Over 25 ms |
|---|---:|---:|---:|---:|---:|
| te47 runway | 58.14 | 54.0 | 33.4 | 83.3 | 123 / 4652 |
| te47 grove | 59.73 | 58.5 | 16.8 | 83.4 | 18 / 4779 |
| te47b runway | 59.23 | 56.5 | 33.2 | 66.8 | 49 / 4742 |
| te47b grove | 59.34 | 57.6 | 33.2 | 66.6 | 49 / 4748 |

All four timing runs had zero recorded browser errors and fair thermal status at both endpoints. None met the sustained gate. The second build reduced the observed number of long intervals on the runway but increased it in the grove. Both second runs had around 1% over 25 ms. The previous te45 centreline recorded 59.58 fps and 31 long intervals, so a runway improvement over that build is unproven. These are presentation intervals. Attributing each miss to the GPU requires synchronized timing evidence. Browser checks were sequential for the measured runs. Disk space was low on the host and other workloads were uncontrolled.

The comparison loaded both 1280 px recordings and all eight geometry pairs in Chrome. The neutral geometry still shows polygon outlines. This is a simplified volume for each spray, not a reconstruction of every branchlet.
