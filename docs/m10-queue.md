# M10 • Queue completion and main-thread controls

Run the [latency protocol](m9-trace.md) on isolated bundles. Use the Bjorli AS 33 Me standard 1280 × 720 fixture and one Chrome process at a time. Keep the laptop open and on AC power. Record launch order, power and thermal conditions and repeat in reverse order. The comparison accepts runs with matching hardware, browser, route, weather, leg count, probe protocol and monitoring mode. When power sampling is enabled it requires the [open-lid AC checks](m10-comparison.md). Inspect thermal state separately.

```sh
node --test tests/m9-trace.test.mjs tests/m10-queue.test.mjs
node scripts/m3-replay-build.mjs m8 m9 m10 --trace
node scripts/regional-endurance.mjs "$BASE/m9/dist" standard --offline --continuous --trace --power
node scripts/regional-endurance.mjs "$BASE/m10/dist" standard --offline --continuous --trace --power
node scripts/m10-queue.mjs "$RUN9" "$RUN10"
```

BASE is the printed build directory. RUN9 and RUN10 are the two printed regional directories. The report includes the requested policy overrides when testing a switch such as --airfield-off. Check which switches the selected revision implements. Keep these instrumented comparisons separate from sustained pacing measurements.

## Paired measurements

In trace mode only, the page posts a MessageChannel task immediately before requesting a WebGPU completion promise. Both durations start at the same performance timestamp. Each request has its own record in latency.json under pairs. The page caps this array at 65,536 entries, permits up to eight outstanding fences, and closes the channel on stop. The existing M9 events array still records only queue samples at least 20 ms long. Outstanding promises and unfinished message deliveries have missing values. Check pending, skipped and incomplete. Summaries exclude incomplete pairs and use nearest-rank percentiles.

* queueMs includes earlier GPU submissions, communication with the GPU process, and delivery of the completion callback.
* dispatchMs measures how soon an independent page task ran. It can include unrelated main-thread work, scheduler decisions and other callbacks.
* queueMinusDispatchMs is the signed difference for each pair. Negative values are possible. A delayed queue callback alongside a prompt task suggests examining the queue path. The two callbacks have different scheduling semantics. A task may run before a later main-thread blockage delays the promise. The difference cannot estimate GPU execution time or prove a bottleneck.

## Window matching

The analyzer uses half-open animation timestamp intervals. The [fixed return window](m9-pacing.md) covers gap indices 948–953 on each inbound leg. The controls cover 942–947 and 954–959 of those same legs. These neighboring poses test how localized a spike is. Delayed work can carry into the following window.

The paired counts use probe **start** time. A sample appears in at most one window. The whole-motion summary uses the same rule so a few probes issued after the last animation timestamp may be absent. The separate peakSlowQueueTouchMs includes the full duration of any delayed queue sample touching a window. slowQueueCoverageMs sums the union of clipped delayed intervals in each window. busyMs does the same for observed draws, long tasks and main-thread GC to avoid double-counting nested events. These observations are incomplete and overlap queue waits. Compare each with durationMs, the total wall span in that group.

## Legacy example

Running `node scripts/m10-queue.mjs tmp/regional-bZpsqn` on the archived M9 trace gives one 83.3 ms approach gap across 18 intervals. Queue samples of at least 20 ms overlapped 298.2 of 366.6 ms there. Observed draw, long-task and GC intervals covered 10.82 ms. A 141.1 ms queue completion extended into the next six-frame control, where no gap exceeded 20 ms. This older trace has no independent task probes and returns null for paired results. Earlier summary-only captures without events cannot be analyzed.
