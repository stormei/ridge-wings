# Spruce outlines and primary needle sprays · te49b

[Decision](adr/0022-primary-spruce.md) · [Prior measurements](secondary-needles.md) · [Source and species limits](enlb-norway.md)

## Visible changes and scope

The standard and cinematic forest paths share eight refitted middle-distance conifers. A second ridge point lets the outer branch bend independently of the inner branch. Corner-angle weighting softens the transition between faces. The final pack has 49 spruce and 42 pine primary boughs across four forms of each species. Two secondary shoots attach to each bough, for 182 total versus 196 in te48.

Each primary now samples a photographic fir mask, relief and pigment instead of filling the entire central lobe. The photographic fir is a proxy for both species. The scan constrains crown shape. The branches, attachment positions and needle paths are inferred. Primary U stores the whorl number plus signed lateral position. V stores progress along the branch, including the original shoulder anchors. A tapered leader and two curved ribs keep joints connected where the photograph is transparent.

The first viewer inspection showed thick straight stems tracing the triangle edges. The final variant bends them into the spray and reduces their width. The matched exit frame shows more broken-up edges across the stand. Straight segments can still be seen on enlarged single boughs. The inspection viewer shows bare primary geometry for te48 and photographic cutouts for te49b. Disable textures for a geometry comparison. Both boughs use the same group number but the fit can move a group. Use the flight recording to compare actual materials at distance.

## Independent geometry checks

The independent check used 75 new views per form after the fit was frozen, with the projected tree 52 pixels tall. Each percentage measures the mismatch between the projected geometry and the Norwegian scan divided by their union. It excludes wood, wind, needle masks and terrain. All eight variants improved. These projections differ from the training and validation directions in earlier reports.

| Species | te48 | te49b | Relative decrease |
|---|---:|---:|---:|
| Norway spruce | 24.57% | 21.42% | 12.8% |
| Scots pine | 22.83% | 20.71% | 9.3% |

All 32 other mesh templates and the three projection banks were unchanged. Average conifer cost rose from 189.5 to 200 triangles including wood. Across 64 fixed views before mask rejection, estimated hits per covered pixel changed from 3.312 to 3.302. The offline 64-pixel mask approximation rejected 40.6% of primary samples and 46.5% of secondary samples. Overlapping surfaces mean these rates do not measure lost crown area or GPU time.

## Submission

The shared forest compactor can use up to eight spare slots for compact ground-cover pages. Tree meshes get first access. The GPU checks guarded fade distance and the side planes using a wind and slope envelope verified against the template. The mirror evaluates its own visibility. Unsupported layouts retain direct drawing. The hardware fixture checked both views, slopes and both sides of the three guarded fade thresholds. No render scale, density, distance or reflection settings were lowered.

## Reproduction

Use the [te41 scan extraction](enlb-norway.md), retain the te48 control build and its te48final recording, then run the following. After baking, build tmp/p1/te49b with the same Vite settings and local field1 terrain binaries as the control. Use fresh report labels on reruns. The optional inspection viewer builds into the ignored preview only.

```bash
node scripts/bake-botanical.mjs
node scripts/bake-botanical.mjs --check
node scripts/primary-silhouette.mjs tmp/p1/te48 public
node scripts/forest-overdraw.mjs --fixed tmp/p1/te48 public
build=tmp/p1/te49b
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs "$build" te49bfinal forest --takram "${flags[@]}"
node scripts/forest-review.mjs te48final te49bfinal --geometry
node scripts/bjorli10-lowpass.mjs "$build" te49bfive runway --takram "${flags[@]}" --sustained --runway-five
node scripts/bjorli10-lowpass.mjs "$build" te49bgrove forest --takram "${flags[@]}" --sustained
node scripts/forest-sites.mjs "$build" default49 molde bjorli schanis
```

```bash
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m76-rendering,m92-forest,m123-instances,bjorli10-trial,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs') tests/babylon-cinematic-land.test.mjs $(rg -l 'scenery-depth.js' tests --glob '*.mjs')
node scripts/conifer-depth.mjs http://127.0.0.1:4291/
node scripts/m126-webgpu.mjs http://127.0.0.1:4291/
```

The deterministic bake and 303 focused tests passed. The production build completed with a large-chunk warning. Ten direct GPU visibility readbacks and eight distant cases passed on Apple WebGPU. Chrome loaded both 1280 px recordings and the whole-tree and bough comparisons. Standard unflagged flights loaded at Molde, Bjorli and Schänis. These high-altitude site checks exercise the distant banks and loading path. The Bjorli low pass covers all four LODs.

## Frame pacing

Apple M5 MacBook Air, 16 GiB, AC, lid open, Darwin 25.6.0, Chrome 159.0.8154.113, Metal WebGPU, native 1280 × 800, Node 22.23.5. The AS 33 Me camera replay runs four uninterrupted 20 s legs with physics paused and recording off. The 660 m centreline uses 5 m above the flat runway. The 96 m forest route follows the grove at 5 m above DTM10. The original gate requires mean ≥59.5 fps, worst 10 s ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% of intervals above 25 ms. Repeat the centreline command with label te49brepeat after the three site launches.

| Route | Mean fps | Worst 10 s fps | p99 ms | Max ms | Over 25 ms | Gate |
|---|---:|---:|---:|---:|---:|---|
| Centreline | 59.93 | 59.6 | 16.8 | 50.0 | 5 / 4795 | Pass |
| Grove | 60.00 | 60.0 | 16.8 | 16.8 | 0 / 4801 | Pass |
| Centreline repeat | 59.80 | 59.3 | 16.8 | 50.1 | 14 / 4785 | Fail |

The first runway run started and ended nominal, the forest run moved from nominal to fair and the repeat remained fair. All three had zero recorded browser errors. Only the maximum interval exceeded the limit on the repeat. The previous te48 runs recorded 9 and 70 long intervals on the runway. Machine state and visible instance counts vary. These observations do not establish causation or a guarantee for normal flight, higher resolutions or other hardware.
