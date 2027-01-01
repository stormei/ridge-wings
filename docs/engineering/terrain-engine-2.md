# Terrain Engine 2.0 · ENLB reference square

**M0 and M1 · Local experiment · 31 December 2026** · [Decision](adr/0006-enlb-survey.md) · [Backlog](BACKLOG.md) · [Engineering criteria](RENDERING_STANDARDS.md)

## M0 · Freeze the comparison

Use the existing ENLB local origin at 62.235° N, 8.245278° E, simulation datum 583 m. The square spans [−500,500) m east and south, centred on the airport. Its 1,000,000 pixel centres start at (−499.5,−499.5) m. This includes the full 850 m strip, apron, Rauma bend, roads, forest edge, fields and 12 mapped structure centres. The main village is outside this test. Leave both AS 33 models, the 120 Hz JSBSim step, ground queries and atmospheric relief unchanged.

The control is b4cfc8c4 plus prior working changes, including the [terrain](terrain-flow.md) and [scheduling trials](exterior-submission.md). Tracked diff and untracked file checksums are frozen separately in ignored `tmp/te2/control.diff` and `control.new` (SHA-256 prefixes 8b8a37b63209 and 1a06b3a2dac3). Lockfile prefix c84ca00a42d1. Production control te20 was built before edits with Vite and a local clone of public assets. Candidate te21 uses npm run build and the isolated survey file. Rebuilding today's code without the flag is the runtime control for future trials. It will have a different bundle identity from te20.

The [scenario manifest v2](visual-scenarios.json) adds a fixed Rauma pose at (−155,−258) m, 612 m MSL, looking 114° with −32° pitch. Also retain the airfield approach. Frozen poses request 14:00 local, 21 June, standard atmosphere and summer profile. The separate 20 s moving passes are 660 m along the runway at 5–41 m above airport datum and 404 m east along the river at 5–31 m above the mapped channel. The recordings have 30 FPS targets. Time the runway separately, alternating direction for four legs with physics paused. Time the live flight separately over about 2.32 km with exterior, cockpit and exterior stations for 21 seconds each. It starts at flying altitude and leaves the reference square.

[Microsoft's overview](https://www.flightsimulator.com/msfs2024-preorder-now-available/) informs the target of terrain detail at multiple scales. [Lesja Fallskjermklubb](https://www.lesjafsk.no/308-2/) describes a roughly 50 × 350 m grass landing area beside the hangar. Preserve the open grass and check the relationship between bank, field and woodland using the [photo register](../next-generation-scenery/reference-research.md). The airfield photo host was inaccessible in this review. No matched proprietary reference flight, photometric calibration or numerical visual equivalence is claimed.

## M1 · Local preparation

- [Survey](../../scripts/te2-survey.mjs) verifies the pinned 2 km Kartverket NHM DTM1 export. It computes native decimetre heights, central differences of 3 × 3 means and signed prominence of the 3 × 3 mean above the 17 × 17 mean, using real neighbours out to 8 m. Each signed channel saturates at ±1, in m/m or m. The ungraded range is 572.4–600.5 m. All 1,000,000 cells have complete support. Missing height is 65535, invalid derivatives have zero alpha. Acquisition epoch and vertical datum remain unknown. The source already existed. No re-survey or new resolution is claimed.
- [Surface masks](../../scripts/te2-masks.mjs) sample each metre at 4 × 4 positions. Coverage equivalents rounded to m² are 487,399 woodland, 181,763 grass or agriculture, 42,141 river and 35,163 access or structures. River and access can overlap. Zero evidence does not establish bare soil. Simplified polygons, estimated road widths and oriented footprints have limited accuracy. The 246,544 cells without positive evidence stay unclassified.
- [Pack](../../scripts/te2-pack.mjs) writes raw height, relief and masks, the combined field, source and output hashes, credits, transform and release holds. The runtime only consumes `enlb-v1.bin`, a 2,093,479-byte deflated field. Alpha suppresses the runway grade, apron, access and water. Of 831,165 eligible cells, 93,553 are partially weighted. Full-resolution land cover is available for later work. Existing vegetation and collision still use their previous inputs. [Attribution](../../ATTRIBUTION.md) and [regional holds](regional/README.md) apply. Keep the derivative local.
- [Loader](../../src/scenery/bjorli/te2-field.js) checks the decoded length and digest before swapping out a neutral texel. A failed fetch, corrupt or stale file retains the fallback. Loader disposal cancels outstanding work and releases the field. The normal path does no fetch. One active field retains 4,000,000 bytes CPU and nominally the same GPU, without mipmaps. Hash and decode scratch, driver padding and transient upload storage are additional. No synchronous readback.
- [Shader](../../src/rendering/babylon/te2-ground.js) samples per in-bounds vertex with the same north-first orientation. Interpolation softens narrow exclusions. Fade over 35 m at the boundary and 0.6–2 m per pixel. Blend up to 52% toward the measured normal before fine detail to avoid doubling the slope. Depressions of 8–40 cm on gentle slopes bias roughness and albedo. Moisture is a hypothesis. No elevation change or simulated drainage. The experiment adds one vertex texture and one interpolator to eligible terrain materials, no fragment texture, extra pass or draw. Site-frame arrivals retain the old shader.

## Reproduce

Use Node 22.12+ on the 22 line. Choose unused labels and build directories. Build the control before making changes, then the candidate. Keep raw assets and the pack outside tracked public assets. Each pacing command exits nonzero on a missed gate after saving the report. Run all checks sequentially, preserving failures.

```sh
npm run build -- --outDir tmp/te2/base
node scripts/te2-pack.mjs local
npm run build -- --outDir tmp/te2/trial
mkdir -p tmp/te2/trial/terrain/te2
cp tmp/te2/local/enlb-v1.bin tmp/te2/trial/terrain/te2/
node --test tests/te2-*.test.mjs tests/lowpass-pacing.test.mjs tests/terrain-flight.test.mjs
npm run test:foundation

function measure_enlb_square() {
  local build="$1" prefix="$2"
  shift 2
  node scripts/bjorli10-lowpass.mjs "$build" "${prefix}film" runway --takram "$@"
  node scripts/bjorli10-lowpass.mjs "$build" "${prefix}river" river --takram "$@"
  node scripts/bjorli10-lowpass.mjs "$build" "${prefix}run" runway --takram --sustained "$@"
  node scripts/m140-validation.mjs "$build" "${prefix}live" --native "$@"
  node scripts/rendering-reference.mjs "$build" bjorli-airfield "$prefix" "$@"
  node scripts/rendering-reference.mjs "$build" bjorli-rauma "$prefix" "$@"
}
measure_enlb_square tmp/te2/base enlbA --terrain-flight --probe-bands --exterior-queue
measure_enlb_square tmp/te2/trial enlbB --terrain-flight --probe-bands --exterior-queue --terrain-v2
node scripts/te2-reference.mjs enlbA enlbB local enlb-review
npx vite preview --host 127.0.0.1 --outDir tmp/bjorli10 --port 4198
```

Open `/enlb-review/` on the local preview. The [comparison tool](../../scripts/te2-reference.mjs) checks settings, flight and replay intervals, bound survey state, resolutions and fixed camera positions. Review visuals independently. For a full A/B/B/A comparison repeat runway timing in reverse order under fresh labels and use [the session comparison](../../scripts/lowpass-comparison.mjs). Use `terrainV2=1&location=bjorli` on the prepared game preview. Remove terrainV2 and reload for rollback.

## Results and limits

The independent local audit matched one million DTM1 pixel centres and 14,264 direct derivative stencils including the entire perimeter. All 850 centreline contact samples remained 583 m MSL. All 12 mapped structure centres, 394 road samples, 14 Rauma spine points and 76,480 bank samples away from the edge agreed with the fixture. Of the protected centres 109,428 were fully graded, 40,652 fully wet and 29,670 fully occupied by access. These groups overlap. No fully protected texel carried nonzero survey alpha. These are checks against the project's source grids and mappings. They do not measure survey accuracy against independent ground control.

The production bundle and 257 focused tests passed on Node 22.23.5, including numerical, eligibility, decoder failure, teardown and NullEngine shader contract checks. The wider foundation command stopped after 426/428 with the existing obsolete ground shader expression in m2-render and regional stand inventory mismatch in m35-region. The runner skipped its later groups. Separate production previews exercised WebGPU. No skipped suite is counted as passed.

Apple M5 with 16 GiB, Darwin 25.6, Chrome 159.0.8154.113, Apple metal-3 WebGPU, AC and lid open. 1280 × 800 native, DPR 1. Runway replay used ASTC 4×4, high instanced forest, 2 × 1024 shadows, 640 × 400 clouds with 160 × 100 march and 832 × 520 reflections. A fresh headless browser per run. Thermal categories are OS observations. Display cadence, driver build, exact temperatures, concurrent OS load and live aerial versions were uncontrolled. Sampled RAF gaps include browser scheduling. No GPU timestamp or allocation trace in these runs.

| Live AS 33 Me | FPS | P50 / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Leg FPS | Gate |
| --- | ---: | --- | ---: | ---: | --- | --- |
| te20live | 59.29 | 16.7 / 16.8 / 16.8 / 83.4 | 37 / 9 | 57.3 | 58.62 / 59.81 / 59.43 | Fail |
| te21live | 59.34 | 16.7 / 16.8 / 16.8 / 83.4 | 35 / 15 | 56.5 | 58.24 / 59.86 / 59.91 | Fail |

Both live runs were thermally fair throughout. The first 10.02 seconds contained 23 of 37 long frames in the control and 29 of 35 in the candidate. Even the control misses the [native acceptance criteria](PERFORMANCE_BUDGET.md). These flights do not establish the cause of those intervals. Use a separate startup trace before changing the workload.

### Visual assessment

The four fixed captures matched the requested 69° horizontal FOV, control settings and native resolution. The survey reported bound in both fixed poses, both motion sessions and both kinds of timing session on the candidate. No WebGPU validation errors were reported. The baseline and candidate clips used the same camera path. Each recorded replay sampled 21 one-second checkpoints within the square. Review covered sampled frames, so single-frame popping between samples remains unverified. No direct boundary flight or ENLB site-switch flight was recorded.

| Case | Assessment | Evidence and next step |
| --- | --- | --- |
| Airfield at 4 m above airport datum | Unchanged | The centreline, shoulders, tree line and sight line to the ridge remain legible. The runway pass around 10 s still shows a sharply defined grass margin. Preserve the grade in the next mesh trial. |
| Rauma at 612 m MSL | Unverified visual gain | The right bank has subtle changes in shading. Shape and silhouette remain the same. The flat pale gravel below the trees and dark conifer bases persist. The 8–12 s river sequence still shows repeated boulder shapes. Verify physical bank geometry and vegetation anchors with denser triangles. |
| Regional coverage, seasons and different lighting | Unverified | The fixture is a summer daytime square. No conclusion about distant valleys, winter shading or national coverage. |

As a magnitude check on the independent 1280 × 800 PNGs, take the largest absolute 8-bit RGB code difference per pixel and its nearest-rank 95th percentile. With top-left origin and exclusive end coordinates, the strip (512,490)–(798,694) gave 1 code value, field (48,200)–(300,575) gave 3, pale bank (475,172)–(575,382) gave 6 and wooded bank (860,280)–(1025,430) gave 11. Different histories, trees and water can contribute to these values. They cannot establish a perceptual improvement or isolate shader cost.

The local review was generated with `node scripts/te2-reference.mjs te20 te21 survey1 te2-review te21return te20return`. It includes the return sessions and writes the report even when pacing fails and exits nonzero. Output is held under ignored `tmp/bjorli10/te2-review/`. The grade and channel checks, source pins and raw layers remain available for the next experiment. Do not redistribute the local pack. The full thermal hour, secondary RTX hardware, GPU timestamps and memory retention studies are outstanding.

### Runway returns

The unchanged [session checks](../../scripts/lowpass-comparison.mjs) accepted the order, settings, duration, native resolution and camera paths. Timing gates failed. Reproduce with `node scripts/lowpass-comparison.mjs te20run te21run te21return te20return`. The last two labels are optional final arguments to the reference tool when including returns in the local viewer.

| 80 s replay | FPS | P50 / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Thermal state | Gate |
| --- | ---: | --- | ---: | ---: | --- | --- |
| te20run | 59.80 | 16.7 / 16.7 / 16.8 / 33.4 | 16 / 6 | 59.3 | nominal → fair | Pass |
| te21run | 59.13 | 16.7 / 16.8 / 33.3 / 50.1 | 66 / 31 | 58.2 | fair | Fail |
| te21return | 58.52 | 16.7 / 16.8 / 33.3 / 50.1 | 109 / 42 | 56.9 | fair | Fail |
| te20return | 58.43 | 16.7 / 16.8 / 33.4 / 66.7 | 119 / 49 | 56.8 | fair | Fail |

The candidate averaged 0.29 FPS lower. The paired deltas were −0.67 and +0.09 FPS, compared with 1.37 FPS between controls. These runs do not isolate the rendering cost. Keep the feature off by default. M2 should test denser near geometry against the same square and prove adjacent page continuity, stable anchors and bounded residency. Recheck pacing before expanding the coverage.
