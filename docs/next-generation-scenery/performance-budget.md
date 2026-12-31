# Frame budget

60 frames per second allow 16.67 ms per frame. CPU submission and GPU work
can overlap. Do not add their durations as if they ran serially. The
[runway baseline](validation.md) already spends nearly all the display
interval, so the intended increase in critical-path frame time is zero.

| Work | M1 constraint | Verification |
| --- | --- | --- |
| Grid generation | Use existing topology, refresh on ring changes | Worker and fallback tests, mesh count and seam checks |
| Terrain materials | Reuse the scan set and vertex stream | Check packed biome and margins and WebGPU compilation |
| Upland geometry | One bounded instance buffer, invisible below range | Check capacity, visibility, distance fade and placement |
| Simulation | Preserve the 120 Hz physics step and contact surface | Terrain and aircraft regressions |
| Presentation | Native 1280 × 800, unchanged cloud and tree settings | Timed replay excluding capture, then continuous flight |

A camera replay does not isolate GPU time. Draw counts, GPU residency,
per-pass timestamps, heap growth and long-session pacing require a separate
instrumented run. No component timings are inferred from the frame rate.
