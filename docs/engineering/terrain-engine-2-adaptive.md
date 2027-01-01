# Bjorli M2 · Adaptive terrain and riverbanks

**31 December 2026 · Experimental** · [ADR 0008](adr/0008-enlb-adaptive.md) · [Original M2](terrain-engine-2-m2.md) · [Visual criteria](VISUAL_QUALITY_CRITERIA.md) · [Performance budget](PERFORMANCE_BUDGET.md)

## Scope

The control is the original M2 production build te22. The candidate te23 uses the same 1 km square, survey and centimetre field. The worktree started at b4cfc8c4 plus uncommitted work. The tracked patch and new-file hashes were frozen as tmp/m2finish/control.diff and control.new, SHA-256 prefixes 573c472181b1 and 08613d3fbc2f. No additional external assets or imagery were acquired. The [source holds](regional/README.md) and [credits](../../ATTRIBUTION.md) still apply. The [MSFS2024 comparison](research/TERRAIN_RENDERING.md) and [Norwegian photo register](../next-generation-scenery/reference-research.md) guide the desired appearance. No matched commercial footage or measured sediment survey was used.

- The [adaptive grid](../../src/scenery/terrain/terrain-adaptive.js) fits triangles to local elevation error. Shore objects, trees, ground clutter, camera visibility, mirror, probes and editor picking consume the resulting topology. The renderer can retain the same grid across publication. The morph worker skips legacy relief calculations where the survey fully replaces them and still computes road, drainage and bank masks.
- [Fractured stones](../../src/scenery/bjorli/te2-rocks.js) follow the downslope bedding plane. Broken bevels and recessed bases soften the previous pillar shapes. [Bank vegetation](../../src/scenery/bjorli/shore-details.js) grows in lower groups with arching sedges and mesh-rooted willow sprays. A controlled 32-cell comparison with DTM1, the carved channel and local displacement reduced mineral triangles from 374,299 to 364,602 and plant vertices from 373,980 to 319,494. Contact footprints increased from 1,888 to 2,178. These are fixture counts, separate from flight telemetry.
- The [mineral shader](../../src/rendering/babylon/flight-shaders.js) replaces parallel bands with world-space inclusions and filtered grains. [Rauma bank shading](../../src/rendering/babylon/rauma-banks.js) warps three existing gravel projections and blends exposed soil, fines, damp material and moss. This adds arithmetic but no new texture bindings. Fine detail is a visual estimate. The extent and level of the water, airport grade, flight dynamics and atmosphere are unchanged.

## Reproduce

Use Node 22.12+ on the 22 line, local Chrome with WebGPU and unused labels. These are the recorded build and report names. The [fixed control](terrain-engine-2-m2.md) and M1 survey1 inventory must already exist. Keep generated files in ignored storage. The M2 query now enables adaptive terrain by default. For geometry isolation add terrainAdaptive=0. That switch retains the new materials. Remove terrainM2 to return to M1.

```sh
node scripts/te2-geometry.mjs field1
node scripts/te2-mesh-audit.mjs tmp/te2m2/field1/enlb-geometry-v1.bin
npm run build -- --outDir tmp/p1/te23
mkdir -p tmp/p1/te23/terrain/te2
cp tmp/te2m2/field1/enlb*.bin tmp/p1/te23/terrain/te2/
node --test --test-concurrency=3 tests/{departure-prime,exterior-queue,probe-bands,babylon-pmrem,babylon-as33-performance,babylon-frame-budget,lowpass-pacing,gpu-flow,terrain-flight,tree-survey,as33-flight,as33me-flight,stall-profile}.test.mjs tests/*terrain*.test.mjs tests/bjorli10*.test.mjs tests/te2-*.test.mjs tests/regional-manifest.test.mjs tests/babylon-scenery-textures.test.mjs tests/foundation-sim.test.mjs tests/m3-visual-ground.test.mjs tests/ground-relief.test.mjs tests/bjorli-shores.test.mjs tests/ground-clutter.test.mjs tests/m17-river.test.mjs
npm run test:foundation -- --webgpu
```

Keep measurements sequential. A pacing failure returns nonzero after saving evidence. Continue collecting the other sessions. Reuse te22 stills, recordings and live flight. Supply FFmpeg on PATH for seekable copies. The comparison tool requires actual displacement and adaptive mesh evidence, matching poses, browser, settings, decoded field hashes, camera paths and ordered timing sessions.

```sh
flags=(--terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2)
function time_m2_runway() {
  caffeinate -s node scripts/bjorli10-lowpass.mjs "tmp/p1/$1" "$2" runway --takram --sustained "${flags[@]}"
}
time_m2_runway te22 m2ctrl1
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te23 bjorli-bank te23 --geometry-detail "${flags[@]}"
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te23 bjorli-rauma te23 "${flags[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te23 te23film runway --takram "${flags[@]}"
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te23 bjorli-airfield te23 "${flags[@]}"
time_m2_runway te23 te23run
time_m2_runway te23 te23return
time_m2_runway te22 m2ctrl2
caffeinate -s node scripts/m140-validation.mjs tmp/p1/te23 te23live --native "${flags[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te23 te23river river --takram "${flags[@]}"
node scripts/te2-reference.mjs te22 te23 survey1 m2-adaptive te23return m2ctrl2 --adaptive m2ctrl1 --seekable
node_modules/.bin/vite preview --host 127.0.0.1 --port 4193 --strictPort --outDir tmp/bjorli10
```

Open /m2-adaptive/ on the review server. Run a second Vite preview with --port 4192 --outDir tmp/p1/te23 for flying. Use /?location=bjorli&aircraft=as33me&terrainFlow=1&gpuFlow=1&terrainDetail=1&probeBands=1&exteriorQueue=1&terrainV2=1&terrainM2=1.

## Numerical and integration checks

[Offline audit](../../scripts/te2-mesh-audit.mjs) uses the local DTM1 and DTM10, channel carve and field1, plus a constant green image to separate mesh behaviour from changes to aerials. Each test covers a 448-segment near grid, approximately 570 m across, with a different centre. The tolerance is relative to the fixed M2 surface. It says nothing about absolute terrain survey error.

| Grid | Triangles before culling | Reduction | Additional edge probes | Largest deviation | Mean absolute bank deviation | Wet vertices above water |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Rauma | 193,076 | 51.90% | 235,527 | 59.996 mm | 4.86 mm | 0 of 10,555 |
| Airfield | 179,450 | 55.29% | 238,755 | 59.997 mm | 4.96 mm | 0 of 7,919 |

The first implementation passed tests at grid points but introduced a 65.6 cm error between samples where a new diagonal crossed an original edge. The corrected refinement tests both. Independent validation checked opposite edge pairing, orientation, complete projected area, block boundaries, visibility ordering, wet probes and centroid interpolation. The latter matched world-space triangle heights within 0.028 mm. The worker harness exercised WASM, JS, retained buffers and failure recovery. Contact values matched the undisplaced input.

Production bundling and 311 focused checks passed. Foundation stopped at 426 of 428 with the prior ground shader expression and regional stand inventory failures. The combined runner skipped the WebGPU stage. Dedicated production Chrome sessions provided browser evidence. Later groups ran separately. Babylon passed 185 of 188 with the prior ridge-light and two temporal shadow mismatches. The water type check, 42 water tests and eight LS8 tests passed. No existing reference values or thresholds were changed.

## Visual checks

A fixed 69° horizontal field of view, 21 June at 14:00 local time, fair weather, cinematic clouds at 38% cover, high trees and wind from 260° at 12 kt were used for both sets of stills. The dense mesh had 401,408 triangles before culling. In Chrome the adaptive mesh had 180,810 at the two Rauma poses and 178,536 at the airfield. These differ from the two offline fixtures because the settled browser ring uses its own position, imagery and surrounding terrain.

The waterline view shows lower, partly buried groups of pale rock at the right and a broken gravel margin around the sedges. The previous wavy bands are gone. The steep central reach still has large areas of similar gravel and some foliage looks flat from a few metres away. The runway pass shows a continuous graded strip, drainage line, mown edge and apron. Visual review used sampled frames. No open seams were visible in those frames. Sub-frame continuity and exact agreement with the real river remain unverified.

## Frame delivery

Apple M5 with 16 GiB unified memory, Darwin 25.6.0, AC and lid open. Chrome 159.0.8154.113, Metal 3 hardware WebGPU, AS 33 Me at native 1280 × 800. Runway settings were cinematic Takram at 38% cloud cover, 640 × 400 history, 160 × 100 march, 832 × 520 water mirror, instanced trees, two 1024 shadow maps and ASTC 4 × 4. These sessions used no recorder or diagnostic instrumentation. Quality readbacks and camera path checks matched. The OS thermal state was nominal at the start of the first control, fair at all other runway endpoints. The first control preceded the candidate build and visual captures. No CPU or GPU temperatures were measured directly.

| 80 s runway replay | Frames | FPS | Median / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Gate |
| --- | ---: | ---: | --- | ---: | ---: | --- |
| m2ctrl1 · fixed | 4742 | 59.26 | 16.7 / 16.8 / 33.3 / 50.0 | 55 / 24 | 57.3 | Fail |
| te23run · adaptive | 4506 | 56.32 | 16.7 / 33.3 / 33.4 / 66.8 | 246 / 118 | 51.8 | Fail |
| te23return · adaptive | 4585 | 57.30 | 16.7 / 16.8 / 33.4 / 66.7 | 184 / 73 | 54.4 | Fail |
| m2ctrl2 · fixed | 4560 | 56.99 | 16.7 / 16.8 / 33.4 / 66.7 | 209 / 91 | 55.3 | Fail |

The route traversed the runway four times at 5–41 m above airport datum with physics paused. Fixed and adaptive mean rates were 58.13 and 56.81 FPS. The paired changes were −2.95 and +0.31 FPS. The mean difference of −1.32 FPS was smaller than the 2.27 FPS spread between controls. This comparison measures the combined terrain and material changes under variable host and streaming conditions. It provides no evidence of sustained 60 FPS or a reliable speedup from tessellation alone. Both adaptive runs ended with 36 of 37 atlas stages committed and no reported failures or fallback uploads. The last published grid had 178,536 triangles with 42,113 in the last nonempty main selection. Heap estimates from one-second checkpoints peaked at 1,952 and 2,323 decimal MB. These short browser estimates exclude some native allocations and do not establish long-term retention.

### Live flight

The original M2 live session and a fresh adaptive flight each covered approximately 2.32 km. Both ran unrecorded for 63 s in three 21 s legs, with exterior, cockpit and exterior views. These flights pass beyond the reference square. In the adaptive flight, the last overlapping mesh had 198,294 triangles. The final near grid returned to the standard 320 segments. The last overlapping mesh no longer had a visible main draw when sampled. The individual fixed views and recorded passes separately verify active main-view use of adaptive triangles.

| Flight | Frames | FPS | P50 / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Leg FPS | Gate |
| --- | ---: | ---: | --- | ---: | ---: | --- | --- |
| te22live · fixed | 3678 | 58.37 | 16.7 / 16.8 / 33.4 / 83.3 | 88 / 39 | 52.5 | 55.72 / 59.76 / 59.62 | Fail |
| te23live · adaptive | 3639 | 57.75 | 16.7 / 16.8 / 33.4 / 83.3 | 127 / 53 | 52.2 | 54.24 / 59.67 / 59.34 | Fail |

The first ten seconds were the weakest part of the adaptive live flight. OS thermal state was fair at both ends. No WebGPU validation errors were reported. The tests did not cover the RTX 5070 Ti, an hour of thermal and memory retention, or all seasonal and lighting presets.

### Separate stall trace

Run `caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te23 te23stalls runway --takram --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --stalls` for attribution. The instrumentation changes the workload. This session ran at 44.22 FPS and is excluded from normal pacing.

Of 3,538 matched intervals, 1,217 exceeded 25 ms. CPU elapsed time exceeded the 16.67 ms budget in 132 of those. The remaining 1,085 were unresolved. Slow intervals included 43 of 53 with terrain admissions, 27 of 48 with atlas transfers and 12 of 27 with synchronous pipeline creation. The groups overlap. Reported GPU samples for the landscape and cloud pass had a median of 11.86 ms and P95 of 15.01 ms. Reflection samples had a median of 7.01 ms and P95 of 9.96 ms. The GPU samples lack submission-level correlation with individual missed intervals. These numbers cannot be added or used to identify a single cause.

### Recordings and decision

Each recording targets 30 FPS for 20 s. The first candidate river recording overlapped headless checks, captured only 212 frames and was retained separately in tmp/m2finish/river-loaded. The replacement recorded 488 frames in isolation. The runway recording captured 522. Sampled frames from the river pass show a continuous transition from the open field into pale shallows on the left and from darker forest into steeper rock and sedge groups on the right. Some pale stretches still appear smooth and regular. The [review page](../../scripts/te2-review.html) passed a Chrome interaction check for the six view pairs, four recordings, divider drag, cross-build seek at 7.5 s, all four map layers and six timing rows.

**Keep the combined trial opt-in.** The numerical and placement checks pass. The frame delivery target remains open. Before expanding, measure the cost of terrain publication separately from mesh generation and bind GPU samples to their originating submissions. Preserve the full landscape, shadow, cloud and reflection settings during that comparison.
