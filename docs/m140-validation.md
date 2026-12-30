# M140 integrated flight validation

The reference is [M133](https://github.com/stormei/ridge-wings/commit/026d532f3750677de04d5437e3b3706d4696f61a) using its existing production bundle. The candidate includes M134–M139. Reproduce with the corresponding Vite production outputs in separate directories, using Node 22.23.5 and local Chrome.

```sh
node scripts/m140-validation.mjs tmp/m133/release m133
node scripts/m140-validation.mjs tmp/m140/release m140
```

The runs used an Apple M5 on macOS arm64 with the lid open and AC power at the start. Headless Chrome 159.0.8154.113 ran WebGPU at 1280 × 800, DPR 1, with default adaptive quality. Each fresh browser started AS 33 Me free flight at Bjorli. After speed exceeded 20 m/s, one uninterrupted 63-second sample included exterior, cockpit and exterior legs, changing views at 21 and 42 seconds. No flight control overrides, pauses, screenshots or GPU timing queries were introduced into the timed window. The simulator's own adaptive controller remained active. An extra cockpit capture followed the exterior capture after timing.

The report and screenshots are local under `tmp/m140/{m133,m140}/{report.json,exterior.jpg,cockpit.jpg}`. Frame intervals come from browser animation callbacks. Percentiles use nearest rank. They include stalls around camera cuts. Distance is horizontal start-to-end displacement. Browser heap sampling at 1 Hz uses Chrome's precise memory flag. It does not measure device allocation or establish a leak. This single short run per build checks integration across view changes. It does not establish a repeatable performance gain or replace cross-country endurance testing.

## Matched 63-second flights

| Measurement | M133 | M140 |
|---|---:|---:|
| Displacement | 2,324 m | 2,324 m |
| Intervals | 3,748 | 3,749 |
| FPS | 59.48 | 59.49 |
| Median / p95 / p99, ms | 16.7 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8 |
| Longest interval, ms | 66.7 | 66.7 |
| Above 25 ms | 29 (0.77%) | 28 (0.75%) |
| Above 50 ms | 1 | 3 |
| Sampled JS heap start / peak / end, MiB | 931 / 1,517 / 1,169 | 1,037 / 1,710 / 1,126 |
| Reported visible vegetation start / 5 s / end | 56,337 / 64,309 / 74,818 | 42,725 / 63,576 / 74,794 |

Both builds held 1280 × 800 at every sampled point. Their average pacing was essentially unchanged. The candidate had two more intervals over 50 ms and a higher sampled peak heap. The first sample also had fewer visible trees. Graph frame counters at that point were 241 and 121 respectively, indicating different amounts of preflight work. By five seconds the visible counts differed by about 1%. Streaming and garbage collection were uncontrolled.

The candidate reported 3–6 indirect terrain rings in sampled frames. Its cumulative covered tile count advanced from 384 to 59,744. These count repeated rejections, not unique tiles. The graph reported a 4,096,000-byte depth alias in the cockpit, consistent with one 1280 × 800 depth32 attachment, and zero active shared bytes again on return to exterior. This is logical reuse, not measured driver memory. No depth recoveries were needed. Lake reflection passes advanced from 2 to 87 and shadow updates from 6 to 190. Both builds retained landscape reprojection across the sampled windows. The candidate additionally recorded cloud reprojection at all sample points.

No page, WebGPU or shader errors were recorded. Exterior and cockpit captures showed comparable wings, terrain, forests, river, sky and instruments. The stills cannot rule out transient artifacts. The baseline was recorded before the additional candidate-only ring, cloud and shadow fields were added to the 1 Hz sampler.

## Extended check

Run `node scripts/m140-validation.mjs tmp/m140/release endurance --endurance` for three consecutive cycles in one flight. This mode samples 189 uninterrupted seconds with six camera changes. It checks each 21-second leg for the requested view, visible vegetation and landscape reprojection. It separately checks depth reuse in each cockpit window when native landscape resolution is present.

## Verification scope

The production build covers [terrain submission](m134-terrain.md), [shared depth](m135-depth-lifetime.md), [landscape reconstruction](m136-temporal-reconstruction.md), [clouds](m137-clouds.md), [water](m138-reflection-filtering.md) and [lighting](m139-lighting.md). The Vite production bundle passed with the existing large chunk warning. Its public assets were linked from the workspace to avoid duplicating local scenery. The M133 and M140 camera checks confirmed both lake and river captures. The standalone depth, terrain and temporal GPU readbacks passed.

All 607 focused checks, 656 foundation checks and 42 water checks passed without skips. Suites overlap. Water type checking passed. The optional foundation browser rebuild was omitted in favour of exercising the production bundles directly. No aircraft geometry, simulation coefficients, flight controls or fixed timestep changed.

## Extended result

The separate M140 run completed 189.009 seconds with all nine view legs and six camera changes, no browser or GPU validation errors, and no depth recoveries. Horizontal displacement was 3,419 m. Across 10,967 intervals it averaged 58.02 FPS. Median, p95, p99 and maximum intervals were 16.7, 16.8, 33.4 and 83.5 ms. There were 361 intervals over 25 ms (3.29%) and three over 50 ms. The landscape was 1152 × 720 in 73 of 190 samples and 1280 × 800 in the remaining samples. The output stayed at 1280 × 800. Sampled JavaScript heap was 1,139 MiB at start, 1,488 MiB at peak and 1,099 MiB at the end. The aircraft banked substantially later in this uncontrolled flight. There is no matching 189-second M133 reference. This verifies repeated transitions and ongoing streaming, with occasional stalls and reduced adaptive scale still present.
