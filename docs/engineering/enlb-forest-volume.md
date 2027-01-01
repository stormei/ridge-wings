# Bjorli forest rendering · te32 to te35

31 December 2026 · Experimental · [Decision](adr/0013-enlb-shoots.md) · [Control](terrain-engine-2-forest.md) · [Research](research/VEGETATION.md)

## Implementation

The Bjorli M6 opt-in retains stem placement, exclusion masks, surveyed species groups, aircraft, native resolution and existing ranges. The detailed geometric templates and texture set are shared during the flight. Branch optics and long-range whorl deformation use the regional mask and the automatic species setting. Some manual overrides and alternate grass or summer settings use different mask paths.

| Tree level | Change |
| --- | --- |
| LOD 0 | Five folded sprays per main shoot with separate trailing and leading pairs. Conifer mask and normal at 2K. Pine whorls spread laterally. The standard M55 mask path uses a broadleaf photograph on original twig layouts. |
| LOD 1 | Closed irregular volumes with rotated normals and side clusters. Spruce averages 83 triangles and other forms 80. |
| LOD 2 | Projected crowns vary whorl placement by tree seed, preserving depth cues in the cinematic path. |
| LOD 3 | Distant silhouettes inherit the whorl offsets and shared pigmentation, filtered by projected size. |
| Shadow | Existing ground projection retained. |

Optical depth follows crown position, surface orientation and coverage. Thin vegetation transmits more light from behind. The direct and transmitted branches share one incident budget and use the existing terrain and cloud shadows. The optical coefficients and photographic colour balance are artistic estimates. See [licensing and encoder instructions](../../ATTRIBUTION.md). The new GPU workload forecast reserves a warm reflection slot against optional uploads and probes. A synthetic trace reduced 20 coincident terrain submissions to one while completing 20 captures, 20 uploads and 19 probes. It measures queue policy only.

## Visual trials

te33 introduced branches, packed normals and the first palette correction. In pose 195, trees on the right appeared partly transparent. te34 narrowed the rank fade close to the viewer and limited mask blur on grazing standard-detail cards. Arrival and LOD fade windows remain active. In that sky-edge crop the share occupied by non-sky pixels changed from 24.2% in te32 to 59.4% in te34. Isolated classifications fell from 38.46 to 11.76 per thousand pixels. The extra coverage explains some of that reduction. This is a spatial diagnostic, not a temporal flicker measurement. te35 adds the broadleaf map, less droop at birch tips, shorter upper pine shoots and more muted deciduous pigments.

## Final colour and silhouette check

Run `node scripts/enlb-forest-colour.mjs te32forest te35forest`. Local JPEGs under tmp/b10/references are optional. The script records the regions and rejects near-black, neutral and blue pixels to compare vegetation candidates on uncalibrated images. The photographs differ in season, sun, distance and processing. These are medians of selected pixels, not species-specific target values. The spruce label identifies a fixed conifer view without establishing the identity of each tree in the crop.

| Sample | Hue in degrees | HSV saturation | Red / green | Blue / green |
| --- | ---: | ---: | ---: | ---: |
| Airfield aerial | 55 | .318 | 1.022 | .709 |
| Airfield aerial 2 | 52 | .453 | 1.066 | .585 |
| Hotel branches | 55 | .465 | 1.032 | .569 |
| Hillside near cabins | 76 | .226 | .929 | .783 |
| Conifer 195 control → final | 80 → 69 | .464 → .472 | .848 → .935 | .536 → .529 |
| Broadleaf 450 control → final | 78 → 71 | .620 → .535 | .819 → .904 | .381 → .465 |
| Stand 585 control → final | 88 → 75 | .453 → .444 | .785 → .893 | .550 → .556 |

The final 195 sky crop contains 10.81 isolated pixels per thousand with 52.17% non-sky coverage. A narrow density fade makes retained near trees more opaque but may reveal more abrupt changes when the density setting is changed. Broadleaf sprays still appear angular, with stronger saturation than the photo crops. Conifer tips can look spiky and individual background crowns repeat. Coverage, spacing and projection tests cannot establish visual parity with another engine.

## Reproduction

Use the same two local survey binaries, production Vite configuration, hardware and flags as the [te32 control](terrain-engine-2-forest.md). Node 22.23.5, Apple M5 MacBook Air 16 GiB on AC with lid open, Chrome 159.0.8154.113 WebGPU, 1280 × 800 native. Output names below identify the retained trial. Choose fresh labels and directory for a new run.

```bash
build=tmp/p1/te35
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 )
node scripts/bjorli10-lowpass.mjs "$build" te35forest forest --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te35grove forest --sustained --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te35run runway --sustained --takram "${flags[@]}"
node scripts/forest-review.mjs te32forest te35forest
node scripts/enlb-forest-colour.mjs te32forest te35forest
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs')
git diff --check
```

230 focused tests passed. The camera traverses a 96 m opening at 5 m above DTM10 with physics paused. The separate runway replay uses the airstrip reference. The recordings are excluded from timing. Neither replay measures live JSBSim performance. Inspection includes a mix of distances, with individual LOD variants also checked via shader composition. The camera does not force each LOD in isolation.

## Native WebGPU timing

Each timing run has four 20-second legs. Acceptance requires mean ≥59.5 fps, worst ten seconds ≥58 fps, p99 ≤17.5 ms, maximum ≤50 ms and ≤0.5% of intervals above 25 ms.

| Version and route | Mean fps | Worst ten seconds | p99 ms | Max ms | Above 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| te32 grove | 59.58 | 58.3 | 16.8 | 50.0 | 33 / 4767 |
| te34 grove | 59.38 | 56.2 | 33.2 | 49.9 | 49 / 4751 |
| te32 runway | 54.83 | 50.3 | 50.0 | 133.3 | 344 / 4387 |
| te34 runway | 49.04 | 43.4 | 50.1 | 83.4 | 736 / 3924 |
| te35 grove | 59.38 | 56.6 | 16.8 | 66.7 | 45 / 4751 |
| te35 runway | 53.07 | 47.4 | 50.0 | 83.4 | 447 / 4247 |

The final grove legs averaged 59.40, 60.00, 58.90 and 59.20 fps. Both final timing reports had zero browser errors, thermal state fair at both endpoints and failed timing assertions. The final runway average was 1.76 fps below the retained te32 sample. These samples span different runs with multiple changes. They cannot attribute a regression to a single pass or establish an improvement from the scheduler. Keep the experiment opt-in. The local slider decoded all ten 1280 × 800 stills and both WebM recordings in Chrome.
