# M7 · Screen-space contact and forest light

[ADR 0024](adr/0024-screen-occlusion.md) · [Earlier lighting baseline](m7-environment.md) · [Pacing protocol](p0-frame-pacing.md)

## What changed

The shared horizon test uses reverse depth. An AS 33 Me flight with temporal scenery enabled evaluates it in the landscape pass before history. Other WebGPU flights with supported four-sample depth use it in the main image before tone mapping. The latter uses a native depth resolve. Both preserve the render scale, canopy population and visibility distances. The forest shader separates reflected ground light from the solar brightness of each crown and reduces repeated darkening of lower branches. Use ssao=0 to turn off screen contact alone.

## Reproduction

Use the Vite production build and the same survey packs, local assets, 1280 × 800 native settings and commands as the [te52c baseline](m7-environment.md), with unique labels and te53 as the new output path. Node 22.23.5, Chrome 159.0.8154.113, Apple M5, 16 GB, lid open on AC. Preserve separate runs for visual inspection, timings and depth instrumentation.

- `node scripts/m7-occlusion-webgpu.mjs http://127.0.0.1:4173/` runs the production kernel in Chrome with known reverse-depth profiles. The synthetic 10 m receiver beside a raised surface lost 14.58% of its input. Flat and sloped planes, a foreground discontinuity, masked and sky neighbours, masked and sky centres, and a distant receiver all returned zero.
- `node --test tests/babylon-scenery-resolve.test.mjs tests/m136-reconstruction.test.mjs tests/babylon-sun-optics.test.mjs tests/babylon-sky.test.mjs tests/babylon-scenery-shadows.test.mjs tests/babylon-cinematic-*.test.mjs tests/babylon-lighting.test.mjs tests/te6-*.test.mjs tests/m7-*.test.mjs tests/m3-visual-ground.test.mjs tests/m139-lighting.test.mjs tests/cinematic-canopy.test.mjs` passed 146 tests.
- A separate AS 33 Es free-flight check over Bjorli observed four samples and R32Float depth with 77 native depth resolve passes and no page or shader errors. This verified activation on a second aircraft, not its frame rate. Test unsupported hardware separately.

## Matched images

The two five-metre grove recordings use the original te52c and te53 cameras. Compare PNGs from the m7cand52cvisual and m7cand53visual folders under ignored tmp/bjorli10. Mean display luma uses the same 8-bit crops as the M7 baseline.

| Subject | Frame | te52c | te53 |
| --- | ---: | ---: | ---: |
| Spruce | 195 | 77.79 | 77.03 |
| Roots | 195 | 55.90 | 55.11 |
| Birch | 450 | 91.58 | 91.96 |
| Open ground | 450 | 77.08 | 76.78 |
| Sky | 450 | 139.63 | 139.73 |

The visible change is localized. The birch crop's 10th percentile increased from 44.69 to 47.22 while the roots received slightly more shade. No obvious new outlines were visible in the inspected shots. Wind, texture residency and weather evolution complicate pixel-level attribution. These comparisons include both indirect light and occlusion and do not establish photometric accuracy.

## Frame delivery

Separate sessions with at least 65 s idle before the timing runs. Replay uses four traversals with paused physics. The live check uses running flight dynamics and three camera legs. Compare the earlier cooldown results. These runs cannot establish the cost of SSAO in isolation or continuous performance after thermal saturation.

| Session | FPS | P99 ms | Max ms | Intervals over 25 ms | Worst 10 s FPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Forest 5 m | 60.002 | 16.8 | 16.8 | 0 | 60.0 |
| Runway 5 m | 59.777 | 16.8 | 250.1 | 5 | 58.5 |
| Live flight | 59.685 | 16.8 | 50.1 | 17 | 58.5 |

The forest passed. The runway missed the maximum-interval limit of 50 ms. The 250.1 ms gap began 13.0661 seconds into the first leg. The preceding te52c warm run had a 300 ms gap at 13.0662 seconds. The cooled te52c run did not reproduce it. The timing suggests a repeatable location for investigation but cannot attribute a cause. The one-second heap samples decreased across this interval in te53 but increased in the te52c warm run.

The 63 s live AS 33 Me test covered 2.32 km. Its three camera legs averaged 59.24, 59.86 and 59.95 fps. Only the maximum interval failed, with 50.1 ms measured against the unchanged 50 ms limit. All three timing runs were fully native with no page errors and started at nominal thermal state, ending at fair. These are single sessions. Neither continuous 60 fps nor parity with another simulator is established. The RTX 5070 Ti, long endurance and all-aircraft visual inspection remain untested.

Reports are under tmp/bjorli10/m7cand53forest, tmp/bjorli10/m7cand53runway, tmp/m140/m7cand53live and tmp/bjorli10/m7cand53stalls. Use the same commands as the previous build with --stalls added only for the separate instrumented runway session.

## Diagnostic only

The instrumented --stalls replay recorded 16.6 ms at the earlier stall location. It did not reproduce the 250 ms gap. The bounded profile overwrote 518 detail rows and retained individual slow-frame details from 42.05 s onward. The slowest retained gap was 83.3 ms at 67.38 s, including 49.8 ms preparing targets and 9.8 ms for scenery shadows. One synchronous pipeline was recorded with no upload. Delayed GPU medians and P95 were 10.62/14.94 ms for landscape, 7.86/10.68 ms for reflection and 0.262/0.459 ms for the entire landscape resolve including contact. These timings cannot be summed or assigned to a particular interval. The 46.79 fps diagnostic rate is excluded from normal comparisons. The next investigation should retain the first leg and examine target and pipeline preparation at the 13 s crossing.
