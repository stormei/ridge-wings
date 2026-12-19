# M8 crossing comparison

Use [the comparator](../scripts/m8-comparison.mjs) for the 30-second live AS 33 Me crossing at Bjorli. It reuses the [M7 scenario and hardware checks](m7-comparison.md) and reports separate groups for cold and warm runs.

## Run conditions

The [foundation benchmark](../scripts/foundation-benchmark.mjs) uses one Chrome context per crossing. Cold means a fresh context. Warm means priming the same origin in that context until seven terrain rings report ready, waiting three seconds, leaving the scene and opening the same plan again. The measured route begins with a new scene in both cases. This procedure cannot guarantee identical network responses, shader caches, temperatures or worker readiness. Check initialAtlases and the pairs' launch order.

Run one benchmark at a time. Randomize or balance which revision launches first within each cache condition. Keep a log of the actual order. Record all attempts and label the build behind each directory. The JSON includes the build path but historical captures omit the commit ID. Use the printed directories for the comparator. The following commands show one cold pair followed by one warm pair in reverse order.

```sh
node --test tests/m7-comparison.test.mjs tests/m8-comparison.test.mjs
node scripts/foundation-benchmark.mjs "$M7_BUILD" cross-country
node scripts/foundation-benchmark.mjs "$M8_BUILD" cross-country
node scripts/foundation-benchmark.mjs "$M8_BUILD" cross-country --warm
node scripts/foundation-benchmark.mjs "$M7_BUILD" cross-country --warm
```

Supply the M7 directory first within each pair regardless of launch order. Append more directory pairs to each group for repeated trials. Omit groups with no data. Historical captures are optional. Each run needs a cross-country JSON file and a nonempty PNG in its own directory.

```sh
node scripts/m8-comparison.mjs \
  --history tmp/foundation-run-{83IUj8,kGIQk3,OCujTN,V2cwyI,ce8yPS,iZTRkI,PLg0PJ,Bg9Icb} \
  --cold "$COLD7" "$COLD8" --warm "$WARM7" "$WARM8"
```

## Interpretation

The comparator rejects extra instrumented timelines, sync profiles, atlas latency probes and upload overrides. It verifies the recorded warm flag, clocks, counter monotonicity, scenario, settings, display, browser and hardware. The legacy unmarked cache condition is cold. Each group contains per-pair results, medians and totals. Changes are M8 minus M7. The paired median uses within-pair changes, so it can differ from the difference between group medians.

The all, initial and late windows cover the entire capture, the first five seconds and 18–23 seconds respectively. Each interval is assigned by its start time, including the left endpoint and excluding the right. Count intervals strictly above 20 ms and above 50 ms separately. Keep both windows in the main total. The late window was selected from M7 evidence before M8 measurement.

Recorded stalls come from [the pass profiler](../src/rendering/babylon/flight-pass-profile.js). It retains up to 80 recent draws if CPU time reached 25 ms or a subsequent render gap reached 40 ms. A draw can appear only after a following frame. The comparator flags a list at capacity and uses draw start time to exclude startup. M0–M6 lack the RAF origin needed for this alignment, so their timed draw summaries are null. They still have gap bins and synchronous pipeline counter deltas across the sampling interval.

A syncOver20 event is a recorded draw with more than 20 ms in syncObjects. A positive pipeline count on the same draw adds one to syncOver20WithPipeline. This is an association. Object synchronization includes work outside pipeline creation, and the recorded draws differ from browser RAF intervals. The full-window pipeline counters report creation counts independently of the filtered draw list.
