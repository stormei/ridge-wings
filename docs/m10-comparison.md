# M10 sustained comparison

Use completed [continuous motion](m6-endurance.md) runs of the AS 33 Me Bjorli offline replay, with the same Chrome version, CPU, memory, 1280 × 720 viewport and weather. The local fixture tests renderer load and streaming. JSBSim is paused. Run serially with the laptop open on AC. The planned M9 then M8 order reverses the historical order. This is still a single sequence and cannot isolate all order effects.

Build from the M10 runtime commit with `node scripts/m3-replay-build.mjs m9 m8 m10`. Use the printed directory as BASE. Before each run, confirm `node scripts/m10-power.mjs --ready` succeeds. Leave the machine idle for at least five minutes between launches. For each revision substitute its name for REV and record the printed output directory. Retain low.png, final.png and results.json locally.

```sh
node scripts/regional-endurance.mjs "$BASE/$REV/dist" standard --offline --continuous --power
node --test tests/m10-comparison.test.mjs
node scripts/m10-comparison.mjs "$M9" "$M8" "$M10"
```

Supply directories in chronological order. The tool requires at least two milestones. It pins M8 and M9 to 5279051 and 051ea82, reports the candidate SHA, and rejects traces, retention overrides and incomplete hours. The [M6 clock and drain checks](../scripts/m6-endurance.mjs) apply to every input. The [M9 return window](m9-pacing.md) stays fixed at return-leg gaps 948 through 953.

* **Power** requires open lid and AC at the initial sample, every completed leg and after drain. Each leg sample must agree with cumulative wall time within five seconds, allowing setup and sample latency. Samples are timestamped when the external commands start. Changes between observations can go undetected. At least 300 seconds must separate successive drain and start timestamps. This verifies elapsed separation only. It cannot verify that the machine stayed idle.
* **Thermal state** reports macOS pressure categories and the times changes were observed. These are neither temperature readings nor direct evidence of throttling. Unknown samples remain explicit. Check allStartsNominal and changes before drawing conclusions. Confirm readiness separately because initialization precedes the first recorded sample.
* **First hour** uses four 15-minute windows by interval start. The drift percentage is 100 × (fourth FPS / first FPS − 1). The last round trip can extend beyond one hour. The full timing and post-collection resources include that overrun.
* **Matched** stops at the last common completed round trip before drain. It reports RAF distributions, counts above 20 and 50 ms, approach and remaining intervals, mesh removal deltas from the first checkpoint, and cumulative atlas and reset counters at the shared checkpoint. Upload counters include startup. Mesh counts and uploaded bytes cannot establish GPU residency. Compare measurements alongside the complete run and record any changed power conditions.

The M9 closed-lid hour and interrupted prefix lack matching power samples. Keep them as [historical context](m9-validation.md) outside this comparison. Power probes add some observer work to every measured revision.
