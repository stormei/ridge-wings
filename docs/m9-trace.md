# M9 • Long frame diagnostics

Use the same AS 33 Me Bjorli offline cockpit replay as [M8](m8-validation.md). The camera moves continuously with JSBSim paused. The diagnostic runs for at least three minutes and finishes the round trip. Chrome tracing, observers and queue probes can perturb timing, garbage collection and memory. Keep these samples separate from production comparisons and heap retention measurements.

```sh
node --test tests/m9-trace.test.mjs
node scripts/m3-replay-build.mjs m8 m9 --trace
node scripts/regional-endurance.mjs "$BASE/m8/dist" standard --offline --continuous --trace
node scripts/regional-endurance.mjs "$BASE/m9/dist" standard --offline --continuous --trace
```

Use the printed replay build directory for BASE. Each command writes measurements in its own ignored regional directory. The trace build inserts a marker immediately after the bind-group cache reset in the isolated bundle. The script injects page probes before navigation and removes them after motion. The trace has no live simulator entry point.

## Reading latency.json

All page times are in milliseconds relative to the document's performance origin. Each frame interval is half-open and starts at the preceding animation callback timestamp. Index zero is the first measured gap. Divide the index by 1,800 to locate a leg. At each checkpoint the accumulated gaps must agree with the motion clock within 0.01 ms.

- `counts` counts signal **starts** during motion. `exposures` counts distinct frame intervals touched by each signal, including the subsets above 20 ms and 50 ms. A signal touching two intervals counts in both. A frame touching five workers counts once in worker exposure. Missing keys mean zero observations.
- `slow` reports the first 512 gaps above 50 ms and their signal classes, worker count and longest 16 non-worker events. `omitted` counts further long gaps. `events` retains the underlying bounded series, including GC trace events outside the motion window.
- `draw` comes from the existing flight pass profiler. It records CPU wall time and stages when draw time reached 25 ms or the interval to the next render reached 40 ms. Stages can nest. The last draw may await publication. `task` comes from Chrome's long task observer. Both can overlap.
- `worker` marks delivery on the main thread before normal application listeners. It counts messages without retaining payloads or workers. It cannot establish either worker execution duration or handler time.
- `queue` records sampled WebGPU queue completion callbacks delayed at least 20 ms. The probe takes at most one sample per animation callback for the last queue that submitted since the previous sample and allows eight outstanding requests. Earlier submissions and main-thread callback delays can contribute. This is not a GPU execution timestamp. Inspect `probes`, `pending`, `skipped` and `failed`.
- `reset` marks a bind cache reset. `resetWindow` brackets a changed reset count between foundation observations about 30 frames apart. Only the exact marker supports frame-level placement.
- `gc` includes complete V8 GC intervals on the renderer thread of the stop performance mark. The mark translates Chrome monotonic microseconds to the page clock. Nested phases can overlap. Background GC and worker GC are outside this measurement.

Check `startMarker`, `dataLossOccurred`, `dropped` and `droppedGC` before interpreting absence. A missing start marker, Chrome data loss or either nonzero drop counter indicates incomplete coverage. The page and filtered trace each cap records at 65,536. Signal coincidences are hypotheses. Compare their prevalence on ordinary frames and repeat on a controlled build before attributing a stall.
