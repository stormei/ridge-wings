# Performance budget and measurement protocol

These are initial engineering objectives. The primary platform is a passively cooled Apple MacBook Air M5 with 16 GB unified memory. The secondary platform is an NVIDIA RTX 5070 Ti with 16 GB VRAM. Assess browser WebGPU on both at matching settings. Report the host CPU and RAM separately for the discrete GPU. Neither memory figure is an application allocation allowance.

## Decision criteria

| Workload or resource | Objective | Evidence required |
| --- | --- | --- |
| Normal flight | 60 FPS, nominal 16.67 ms per frame | Uninterrupted native Bjorli flight, all camera legs and the combined [pacing checks](../../scripts/bjorli10-pacing.mjs) below. Report exact rate alongside gate status. |
| Demanding scenery | At least 30 FPS, frame-time ceiling 33.33 ms | Declare the route and settings before testing, for example a dense forest crossing with a lake reflection. Report maximum and every interval above 33.33 ms. A passing average alone leaves the ceiling unverified. |
| Terrain streaming | Non-blocking throughout flight | Keep usable parent coverage while replacements prepare. Trace request through first draw and retirement. Flag synchronous waits, visible holes and admission bursts aligned with missed frames. |
| Shader preparation | Prewarm or prepare asynchronously where supported | Log cold and warm variant creation, first use, fallback lifetime and associated frame gaps. Fail on validation errors, missing draws or blocking compilation during motion. |
| Memory | Bounded allocations and caches, no progressive growth on repeated flights | Declare per-pool limits, high-water marks and eviction rules. Compare repeated returns after warmup, release after teardown and retained objects on a separate collected run. |
| Thermal stability | Maintain performance under sustained load | Compare early and late matched route windows over an hour, with power state and thermal observations. Repeat after cooling. |

Freeze a control **before** changing a subsystem. Until a matched run shows spare time, assume no additional frame-time allowance. Propose a cost in milliseconds, bytes and worst-case concurrency, specify which existing work will be displaced and test the full build. CPU work and GPU work can overlap. Charging their sum against 16.67 ms would double count some work. Preserve simulation rate, image quality and visibility on both sides of a comparison.

The existing native gate requires at least 63 seconds, mean ≥59.5 FPS, P99 ≤17.5 ms, ≤0.5% of gaps above 25 ms, maximum ≤50 ms, worst complete rolling 10 seconds ≥58 FPS and **all** frames at 1280 × 800. Its tolerance differs from the nominal target. A separate adaptive run requires ≥95% native samples with every frame at least 1152 × 720. Report active cloud and reflection resolutions too. Never reclassify a failed normal flight as demanding after the fact.

## Working candidate

See the [P0 investigation](p0-frame-pacing.md) for the 80-second scenery protocol, matched control comparison, 63-second live check and separate stall diagnostics. The one-hour retention protocol remains independent.

The [M2–3 report](../next-generation-scenery/materials.md) records the working candidate at 58.32 FPS in the native 63 s live flight. It failed the pacing gate. A separate 58.05 FPS runway camera replay used paused simulation. No one-hour, secondary GPU or direct thermal measurement was made for that candidate.

## Historical evidence

See the [terrain transfer and reflection trial](terrain-flow.md) for the newer native runway sessions, resource costs and live AS 33 Me flight. The 14.1% decrease in sampled mirror captures describes work scheduled and cannot be used to infer saved frame time.

- [M1 validation](../next-generation-scenery/validation.md) recorded Apple M5, 16 GiB, AC, open lid, headless Chrome 159.0.8154.113 WebGPU and Node 22.23.5 at 1280 × 800, DPR 1. The AS 33 Me covered 2324 m over 63 seconds of live Bjorli flight. The 21-second exterior, cockpit and exterior legs averaged 55.20, 59.81 and 56.91 FPS. Overall **57.30 FPS failed**. P95 was 16.8 ms, P99 33.4 ms, maximum 66.7 ms, 162 of 3611 gaps exceeded 25 ms and the worst ten seconds averaged 53.2 FPS. All samples used native resolution.
- In the same report, a separate 20-second moving scenery camera over the runway with simulation paused measured 59.50 FPS for control `45c4741c` versus 52.91 for revised M1. Repeats gave 53.46 versus 51.46. The control drift precludes assigning the entire difference to terrain. Thermal causation remains unproven.
- [M131 diagnostic windows](../m131-gpu.md) measured runway landscape medians of 11.27 ms initially, 10.03 without forest, 8.59 without terrain, 11.40 without sky and 11.08 after restoration. The restored lake reflection had only 11 observations at 12.39 ms median. Omissions change history and overdraw. These values motivate a paired investigation of reflection frames and terrain shading. They cannot be added or subtracted to assign pass budgets.

These measurements cover previous builds. The P0 report covers the new local measurements. Record pending tests as unverified.

## Reproduce the baseline

Use Node 22.12+ on the 22 line, locked dependencies (`npm ci` in a fresh checkout), Chrome stable with hardware WebGPU and the same local scenery assets. Run one browser job at a time from the repository root. Give each revision and repetition a fresh label. Record commit, dirty diff, asset versions, OS, browser, graphics backend, driver, adapter, enabled features, refresh rate, display scale, power, cooling, cache state, route, seed, view, weather and quality. Match [scenario settings](visual-scenarios.json) for visual pairs and explicitly list deviations in scripted flights.

```sh
mkdir -p tmp
run=$(mktemp -d tmp/perf-XXXXXXXX)
label=$(basename "$run")
build="$run/build"
npm run build -- --outDir "$build"
node scripts/m140-validation.mjs "$build" "$label" --native
```

Review `tmp/m140/<label>/report.json` even on a pacing assertion failure. Preserve failed samples. Alternate control and candidate order with at least three runs each as a proposed minimum. Report each result and the spread. Include camera cuts and streaming spikes. Exclude and document invalid runs such as a backgrounded tab or a software adapter. Time the production build without DevTools, tracing, video or screenshots during motion.

```sh
node scripts/m140-validation.mjs "$build" "$label-long" --native --endurance
node scripts/bjorli10-lowpass.mjs "$build" "$label-runway" runway --takram --timing-only
node scripts/bjorli10-lowpass.mjs "$build" "$label-video" runway --takram
```

The first command repeats the live cycle three times. The other two are independent scenery checks in `tmp/bjorli10/`, first timing and then visual review. The [live harness](../../scripts/m140-validation.mjs) and [scenery camera](../../scripts/bjorli10-lowpass.mjs) exercise different workloads.

## Measurement ledger

For each stream retain units, timestamps, observation count, missing samples and measurement overhead. Fields below include proposed extensions where existing scripts lack coverage. Mark missing data unavailable. Store raw traces locally in ignored output directories.

| Metric | How to measure and interpret |
| --- | --- |
| Frame pacing | For N positive unrounded animation callback gaps in milliseconds, FPS = 1000 N / sum of gaps. Report nearest-rank P50, P95, P99, maximum, longest miss streak, counts above 25, 33.33 and 50 ms, and worst rolling ten seconds. For 1% low FPS use 1000 divided by the mean of the slowest ceil(0.01 N) gaps. Callbacks include scheduling effects and do not confirm display presentation. |
| CPU frame time | In a separate trace measure callback entry to submission, simulation steps, terrain preparation, scene sync, command encoding and long tasks. Use [pass profiling](../../src/rendering/babylon/flight-pass-profile.js) with `passprofile=1` for render spans. Keep nested spans separate. Report worker time and queue delays independently. |
| GPU frame time | Request whole-frame and pass timestamps where available. Label scope and lag, include sample counts and intermittent reflection frequency. If only pass timings exist, leave the frame total unknown. |
| Draw calls and triangles | [Renderer](../../src/rendering/babylon/renderer.js) draw counters and active indices divided by three provide workload indicators. Split by camera and pass. For instanced indexed triangles estimate submitted primitives from index count times active instance count divided by three. Record indirect counts only when observed. Clipping and occlusion affect raster work. |
| Visible instances | Track generated candidates, culled rows, submitted rows and visible estimates by species, LOD and pass. Compare GPU visibility probes separately. Keep shadow and reflection populations distinct from the pilot view. |
| GPU allocations | Log unique buffer and texture IDs, descriptors, owner, allocated capacity, used bytes, peak live count, creates, retires, writes and copies. [GPU inventory](../../src/rendering/babylon/flight-gpu.js) samples selected buffers every 30 submissions and can miss transients. Track resize, material swaps, flight exits and device recovery. |
| Asset latency | Correlate tile or asset generation ID with request, first byte, complete, decode, queue admission, upload submission, ready and first visible draw. Report P50/P95/P99 by size and cache state, queue depth, cancelled and stale results, missed deadlines and fallback duration. Keep upload completion separate from submission. |
| Shader complexity | Inventory compiled variant keys per pass, samplers, bindings, texture reads per path, loop bounds, branches, alpha coverage and attachment bandwidth. Record compilation count, readiness delay and first-use stalls. Validate estimates with paired GPU timings and matched captures. WGSL source length cannot predict execution cost. |

### Timing diagnostics

```sh
node scripts/m140-validation.mjs "$build" "$label-trace" --native --trace
FLIGHT_REPORT_DIR="$run/gpu" node scripts/m131-profile.mjs "$build" bjorli-shared
```

Check `timestamp-query` on the adapter and the **enabled device**. It is optional. With `?passprofile=gpu&profileScale=fixed`, inspect `document.querySelector('#game').flightGpu.snapshot()`. The primary scale is fixed while cloud adaptation may continue. Babylon query results arrive asynchronously. Keep zero observations with their counts, flag invalid resets and report unavailable features. For new probes resolve timestamp pairs to buffers, read back asynchronously through a bounded ring and skip samples when full. Subtract the unsigned 64-bit nanosecond values before converting a valid delta to milliseconds. Precision can be deliberately reduced. See [W3C WebGPU queries](https://www.w3.org/TR/webgpu/#queries), [Chrome timestamp workflow](https://developer.chrome.com/blog/new-in-webgpu-121) and [WebGPU timing tradeoffs](https://webgpufundamentals.org/webgpu/lessons/webgpu-timing.html).

The [M7 latency protocol](../m7-validation.md) isolates submission and fence delays. Fence completion includes queue backlog and callback delay. Keep it separate from shader duration. See [GPU optimization research](research/GPU_OPTIMIZATION.md) for experiments and safeguards.

## Memory and thermal endurance

For each unique texture sum all mip levels, faces, array layers and samples. A 2D level requires ceil(width / block width) × ceil(height / block height) × bytes per block. Clamp mip dimensions to one. A full 2048² chain uses 5,592,432 bytes in BC7 or ASTC 4×4 versus 22,369,620 bytes in RGBA8. Inspect the actual transcoded format. Count multisample and resolve textures separately. Add staging peaks, history, depth and temporary targets where known. Track shared views once. Disk KTX2 size, logical payload, driver padding and physical residency differ. See [WebGPU format tables](https://www.w3.org/TR/webgpu/#texture-format-caps) and [local texture handling](../bjorli-ktx2.md).

Track JS heap, workers, backing stores, WASM, persistent storage, process memory and GPU estimates separately. [Chromium heap readings](https://developer.mozilla.org/en-US/docs/Web/API/Performance/memory) can include shared heaps or miss workers. Adding overlapping estimates risks double counting, especially on unified memory. Record peak pressure and allocation failures on both systems. Attribute a suspected leak by owner and retained references before changing cache policy.

For the Mac, follow the [power protocol](../m10-comparison.md) and [offline fixture setup](../m6-endurance.md). Idle for five minutes, use AC with lid open and confirm nominal state. The replay builder's `m10` alias archives HEAD and links local assets. It excludes uncommitted source changes. Set BUILD to the printed directory plus `/m10/dist`. Set LIVE and PAUSED to the corresponding run directories before analysis.

```sh
node scripts/m10-power.mjs --ready
node scripts/m3-replay-build.mjs m10
node scripts/regional-endurance.mjs "$BUILD" standard --offline --continuous --power
node scripts/regional-endurance.mjs "$BUILD" standard --offline --hour --retention
node scripts/m9-memory.mjs "$PAUSED" "$LIVE"
```

The 1280 × 720 accelerated cockpit replay measures one hour of uninterrupted motion. The separate 20-minute paused diagnostic settles and collects between legs. Compare matched returns, endpoints and slope sensitivity using the [memory analysis](../m9-memory.md). Investigate persistent growth after cache saturation, repeated evictions without release or post-collection drift beyond control variation. Report inconclusive trends when support is sparse.

Align thermal observations with early, middle and late route windows. Record nominal, fair, serious, critical or unknown macOS state, power source, lid, room conditions and background load. On RTX omit macOS probes and record available vendor clocks, temperature, utilization and power limits externally. A slower late run alone cannot identify throttling. Repeat under equivalent conditions after cooldown and report missing sensors. Confirm any improvement again in live native flight and inspect the same images for lost detail.

## Exterior scheduling trials

The [AS 33 Me exterior measurements](exterior-submission.md) include the separate launch and post-flight checks. The two initial scheduling trials reduced the number of long intervals relative to their paired controls. Neither met all pacing criteria. Retain the native gate including the first five seconds and both changes of camera.
