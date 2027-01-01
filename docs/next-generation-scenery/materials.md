# M2–3 · Surface detail and ground clutter

**Status** — Experimental in the working tree based on M1 `b4cfc8c4`. This implementation predates the [standards review](../engineering/RENDERING_STANDARDS.md). The native performance gate failed. Preserve M1 for independent comparison. [ADR 0001](../engineering/adr/0001-regional-surfaces.md) describes alternatives and rollback.

## Changes under review

The common photographic flight material uses a [linear KTX2 field](../bjorli-ktx2.md) derived from CC0 lichen rock, withered grass and forest floor scans. A fine projection repeats at approximately 2 m before warping. A roughly 14 m projection breaks up patches. These are relative height and colour cues. The shader mixes surface cover, rock slope, road and water masks, convexity and exposure to adjust relief, colour and roughness. Bright edges get a separate response. The moisture proxy does not simulate rain or snow mass. Footprint and distance filter both scales. The contribution ends by 460 m. Ground contact and the flight model are unchanged.

The first detailed variant exceeded WebGPU's 16 sampled texture slots. The revised path uses the soil binding when the packed map is available and reuses its fine scan for close occlusion. Ordinary sites add one binding. Existing masks are more specific near Bjorli. [Small geometry](ground-clutter.md) is shared, with class-dependent distribution. Reviewers should compare each switch independently and verify early loading, the JPEG fallback and non-Bjorli mask coverage. The separate planner and showcase paths are outside this experiment.

## Evidence from Bjorli

Same [M1 protocol](validation.md) using Chrome 159.0.8154.113, WebGPU on Apple M5 with 16 GB, AC, lid open, 1280 × 800 native, AS 33 Me. No thermal sensor reading was available. The two recorded routes used a moving landscape camera, paused flight, Takram cinematic, cover 38% and wind control 12 kt. Separate runs omitted recording. The new meadow route spans 96 m from the Grove preset, 2.6–11 m above DTM10. The runway route descends from 41 to 5 m relative to runway level. Captures compare equal poses. Stream arrival, animated lighting and history are potential differences.

| 20 s runway timing | Intervals | FPS | 1% low | Median / P95 / P99 ms | Maximum ms | Above 25 ms |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| M1 | 1192 | 59.55 | 34.26 | 16.7 / 16.8 / 16.8 | 33.4 | 9 |
| First renderable candidate | 1037 | 51.81 | 19.97 | 16.7 / 33.4 / 50.0 | 50.1 | 136 |
| Same build, clutter disabled | 897 | 44.81 | 15.87 | 16.7 / 33.4 / 50.1 | 83.3 | 258 |
| Same build, materials disabled | 883 | 44.11 | 15.43 | 16.7 / 33.5 / 50.1 | 83.3 | 266 |
| Revised candidate | 1162 | 58.05 | 19.98 | 16.7 / 16.8 / 33.3 | 116.7 | 27 |

The disabled runs got slower as page preparation grew from roughly 19 s to almost one minute. The revised run settled in about 19 s. These sequential runs show significant drift. There is no controlled attribution of cost to either feature or proof of thermal throttling. The revised run loaded six ASTC maps. The new transfer was 5,487,714 bytes as reported by the resource entry.

**Live flight.** A separate 63 s native AS 33 Me flight covered 2324 m. The three 21 s legs measured 58.01 exterior, 59.72 cockpit and 57.24 exterior FPS. Overall 58.32 FPS across 3675 intervals, median 16.7 ms, P95 16.8, P99 33.3, maximum 83.4, 96 intervals above 25 ms, slowest rolling 10 seconds 56 FPS. Native resolution held throughout. The pacing assertion failed with no reported page errors. The 64 JS heap samples ranged from 1066 to 1615 MiB and ended at 1331 MiB. They exclude GPU storage and do not establish long-term stability. The one-hour check, secondary GPU and per-pass timestamps remain open.

**Visual inspection.** The initial white rounded stones stood out against the clearing. The revised pass shows darker irregular rocks at 17–19.5 s and visibly mottled litter between plants. A forked branch is visible at 0–2.4 s but still looks smooth. Similar mottles recur across the opening. The runway verge shows a smaller change in dry and green patches. At 7–12 s the asphalt and main mown strip stayed clear in the sampled views. No obvious moving square boundary appeared in those samples. Fine popping and off-axis reflection continuity remain unproven. Revised submissions ranged from 290 to 309 objects in five meadow views and 0 to 22 by the runway. These counts are after the camera cone and before rasterization. A separate Schänis free-flight check loaded the shared map without validation errors. The launch minimum is 500 ft AGL, above the clutter window. Zero submitted objects there cannot certify off-site low-pass placement.

## Reproduction

Use a unique build and run label each time. For both revisions run the same camera harness. Local QA used an isolated copy adding browser and instance telemetry under `tmp/m23qa/`. Keep outputs ignored.

```sh
npm run build -- --outDir tmp/m23-review/build
node scripts/bjorli10-lowpass.mjs tmp/m23-review/build m23-meadow meadow --takram
node scripts/bjorli10-lowpass.mjs tmp/m23-review/build m23-run runway --takram
node scripts/bjorli10-lowpass.mjs tmp/m23-review/build m23-time runway --takram --timing-only
node scripts/m140-validation.mjs tmp/m23-review/build m23-native --native
node --test tests/*terrain*.test.mjs tests/*ground*.test.mjs tests/m41-rocks.test.mjs tests/m93-airfield.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs tests/relief-detail.test.mjs tests/babylon-scenery-textures.test.mjs tests/babylon-materials.test.mjs tests/m132-rendering.test.mjs tests/babylon-geometry.test.mjs
npm run test:foundation
```

The production build and 228 focused tests passed. The first foundation group passed 426 of 428 and stopped before later groups. Failures in `m2-render.test.mjs` and `m35-region.test.mjs` match the [previously reproduced failures](validation.md) for an older shader expression and the forest inventory. No expectations were changed to clear these failures. The local comparison gallery decoded ten image pairs and four 1280 × 800 recordings and passed an interactive divider check.
