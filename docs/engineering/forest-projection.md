# Distant forest and foliage sampling · te43

[Decision](adr/0017-forest-projection.md) · [te42 control and pack provenance](global-forest.md)

## Diagnosis

Before editing, the te42 instrumented runway pass reported 947 intervals over 25 ms out of 3,841. CPU work exceeded the budget in 63 of those intervals. Of 53 terrain admissions, 33 coincided with a missed frame. The final GPU sample window gave median / p95 values of 11.21 / 13.30 ms for landscape with clouds and 6.36 / 8.52 ms for the lake reflection pass when scheduled. The tree visibility compute p95 was about 0.066 ms. Pass statistics have different sample sets and cannot be summed into frame times. The remaining 884 long intervals are unresolved. The instrumented result is excluded from the timing comparison.

## Visual acceptance

The matched 5 m grove pass loaded all four botanical levels and produced no browser errors. Near spruce branch structure and open birch silhouettes were retained. Distant variation is subtle at normal scale. The review opens at a 3× crop of the exit hillside for inspection, and Exit restores the native frame. The camera poses match while clouds, wind, shadows and streaming can differ.

In the CPU silhouette test, same-form pairs differed over 21–36% of their union at the nine-pixel control, with 99.1–99.4% of unmodified mask area retained across the five slots. This samples 96 × 96 masks at native resolution using the shader's height control. It does not measure actual nine-pixel GPU coverage. A grid of local orientation tests checks for folding at extreme controls. All 270 focused tests passed.

## Reproduction

Use the same terrain pack and production build procedure as te42, changing the preview output to tmp/p1/te43. Use fresh labels when repeating tests. Compare uninstrumented passes separately from video and GPU diagnostics.

```bash
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m76-rendering,m92-forest,m123-instances,bjorli10-trial,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs')
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs tmp/p1/te42 te42diag43 runway --takram "${flags[@]}" --stalls
build=tmp/p1/te43
node scripts/bjorli10-lowpass.mjs "$build" te43forest forest --takram "${flags[@]}"
node scripts/forest-review.mjs te42forest te43forest
node scripts/bjorli10-lowpass.mjs "$build" te43grove forest --takram "${flags[@]}" --sustained
node scripts/bjorli10-lowpass.mjs "$build" te43run runway --takram "${flags[@]}" --sustained
```

## Timing and limits

AS 33 Me at Bjorli, Apple M5 MacBook Air 16 GiB, lid open on AC, Darwin 25.6.0, Chrome 159.0.8154.113, Apple Metal WebGPU at native 1280 × 800. Four uninterrupted 20 s legs per timing run, with physics paused and a scripted camera following the terrain. The grove stays 5 m above DTM10. The runway descends to 5 m before climbing. These timings are separate from capture. The first grove run started at nominal thermal state and ended fair. Both subsequent runs started and ended fair.

| Route | Mean fps | Lowest 10 s fps | p99 ms | Max ms | Frames over 25 ms | Gate |
|---|---:|---:|---:|---:|---:|---|
| Grove | 60.00 | 60.0 | 16.8 | 16.8 | 0 / 4801 | pass |
| Runway | 58.30 | 56.0 | 33.4 | 83.3 | 113 / 4665 | fail |
| Grove repeat | 59.81 | 59.2 | 16.8 | 50.0 | 14 / 4786 | pass |

The gate requires mean ≥59.5 fps, slowest ten seconds ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% above 25 ms. The historical [te42 runway](global-forest.md) averaged 56.28 fps with 249 / 4503 above 25 ms. The measurements cannot isolate a causal effect from changes in host load or the active scenery. Some rounded middle-distance branch clusters still recur, especially in the 3× exit crop. There is no matching performance claim for other hardware or sites.

For the repeat, substitute te43repeat for te43grove after the runway test. Verify the standard high-altitude flights with `node scripts/forest-sites.mjs tmp/p1/te43 default43 molde bjorli schanis`. These are real-time asset and rendering checks, separate from the replay gate.
