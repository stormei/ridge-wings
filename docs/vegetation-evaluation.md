# Vegetation rendering evaluation, 14 December 2026

## Results after implementing the recommendations

The [updated renderer](vegetation-engine.md#keeping-the-forest-in-view) keeps a local forest cache behind the aircraft and prepares trees near the incoming edge of the screen during turns. The same camera, lighting, hardware, threshold and viewer settings as the baseline were used for the repeat. Each entry is a single warmed trial. The numbers are the fraction of the frame that differed from that version's own settled view when the turn ended.

| 90° camera rotation | Before | Updated |
| --- | ---: | ---: |
| Adaptive, 60 Hz, 4 s | 0.43% | 0.00% |
| Adaptive, 60 Hz, 1 s | 15.19% | 0.00% |
| Adaptive, 60 Hz, 0.25 s | 34.49% | 0.00% |
| Adaptive, 30 Hz, 4 s | 14.56% | 0.00% |
| Adaptive, 30 Hz, 1 s | 34.49% | 0.00% |
| High, 60 Hz, 4 s | 0.00% | 0.00% |
| High, 60 Hz, 1 s | 3.04% | 0.00% |

No pixel exceeded the threshold in any of those arrival comparisons. In a separate Adaptive sweep, advance 3° every other animation frame. At each multiple of 15°, save the frame in motion. Revisit the six poses in reverse order, allow each to settle and compare. No pixel exceeded the threshold at these six checkpoints either. These checks establish coverage on this hillside. The queue can still be working in other directions, and a cold start or a camera cut beyond the cache can reveal delayed trees.

The one-second 30 Hz turn used up to 41,623 temporary tree instances and up to 9.2 ms of CPU time in a single vegetation update. The cache increases memory usage. The renderer retains the same per-preset density and tree caps.

After the terrain scheduling changes, the 0.25 s and 1 s Adaptive turns at 60 Hz again had zero differences over threshold. In a separate 1 s repeat at 30 Hz, the arrival frame also matched the earlier settled frame at the same quality. During the subsequent hold, Adaptive reduced the quality factor from 1.00 to 0.88. The arrival image differed from that lower-detail result by 91,260 pixels (9.90%). A change in detail can remain visible even with full directional coverage.

The [405-frame moving checks](vegetation-engine.md#motion-measurements) also compare the outgoing and incoming buffers at each handover with camera and time held fixed. The 100 m turn recorded 41 changed pixels summed across 52 handovers, with 15 in the worst one. The previous renderer recorded zero in 36 handovers, but lacked the incoming hillside during a fast look. The 28 m pass recorded two changed pixels across 37 handovers, matching the previous total of two. These checks cover only abrupt changes at handover. The frame readbacks make these runs unsuitable for speed comparisons.

### Shimmer and rendering cost

The following High measurements use the same one-pixel displacement, alignment and paired GPU timer procedure described below. Added GPU time measures drawing vegetation in the fixed viewer. It excludes generating positions, preparing draw lists and the rest of the simulator.

| View | Changed pixels before → updated | Vegetation triangles before → updated | Added GPU time before → updated |
| --- | ---: | ---: | ---: |
| Forest edge | 3,833 → 84 | 3,903,400 → 2,975,632 | 12.55 → 11.91 ms |
| 100 m | 28,224 → 154 | 3,546,814 → 2,948,145 | 11.14 → 11.06 ms |
| 500 m | 19,846 → 59 | 1,276,702 → 1,090,830 | 4.64 → 7.41 ms |
| 2,000 m | 4,609 → 152 | 351,586 → 351,586 | 4.08 → 4.74 ms |

At 100 m the four original in-view counts were reproduced exactly, from 31,912 on Low through 290,560 on Ultra. At the edge, vegetation draws fell from 76 to 52. Putting the fade pattern in tree-relative coordinates clearly reduced the displacement error. Fine stippling is still visible on some partially faded crowns. Reduced geometry did not consistently lower total GPU time. The paired cost at 500 m rose even as triangle count fell. The measurements cannot separate shader cost from changing GPU clocks and load across runs.

In the three High SR16 inspection views, spruce retained narrow dark crowns, pine had more exposed trunks and subdued copper branches, and the deciduous stand was lighter with rounded crowns. The outlines still repeat on densely wooded slopes and individual foliage sheets are visible up close. Grass now forms patches that follow world coordinates across tile boundaries.

In one complete High circuit the viewer rendered 3,240 frame intervals at 60.0 FPS with a worst interval of 16.8 ms and a median GPU reading of 12.59 ms. Median in-view count changed from 148,077 to 147,847, triangles from 3,948,168 to 3,234,976, and draws from 53 to 47. The renderer estimated 90.35 MiB of vegetation memory, up from 65.88 MiB. Median vegetation update time was 3.6 ms and p95 was 3.8 ms.

### Terrain changes

An intermediate version rejected whole tiles while a new terrain height was being processed. A regression test raised a forested surface by five metres while generation and packing spanned several frames. That version lost coverage. The renderer now retains the previous tree positions, checks their heights against the current terrain and exchanges the stand when its replacement is ready. The turn measurements above use fixed terrain, so this additional correction only affects the streaming flights.

### Simulator flights

The final AS 33 flights used the Adaptive preset in Chrome 158 on Apple M5 with ANGLE Metal, 1,280 × 720 at device pixel ratio 1. The routes and timing windows are described [below](#moving-performance). These are single runs of the whole scene. The last column measures the vegetation update on the CPU, excluding GPU drawing and render submission.

| Route | FPS before → updated | Updated p95 / p99 | Worst before → updated | Intervals over 50 ms before → updated | Median scene GPU before → updated | Vegetation CPU median / p95 / max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bjorli, 60 s | 47.01 → 46.47 | 33.4 / 50.0 ms | 83.3 → 66.7 ms | 10 → 8 | 22.21 → 22.67 ms | 1.7 / 1.8 / 9.1 ms |
| Starmoen, 30 s | 59.95 → 48.39 | 33.4 / 33.4 ms | 33.4 → 50.0 ms | 0 → 0 | 16.14 → 22.21 ms | 1.7 / 1.8 / 3.9 ms |

| Updated medians | Generated | Submitted | In view | Triangles | Draws | Estimated MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bjorli | 445,770 | 123,006 | 93,883 | 2,343,570 | 38 | 58.45 |
| Starmoen | 338,719 | 98,296 | 72,213 | 214,638 | 9 | 45.88 |

At Bjorli the 66.7 ms interval followed 23.0 ms in render submission, 1.8 ms in scenery and a 1.7 ms forest update within scenery. The next longest interval, 66.6 ms, followed 10.3 ms in submission and 7.9 ms in scenery, with 7.4 ms in vegetation. The automated descent ended among branches. At the start and end, 5,757 and 25,221 unique plant bases within 750 m were checked. All matched terrain within 5 mm. The samples did not reveal any suspended roots.

Starmoen was slower despite nearly identical in-view counts, triangles and draws. Both runs still logged the startup sampler warnings mentioned below. An intermediate build before the last scheduling adjustment reached 44.02 and 56.54 FPS respectively, with isolated intervals above 250 ms. Neither the timing variation nor those outliers can be attributed to vegetation alone. There is no consistent full-simulator frame rate gain.

To isolate the fade shader at Starmoen, freeze the scene at 14 s and alternate direct scene draws with the new fade, the old screen-space fade and vegetation hidden. Keep geometry, uniforms and the camera fixed. Reverse the order each round and discard six warm-up rounds. Across 48 paired GPU measurements, the median difference between fades was +0.06 ms (middle half from −0.03 to +0.28 ms). Vegetation added 2.86 ms with the new fade and 2.81 ms with the old one. The initial WebGL error was read and cleared before this repeat. No new errors or disjoint timer events occurred during the comparison. This single distant view with 97,063 submitted trees does not explain the whole-flight slowdown.

### Verification

Rebuild the local crown atlas with `node scripts/bake-vegetation.mjs`. The 58 checks in `node --test tests/*vegetation*.test.mjs` passed, including the new terrain, turn, mesh and upload tests. The [wider Node test command](vegetation-engine.md#reproduction-and-checks) passed all 303 checks and `npm run build` completed with chunk size and plugin timing warnings. Measurements and captures are in the ignored local `tmp/forest-run/continuity/` directory.

## Baseline before the changes

At Bjorli a one-second 90° look to the side left a broad, sharply bounded wedge of bare ground on the left of the view. Forest filled the wedge while the camera stood still. The [previous buffer test](vegetation-engine.md#motion-measurements) checked for abrupt changes at individual swaps. A gradual fade can pass that check even when the incoming sector is missing.

## Moving performance

Chrome 158, WebGL2 through ANGLE Metal on Apple M5, 1,280 × 720, device pixel ratio 1. The working tree was based on `46273c9` with the same vegetation sources and atlases as the preceding measurements. Each row is one new run. Both simulator runs used the AS 33, Adaptive and the corresponding SR16 tile. The viewer uses simpler terrain and lighting.

| Run | Duration | FPS | p95 / p99 frame interval | Worst | Intervals over 50 ms | Median scene GPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Bjorli flight](http://127.0.0.1:4173/?location=bjorli&aircraft=as33&perf=1&flighttest=1&autotest=1) | 60 s | 47.01 | 33.4 / 33.4 ms | 83.3 ms | 10 | 22.21 ms |
| [Starmoen flight](http://127.0.0.1:4173/?location=starmoen&aircraft=as33&perf=1&flighttest=1&autotest=1) | 30 s | 59.95 | 16.7 / 16.8 ms | 33.4 ms | 0 | 16.14 ms |
| [Bjorli forest circuit, High](http://127.0.0.1:4173/vegetation.html?view=flyby&quality=high&dpr=1) | 54 s | 59.98 | 16.7 / 16.8 ms | 33.4 ms | 0 | 12.64 ms |

| Median vegetation counters | Generated | Submitted | In view | Triangles | Draws | Estimated MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bjorli flight | 206,019 | 126,178 | 95,245 | 2,868,512 | 40 | 47.0 |
| Starmoen flight | 175,423 | 98,196 | 72,184 | 214,272 | 9 | 38.5 |
| Forest circuit | 327,838 | 194,701 | 148,077 | 3,948,168 | 53 | 65.9 |

Generated includes ground cover. Submitted counts tree and shrub instances including overlap and the motion reserve. In view counts unique candidates before occlusion and fragment rejection in the last completed camera update. Triangles and draw calls include vegetation shadows and ground cover. Memory is the engine's estimate. Counts and memory are sampled once per second in flight and five times per second on the circuit.

- The Bjorli repeat was below the previous 49.0 FPS with the same 33.4 ms p95 and ten intervals over 50 ms. Only five of the ten exceeded 55 ms. In the first 30 s the flight averaged 50.7 FPS with 1.33 million median vegetation triangles and 23 draws. In the second half it descended into the trees, averaged 43.3 FPS and reached 5.02 million median triangles and 80 draws. In-view counts rose only from 93,425 to 99,047. All ten long intervals occurred in this second half.
- The 83.3 ms outlier followed 63.7 ms of render submission and 7.1 ms in the combined scenery update. These are CPU-side measurements across the scene. They cannot isolate which draw or upload stalled. The Starmoen samples used only the two distant tree representations. Its result does not predict performance near the canopy.
- On the viewer circuit, vegetation updates took 3.6 ms median and 3.7 ms p95. Streaming was pending in 225 of 271 snapshots. Ongoing work alone is a poor measure of visible holes.
- The Bjorli ground probes at the start and end found 6,477 and 35,515 unique submitted plant positions within 750 m. Every sampled base matched the simulator surface within 5 mm. The small independent mesh ray checks also agreed within 5 mm. These two snapshots cannot rule out transient gaps during terrain updates.

To repeat, run `npm run dev` and open one linked page at a time. For the flights start an independent animation-frame trace after 12 s and 8 s of simulation respectively. For the circuit start from the settled 100 m view and select Forest fly-through for one loop. Count intervals divided by their summed duration. Take GPU readings only when the scene timer sample counter increases. These are medians of the existing smoothed scene timer, with 158, 119 and 400 readings respectively. Screenshots and geometry probes were outside the timed traces. Both flights logged WebGL sampler mismatch warnings at startup. The measurements exclude startup and do not establish the cause of those warnings.

## GPU cost in the same view

At the [100 m viewpoint](http://127.0.0.1:4173/vegetation.html?view=100&quality=high&dpr=1), let the queue and fades finish, freeze the view and alternate full renders with the vegetation meshes hidden. Keep terrain and its baked colour unchanged. Use WebGL2 disjoint timer queries around the render, reverse the order every cycle, discard four warm-up cycles and retain 28 pairs per preset. The last column is the median of paired differences. This measures the incremental drawing cost in this scene, excluding streaming and simulator systems.

| Quality | Generated | Submitted | In view | Triangles | Draws | MiB | Scene GPU | Added GPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 85,648 | 39,220 | 31,912 | 388,826 | 20 | 27.9 | 5.40 ms | 2.02 ms |
| Medium | 180,360 | 93,605 | 76,089 | 1,434,408 | 28 | 39.0 | 8.21 ms | 5.25 ms |
| High | 351,814 | 208,424 | 172,207 | 3,546,814 | 44 | 60.2 | 13.65 ms | 11.14 ms |
| Ultra | 503,421 | 340,738 | 290,560 | 4,960,390 | 59 | 81.0 | 14.18 ms | 12.08 ms |

At 100 m on High, hiding each group separately saved 2.63 ms for near detail including ground cover, 2.51 ms for the middle meshes, 1.59 ms and 0.78 ms for the two distant levels, and 0.50 ms for shadows. These differences interact through depth testing and draw order and should not be added. At 500 m the entire forest added 4.64 ms and the near tree count was zero. A preset budget caps visible candidates. It does not guarantee that many trees in every view.

The [forest edge](http://127.0.0.1:4173/vegetation.html?view=edge&quality=high&dpr=1) was the most expensive fixed High view tested. Vegetation added 12.55 ms. Hiding only the nearest group saved 6.77 ms, compared with 0.47 ms for shadows. The [2,000 m view](http://127.0.0.1:4173/vegetation.html?view=2000&quality=high&dpr=1) added 4.08 ms.

## Motion and appearance

### Coverage after turning

Use a fresh Bjorli viewer at 100 m above terrain, local east −355 m and south 845 m. Aim at a horizontal offset of (400 sin a, 400 cos a) metres and 105 m down. Start at a = −2.12 radians. Allow the scene to settle, increase a by π/2 at a constant rate, then hold camera and lighting fixed. Compare each frame below with the final still in that trial. A pixel counts when the sum of absolute differences across 8-bit RGB exceeds 30. Percentages use the entire frame including sky. This detects late coverage and detail changes, including intended fades. It does not measure the fraction of missing trees.

| Mode | Update rate | Duration of turn | On arrival | After ~0.5 s | After ~1 s |
| --- | ---: | ---: | ---: | ---: | ---: |
| High | 60 Hz | 4 s | 0.00% | 0.00% | 0.00% |
| Adaptive | 60 Hz | 4 s | 0.43% | 0.03% | 0.00% |
| High | 60 Hz | 1 s | 3.04% | 0.50% | 0.00% |
| Adaptive | 60 Hz | 1 s | 15.19% | 3.93% | 2.17% |
| Adaptive | 60 Hz | 0.25 s | 34.49% | 7.53% | 4.56% |
| Adaptive | 30 Hz | 4 s | 14.56% | 3.33% | 3.15% |
| Adaptive | 30 Hz | 1 s | 34.49% | 23.84% | 8.45% |

In the one-second Adaptive turn at 60 Hz, 43,741 changed pixels were in the middle half of the screen. The arrival counter still reported 94,509 in view because it described an earlier camera pose. The [streaming code](../src/scenery/vegetation/vegetation.js) rebuilds a near-first plan as the camera turns and publishes packed instances in groups. It budgets 1.65 ms per update in Adaptive and 3.6 ms in fixed quality. A new tile then takes up to 0.48 s to fade in. The persistence of differences beyond one second shows that the fade alone cannot explain the gap.

The 30 Hz stress test skipped every second update and render during rotation and hold. At 18 seconds the queue was still active, but both final images matched the corresponding settled 60 Hz Adaptive image byte for byte. The one-second turn still differed in 5,356 pixels at 10 s and just 37 pixels at 12 s. Each row is one trial. Update cadence, background load and the overhead of reading back frames affect timing. This test isolates sensitivity to fewer work slices and cannot predict the exact delay on another machine.

### Shimmer

Move the projection horizontally by one pixel without moving the camera, changing time or updating vegetation. Compare the overlapping columns after undoing that translation. The control moves the [shader's screen-space dither](../src/scenery/vegetation/foliage.js) with the image by exactly one pixel in the browser test only. This keeps the fade mask attached to the same rays. No control code runs in the simulator.

| High view | Pixels over threshold | With mask aligned | Vegetation hidden |
| --- | ---: | ---: | ---: |
| Forest edge | 3,833 | 89 | 12 |
| 100 m | 28,224 | 130 | 7 |
| 500 m | 19,846 | 62 | 20 |
| 2,000 m | 4,609 | 152 | 144 |

At 100 m, 3.06% of the full frame changed above threshold. An unchanged projection produced zero such pixels. The control strongly implicates the fade pattern. The rigid shift isolates this mechanism. Real camera motion also changes perspective, parallax and lighting.

### Visual review

- In the Bjorli and Starmoen flights, the muted canopy colour generally fits the aerial imagery, with darker woods and legible fields. The viewer uses a separate terrain colour source. Its brighter greens should be judged separately. No colour calibration against field photographs was performed.
- At [500 m](http://127.0.0.1:4173/vegetation.html?view=500) and [overhead](http://127.0.0.1:4173/vegetation.html?view=overhead), shadows and gaps give the forest depth beside roads, clearings and the runway. Repeated crown shapes and similarly oriented shadows stand out in continuous forest. Some boundaries in the [harvest view](http://127.0.0.1:4173/vegetation.html?view=harvest) are unusually sharp.
- The [spruce](http://127.0.0.1:4173/vegetation.html?view=spruce) stand has dark, narrow spires. The [pine](http://127.0.0.1:4173/vegetation.html?view=pine) stand has exposed orange upper branches. The [broadleaf](http://127.0.0.1:4173/vegetation.html?view=broadleaf) slope is lighter and rounder. The three [SR16 groups](sr16.md) read clearly in these close views. Individual tree positions and deciduous species are inferred. Similar rounded crowns make the groups harder to distinguish in the middle distance.
- At the forest edge the straight trunks, flat clusters of foliage and repeated small tufts of grass are easy to pick out. Ground contact looks stronger than the close-up foliage.

## Original recommendations

1. Preserve a sparse set of distant crowns around the aircraft in every direction. Draw those first when the camera turns, then refine using the same deterministic tree positions. Prioritise uncovered parts of the screen when generating and packing tiles. Repeat the held-camera and swap checks together, tracking the extra memory and frame cost. Extending the fade would prolong the uncovered interval.
2. Test a fade mask anchored to the projected stem and shared between adjacent detail levels. Check it against the one-pixel test, then against real turns and a low pass for gaps, moiré and brightness changes.
3. Reduce the cost of nearby branch geometry and overlapping foliage, especially at the edge. Preserve distant coverage and shadows while measuring this change. Trace the slowest complete-flight render submissions separately before assigning those stalls to vegetation.
4. Vary crown outlines at middle distance, soften the repeated pine branch colour and group grass into less uniform patches. Use the same SR16 views to verify that the three canopy types remain distinct.

The baseline used the original settings and passed the 54 vegetation tests available at that time. The held-camera and pixel comparisons are browser measurements.
