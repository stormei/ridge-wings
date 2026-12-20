# Independent M19 lighting review

The following checks use Node 22.23.5 and the M18 commit `f865cba`. The focused suite passed 55 tests including both AS 33 flight variants.

```sh
node --experimental-strip-types --test tests/m19-*.test.mjs tests/babylon-{aerial-perspective,sky,lighting,directional-sky,ridge-light,cinematic-land,cinematic-daylight}.test.mjs tests/as33*-flight.test.mjs
node scripts/m19-verify.mjs
```

The aircraft assets, aircraft renderer sources, JSBSim data and AS 33 preset lines matched the archived revision. The standard Bjorli NullEngine test exercises both settings of the new scenery switch. It checks the separate scenery skylight direction and tint while the aircraft pass retains the original undefined directional controls at standard quality. It also checks the active terrain and vegetation shader sources. This protects lighting inputs without asserting that a cockpit reflecting a changed world has identical pixels.

## Matched visual checks

```sh
node scripts/m19-views.mjs 18
node scripts/m19-views.mjs 19
node scripts/m19-verify.mjs tmp/m19
```

The capture script loads archived rendering modules and environment code for the reference and shares the review harness across both versions. The lead captured paused WebGPU views on Apple M5, Chrome 159.0.8154.108, 1280 × 800, 12 kt and standard atmosphere. The review requests low cloud quality. I independently inspected matched images and compared their decoded values. The checks require matching viewpoint, time, wind, resolution, browser, CPU, reported LODs, settled state and no recorded renderer errors. Moving clouds and water still influence frame differences.

| View | Local hour | M18 mean luma | M19 mean luma | Mean absolute change |
|---|---:|---:|---:|---:|
| Bjorli valley | 14 | 111.31 | 114.96 | 4.59 |
| Romsdalen | 17 | 101.17 | 105.04 | 6.28 |
| Trollveggen | 08 | 105.61 | 110.29 | 5.49 |
| Eikesdalsvatnet | 14 | 67.72 | 70.03 | 5.51 |
| Åndalsnes | 14 | 106.26 | 112.02 | 6.58 |
| Romsdalsfjord | 20 | 104.16 | 115.56 | 14.25 |
| Moldefjord | 14 | 124.45 | 126.41 | 9.13 |
| Open sea | 21 | 153.95 | 153.92 | 11.39 |

These measurements use weighted 8-bit display RGB. Romsdalen shows a clearer separation between the near cliff, blue-shadowed valley and distant peaks. Bjorli retains runway and forest detail. At Trollveggen the recessed slopes look cooler and less harsh, with some reduction of overall contrast. Existing diagonal texture patterns on the steepest faces remain visible. No clipping increase was measurable at 0.001 percentage point precision in these three pairs using luma below 3 or above 252.

The late Romsdalsfjord view had the largest mean absolute difference. The water glint is still present and near hillside contrast is lower. Eikesdalsvatnet retained the cliff outline. Offshore, the solar disk and reflection remained visible with 0.009% of M18 pixels and 0.007% of M19 pixels above 252. Both offshore snapshots reported 48 failed terrain requests each, so these support sky and water inspection only. The other seven pairs reported zero failures. No renderer errors were recorded.

Static checks do not establish frame rate, uninterrupted flight or the accuracy of simulated atmospheric conditions. Extended browser benchmarks remained paused.
