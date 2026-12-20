# Independent M18 route and regression audit

From the repository root with the project Git history and Node 22.23.5, run the following offline checks.

```sh
node scripts/m18-verify.mjs
node --experimental-strip-types --test tests/m{14,15,16,17,18}-*.test.mjs tests/{fjord-material,summer-water}.test.mjs tests/{as33-flight,as33me-flight}.test.mjs
```

The route audit checks M14 `cd98bd7`, M15 `1e615d8`, M16 `476a792`, M17 `5acfb67` and the marine port `b37528a`. These revisions restricted the coast mask to a Molde departure. All five share one regional elevation scheduler blob. The audit loads that archived implementation once and compares it to the current one. The regional elevation pack, NVE tile pack, coastal rasters, grid source, hydro scheduler, AS 33 assets, aircraft configuration lines and JSBSim data matched the baselines. The regression run included the AS 33 Es and Me WASM checks, M14–M17 terrain and water cases, and the Moldefjord spectra.

## Observed results

The 163.51 km test path follows Bjorli through Romsdalen to Åndalsnes, crosses Romsdalsfjord, visits Molde airport and continues west to 62.90° N, 5.80° E. Fifteen waypoints yield 3,276 positions at most 50 m apart. Prediction uses 50 m/s. Each loader settles between positions.

| Measurement | Archived scheduler | M18 |
|---|---:|---:|
| Missing route heights | 0 | 0 |
| Peak moving elevation entries | 146 | 146 |
| Peak extra forecast entries | 0 | 21 |
| Regional base loads | 259 | 283 |
| Forecast loads reused | 0 | 120 of 144 |
| Hydro tiles loaded / evicted | 45 / 36 | 45 / 36 |
| Peak hydro tiles | 14 | 14 |

With external DEM reads forced offline, each nearest z11 height sample matched the archived result exactly, spanning 0 to 1,687.25 m. Prediction incurred 24 extra base loads. Counters describe loader activity with decoded files cached in memory. They do not measure network traffic, frame rate or latency.

The coast replay passes real PNG bytes to the production scheduler through a mock image loader and canvas. It visited 24 centre tiles with 79 reads including the overview and at most nine detail slots. Independent bilinear sampling using the manifest and gutter agreed with the CPU sea query at every position. There were 1,851 sea samples and 37 land-water transitions. This checks consistency with the supplied coastal masks. It cannot establish their survey accuracy.

The separate NullEngine test checks upload bounds, byte lengths, repeat binds, paired channel updates and replacement of shelf data after an initial bind without a lake. An undersized overview buffer found on review was corrected before the passing run.

The tests do not render pixels, exercise aerial imagery or establish uninterrupted flight. Short visual inspections are separate. Extended browser benchmarks remain paused.

## Visual evidence review

The final focused run passed all 98 tests. I independently inspected the lead's 1280 × 800 Chrome WebGPU captures. Moldefjord and the offshore view show continuous rippled water. At Åndalsnes the revised rendering shows a lighter plume extending downstream of the bridge. The transition from river to fjord is softer, although the colour difference is still visible. Some waterfront buildings appear to overhang the water. The plume approximates freshwater mixing using the direction and width of up to four loaded river mouths.

Before the horizon clipping change, a capture 9.5 seconds after a large jump to Eikesdalsvatnet showed grey gaps across the slopes and lake. The revised clip uses the widest visible photographic ring covering the camera when available. The repeat at 9.5 seconds and the later settled view both show a continuous cliff and lake outline consistent with the archived M17 view. This check covers one large camera change and does not establish gap-free rendering throughout a live flight.
