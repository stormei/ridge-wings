# M121 — Vegetation during motion

Baseline M120 is `e9b2da5bb986b1f0bef5a9a500a27e5a33af6478`. The vegetation layer previously seeded up to 96 airborne tiles within 4.5 km only when a regional forest stream was present. An overdue camera repack could suspend the generator. Distant terrain could remain bare until motion eased.

The common scheduler now prioritizes the current view before off-axis cache extensions, with a 650 m local reserve. It visits uncached visible tiles up to 6.2 km within the existing quality range. The first pass uses up to 512 candidates per nearby tile, including ground cover, thinning to 64 per distant tile. Later work extends the same sequence. Empty cached habitat is rechecked during ordinary regeneration. A mask refresh no longer restarts the early pass over cached empty terrain.

Generation retains 22% of the work slice even during overdue repacks. In adaptive mode the first pass gets an extra 0.5–1.4 ms depending on frame interval. The minimum interval between incremental publications during this pass falls from 190 to 150 ms. Explicit work budgets remain in force. No changes to draw distance, final density settings, terrain contact, exclusions, LOD, tree assets or fade shaders.

## Checks

```sh
node --test tests/vegetation*.test.mjs tests/m35-forest.test.mjs tests/m92-forest.test.mjs
npm run build -- --outDir tmp/m121/build
node scripts/m121-vegetation.mjs tmp/m121/build final
node scripts/m121-vegetation.mjs tmp/m120/build reference
```

The new fixed-work regression advances 2 m per update at 340 m above a synthetic forest. It scans submitted non-shadow instances every fifth update. On M120 no instance beyond the original 5 km line was present after 100 updates. The new code submitted 4,174 there by update 35 while refinement continued. This uses a simulated work clock and does not measure real time or GPU visibility.

## Moving Bjorli comparison

Apple M5, macOS arm64, Chrome 159.0.8154.113 WebGPU, 1280×800 at DPR 1, default AS 33 Me free flight. Both production builds flew about 600 m in 16 seconds without pausing or reporting browser errors. The CPU estimate of vegetation in view was as follows.

| Seconds | M120 repeat | M121 |
| --- | ---: | ---: |
| 0 | 9,869 | 19,155 |
| 4 | 10,475 | 18,343 |
| 8 | 15,721 | 18,530 |
| 12 | 19,427 | 23,173 |
| 16 | 25,788 | 26,750 |

Both builds still had work pending at 16 seconds. The captures showed forest on the slopes in both builds. The new run recorded 381 animation frame intervals versus 423 on M120, with a 66.7 ms 95th percentile for both. An earlier M120 run recorded 829 intervals and 53,083 in view at four seconds. Startup state and timing varied considerably. These short samples illustrate earlier coverage in the paired flights and a possible frame cost. They cannot establish a consistent speedup or a percentage gain across locations.
