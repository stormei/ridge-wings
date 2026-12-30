# M122 — Predictive world streaming

M121 is frozen at `a39947e0f72ba30b64b43088fc393f07cc000490`. The reference build and all captures, logs and raw measurements are local under ignored `tmp/` paths.

## Scheduling contract

The flight loop starts a shared world budget before arrival updates. It uses the last completed motion sample in metres east and south per wall second. Flight uses JSBSim velocity scaled by simulation rate. Explorer uses bounded camera translation. Camera rotation alone cannot steer the long-range forecast. The 120 Hz flight model and contact heights are unchanged.

- The scheduler smooths ground-track angular velocity over 0.65 seconds. At sustained rates above 0.055 rad/s it integrates a circular trajectory. A jump over 1,500 m clears the forecast. Rotation of the camera still controls visible forest priority. Terrain rings and local ground detail retain their altitude gates.
- The 15 second displacement prioritizes approaching forest cells and nearby building and road requests within existing coverage. Local traffic and terrain alignment continue every frame. Distant settlement construction and optional apron preparation can wait three consecutive requests. Near-site work bypasses deferral. Arrival coordinates account for the east scale at each site.
- Moving imagery rings look up to 60 seconds ahead at their first anchor crossing. Under pressure the default becomes 20 seconds with at most eight predicted tiles. Existing two-read speculation, demand priority, cancellation and cache limits remain. Fixed anchors are excluded. An approaching airfield can load within the existing 18 km retention radius if the forecast crosses the 14 km preparation boundary. Visibility and detailed geometry still require actual proximity and terrain coverage. The 120 second water and elevation forecasts use the orbit centre during sustained turns.
- A soft 4.6 ms CPU allocation drops to 3.1 ms on recent rendering pressure or a reserved terrain upload. Vegetation generation, packing, turn recovery and settlement work share the remaining time. Essential progress and atomic tasks may exceed this allocation. Optional hidden imagery uploads, probe refreshes and arrival preparation see exhaustion. Existing independent deadlines and explicit vegetation budgets remain in force. The scheduling policy coordinates existing queues and leaves visible draw submission, physics, required imagery and shadow correctness on their existing paths.
- Local forest banks compare a contiguous prefix in place, including terrain height, placement attributes and fade data. An identical prefix can remain resident. The first difference invalidates the suffix, even across an abandoned rebuild. Unacknowledged updates and contact repairs force a conservative upload. Projected arrival pages continue to use the full transform. No change to species, LOD, density settings, draw distance, shaders or aircraft assets.

The existing frameBudget dataset includes world timing totals in milliseconds, pressure and budget overrun counts, deferrals, maximum consecutive deferrals and requested direct forest instance upload bytes. This byte counter excludes compute compaction, fallback restores, templates, textures and other draws. It measures transfer requests, not GPU memory residency. Existing optional pass timing and vegetation counters remain separate. GPU timestamp samples were unavailable in the paired runs.

## Reproduction

Build the reference at the frozen commit in a separate checkout using the same lockfile and Node 22.23.5. Point the first output directory at this working tree's ignored tmp/m122/m121 directory. Build the candidate from M122. Run flights serially with other tests idle.

```sh
npm run build -- --outDir tmp/m122/m121
# In the candidate checkout
npm run build -- --outDir tmp/m122/release
npm run test:foundation
node --test --test-concurrency=6 tests/m122-world.test.mjs tests/*vegetation*.test.mjs tests/*forest*.test.mjs tests/*frame-budget*.test.mjs tests/*settlement*.test.mjs tests/scenery-regions.test.mjs tests/terrain-stream.test.mjs tests/terrain-motion.test.mjs tests/*arrival*.test.mjs
export FLIGHT_REPORT_DIR=tmp/m122
node scripts/m121-vegetation.mjs tmp/m122/m121 base1
node scripts/m121-vegetation.mjs tmp/m122/release final1
node scripts/m121-vegetation.mjs tmp/m122/release final2
node scripts/m121-vegetation.mjs tmp/m122/m121 base2
node scripts/m122-compare.mjs tmp/m122/base1-bjorli tmp/m122/base2-bjorli tmp/m122/final1-bjorli tmp/m122/final2-bjorli
node scripts/m114-flight.mjs tmp/m122/release m122 molde
node scripts/m114-flight.mjs tmp/m122/release m122 bjorli --runway
```

## Bjorli comparison

Apple M5, macOS arm64, headless Chrome 159.0.8154.113 WebGPU, AS 33 Me default free flight, 1280 × 800, DPR 1. Power and lid state were unrecorded. Each flight covered about 600 m in 16 seconds after speed exceeded 20 in the telemetry. Measurements are browser animation callback intervals. Samples exclude screenshots. The first reference preceded an exploratory build, then both candidate runs preceded the repeated reference. The last change after these timings connected non-Bjorli departure corridor preparation to the same policy and added apron accounting. The measured Bjorli route skips that corridor.

| Pooled across two flights | M121 | M122 |
|---|---:|---:|
| Intervals | 1,870 | 1,887 |
| Median | 16.7 ms | 16.7 ms |
| p95 | 16.8 ms | 16.8 ms |
| p99 | 33.4 ms | 33.3 ms |
| Over 25 ms | 47 (2.51%) | 30 (1.59%) |
| Over 50 ms | 0 | 2 |

The individual counts over 25 ms were 28 and 19 on M121, 15 and 15 on M122. The second M122 flight recorded 50.1 and 66.7 ms at about 0.90 and 1.05 seconds. Both reference flights also recorded intervals around 50 ms near startup. The traces do not isolate the cause. The proposed 20% p95 improvement and 50% reduction in intervals above 50 ms were not achieved.

| Estimated vegetation in view | Start | 4 s | 8 s | 16 s |
|---|---:|---:|---:|---:|
| M121 first | 56,994 | 63,203 | 67,286 | 69,147 |
| M121 repeat | 56,573 | 62,993 | 67,151 | 69,155 |
| M122 first | 57,032 | 63,512 | 67,126 | 69,374 |
| M122 repeat | 56,994 | 63,269 | 67,197 | 69,147 |

The CPU estimates are close and vary with publication timing. The paired exterior captures showed similar hillside coverage, terrain, sky and aircraft. All four flights reported WebGPU and no browser errors. These short runs cannot establish sustained performance, memory stability, or absence of pop-in across all sites. The turn model was exercised with deterministic tests. No uninterrupted cross-country endurance flight was performed.

## Release checks

The production build, 137 focused tests and all four foundation groups (422, 181, 42 and 8 checks) passed with no skips. Separate WebGPU smoke runs passed without browser errors at Molde (chase, cockpit, gear, flap and drive, resize, exterior return) and Bjorli (cold cockpit, exterior). The runway reported 10 and 14 indirect vegetation pages respectively. These pass-profile runs are excluded from the comparison. The local test server serves the scheduler on port 4177.
