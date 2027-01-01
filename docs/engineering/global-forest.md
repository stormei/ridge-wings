# Simulator-wide botanical forest · te42

[Decision](adr/0016-global-forest.md) · [Norwegian input scans and reproduction](enlb-norway.md) · [Attribution](../../ATTRIBUTION.md)

## Changes

Near birch and related broadleaf proxies use 630 narrower hanging sprays per tree. Middle crown lobes follow the covariance of the scan samples. Their tighter envelopes open up the interior. The four conifer forms per species retain the previous geometry. At distance the cinematic shader starts with the dominant azimuth and skips a zero-weight view. Standard tree mip levels 1 to 3 progressively raise the alpha cutoff from .215 to .4, leaving shrub thresholds intact. Botanical optical depth and needle normals now apply independently of the ENLB test area.

The visibility compute pass accepts up to 40 pages instead of 24, with up to 24 botanical near pages. A page flag identifies measured templates. A conservative sphere around the trunk midpoint accounts for open edges, diameter widening, wind and lean. Both camera views use the same test. The vertex envelope test checks the packed extrema. Tree counts, quality presets, LOD ranges, terrain and physics are unchanged.

## Offline checks

The same 96 broadleaf projections per level gave the following estimates. The silhouette area intentionally changes as sky gaps open. These results measure raster overlap, not GPU time.

| Broadleaf | te41 | te42 |
|---|---:|---:|
| Near hits per covered pixel | 16.10 | 8.67 |
| Near covered pixels per view | 12,666 | 9,640 |
| Middle hits per covered pixel | 3.29 | 2.92 |
| Middle covered pixels per view | 742 | 624 |

Across the five tree slots, the standard mip 4 box-filter test covered 98.1–104.7% of native alpha area versus 129.6–148.7% using the previous cutoff on the same assets. Cinematic coverage was 94.3–98.6%. This test excludes motion, oblique filtering and reprojection.

## Reproduction

Run the [source extraction](enlb-norway.md) first. The Vite production preview used a separate build output with the public assets and the same two ENLB field1 binaries in terrain/te2 as te41. Use new capture labels for each timed run. Keep the te41 preview and its recorded grove pass for the visual comparison.

```bash
node scripts/bake-botanical.mjs
node scripts/bake-botanical.mjs --check
node scripts/forest-overdraw.mjs --fixed tmp/p1/te41 public
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m76-rendering,m92-forest,m123-instances,bjorli10-trial,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs')
build=tmp/p1/te42
node scripts/forest-sites.mjs "$build" default42 molde bjorli schanis
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs "$build" te42forest forest --takram "${flags[@]}"
node scripts/forest-review.mjs te41forest te42forest
node scripts/bjorli10-lowpass.mjs "$build" te42grove forest --sustained --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te42run runway --sustained --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te42repeat forest --sustained --takram "${flags[@]}"
```

## Browser observations

The deterministic rebake matched. All 263 focused checks passed, including missing pack fallback, frustum bounds, atlas coverage and flight regressions. On normal AS 33 Me launches without scenery overrides, Chrome loaded the standard pack and both distant levels at Bjorli, Molde and Schänis. These are high-altitude live flights. The ENLB grove inspection separately confirmed all four LODs active. At the matched birch view, the previous continuous pale mass breaks into visible clusters with sky in between. Pale sunlit tips and some repetitive distant shapes remain. No claim of exact local species or parity with MSFS 2024.

Recorded views were separate from the timings. The last source cleanup before the timing build shared the Norwegian palette constant, preserving its five colours. The measured pass uses the AS 33 Me scene with a scripted camera 5 m above DTM10 along the 96 m grove track, physics paused. The runway route descends to 5 m and climbs away. Each timing run used four 20 s legs on a 16 GiB Apple M5 MacBook Air, Chrome 159.0.8154.113 WebGPU Metal 3, native 1280 × 800, AC and lid open. The gate requires mean ≥59.5 fps, minimum 10 s average ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% of frames exceeding 25 ms.

| Build and route | Mean fps | Slowest 10 s fps | p99 ms | Max ms | Frames >25 ms |
|---|---:|---:|---:|---:|---:|
| te41 grove, historical | 59.90 | 59.4 | 16.8 | 66.6 | 5 / 4793 |
| te41 runway, historical | 55.19 | 50.7 | 49.9 | 83.4 | 326 / 4416 |
| te41 repeat, historical | 58.70 | 55.5 | 33.3 | 66.6 | 99 / 4697 |
| te42 grove | 59.00 | 56.8 | 33.3 | 83.4 | 74 / 4721 |
| te42 runway | 56.28 | 54.2 | 33.4 | 83.3 | 249 / 4503 |
| te42 repeat | 51.88 | 42.9 | 33.4 | 83.3 | 615 / 4151 |
| te41 paired grove | 57.38 | 53.8 | 33.4 | 50.1 | 201 / 4591 |
| te42 paired grove | 58.62 | 56.5 | 33.3 | 50.0 | 109 / 4691 |

The slow repeat prompted two consecutive grove runs using the sustained command above with tmp/p1/te41 and tmp/p1/te42 and labels te41pair42 and te42pair42. The paired result favoured te42, but the spread exceeds the difference between builds. The sustained gate failed in every run. The five new timing reports show no browser errors and fair thermal state at both endpoints. These data do not isolate the cause of the stalls. Keep performance acceptance open. The local review page starts on the matched birch pair with both video passes available below.
