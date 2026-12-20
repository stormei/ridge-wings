# M10 checkpoint • Browser measurements paused

The unchanged [M9](m9-validation.md) build sustained **59.58 FPS** with the lid open. Its earlier closed-lid slowdown did not recur. Neither the cause of that slowdown nor the performance of the new M10 renderer is established.

## Evidence saved

The Dvmvs7 control ran archived M9 051ea82 at Bjorli on an Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108 headless WebGPU, Node 22.23.5, 1280 × 720, scale 1. It used the [standard regional route](../benchmarks/regional.json), AS 33 Me cockpit, pinned offline imagery, high trees and low clouds. JSBSim was paused. Power sampling was enabled. Neither latency tracing nor forced garbage collection ran during motion.

* Continuity **PASS**. 120 legs, 216,000 intervals, 3,625.122 s of motion. All 309,730 evictions closed. All 122 observations showed AC and lid open. macOS thermal pressure was nominal 27 times and fair 95 times. These categories do not measure temperature or prove throttling.
* The first four 15-minute averages were 59.83, 59.82, 59.24 and 59.51 FPS. Full p99 was 16.8 ms, maximum 166.7 ms. There were 1,425 gaps over 20 ms and 17 over 50 ms. Seven severe gaps occurred in the first ten intervals after turns. Checkpoint sampling and camera changes could influence these observations.
* Over the 176,400 intervals shared with the earlier closed-lid WXqJEc attempt, open versus closed averaged 59.63 versus 47.83 FPS with 13 versus 90 gaps over 50 ms. The historical attempt lacks the new telemetry. This is a contextual comparison only.
* M8 RD70QT was stopped by request after five completed legs, 9,000 intervals and 150.994 s. There was no final drain. **Excluded** from all full-hour comparisons. No browser jobs are scheduled to restart.

## Implementation and verification

GPU work by gpu_m10 at 1485344 adds [conservative coverage checks](m10-gpu.md) for distant static Bjorli meshes. It leaves the aircraft, flight model and game.js unchanged. In 256 synthetic Eurofox poses the finer test ran 135 times and excluded 35 additional draws covering 6,359,010 source indices. Independent triangle projection found no possible pixel-center hit in the rejected draws. This is a controlled CPU result.

At 70c23b4 queue_m10 implemented [paired queue and event-loop probes](m10-queue.md), compare_m10 implemented [sustained comparison](m10-comparison.md), and the lead integrated power sampling, controls and archived checks. qa_m10 independently recomputed both capture statuses and M9 timing, power and resource counts from raw data. All 22 selected tests passed with the following command.

```sh
node --test tests/m10-*.test.mjs tests/babylon-airfield-sample.test.mjs tests/m9-pacing.test.mjs tests/foundation-render.test.mjs
```

**Pending** after browser work resumes are a fresh M8 control, the M10 hour, paired retention and coverage traces in both launch orders, live production, visual regression, smoke and recovery checks. The broad regression suite remains pending. Use the linked methods and clean, version-pinned builds. Keep unrelated workspace edits out of the comparison. The local builds and captures remain in ignored storage. No M10 browser speedup or visual result is claimed.
