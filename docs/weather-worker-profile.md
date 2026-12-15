# Molde weather CPU profile — 2026-09-28

**Current status: worker trial disabled by default after the user reported
substantially worse gameplay performance.** Normal URLs use the original
synchronous path. `weatherworker=1` is experimental opt-in only. The isolated
timings below do not establish a net performance benefit; do not re-enable
by default without a controlled end-to-end comparison.

Measured in the in-app browser, Molde LS8, Cinematic Takram, custom soaring
weather, beginner assistance. Temporary `weatherperf=1&perf=1` tab; original
flight left open. Two sequential warmed 30-second runs, map open then collapsed.
Aircraft continued moving; this is not a controlled FPS A/B benchmark. Browser
and GPU contention, terrain streaming, caches and instrumentation affect results.
CPU timings include elapsed main-thread work, not GPU execution.

| Work | Open mean / p95 / max ms | Collapsed mean / p95 / max ms |
|---|---|---|
| Cloud-source generation | 1.908 / 11.700 / 11.900 | 3.796 / 26.200 / 30.500 |
| Cloud-field update/upload submission | .438 / .600 / .900 | .924 / 1.200 / 5.600 |
| Aircraft air sample | .330 / .500 / .900 | .602 / .800 / 1.900 |
| Map update total | 1.217 / 2.800 / 4.700 | .037 / .100 / .200 |
| Map air sample | .209 / .400 / 1.100 | not sampled |
| Weather update total, including no-sample physics steps | .074 / .400 / 12.900 | .153 / .800 / 32.800 |

Open run: 48 cloud updates, 238 aircraft samples, 3703 map samples, 1154 map
updates. Collapsed: 49 cloud updates, 241 aircraft samples, 723 map updates.
Weather total consumed 7.66 / 14.77 ms per wall second; map total 46.82 / .90.
Nested rows overlap: do not add map samples to map total, or cloud work to
weather total. Lower simulation-time progress explains fewer cloud updates
than the nominal 2 per second. An initial startup-inclusive window also saw
a 44 ms cloud-source call; it is not included in warm results.

The separate rolling 120-frame display at capture showed about 26 FPS and
51 ms p95 frame gaps in both warm snapshots. Those are NOT whole-run averages
or GPU timings. They do not establish the cause of the overall rendering cost.

Recommendation: first bound/incrementally schedule regional source work or
move it into one worker; cloudSources currently scans activeSources range 9
plus ridgeCloudSources. Transfer/cache terrain inputs and retain one coherent
thermal state, timestamp results and discard stale generations. Keep immediate
flight integration on the main thread without waiting for worker results.
Map field sampling is a secondary worker candidate; map drawing remains main
thread. Do not duplicate independently evolving thermal engines for map and
flight. Validate fixed-seed weather equivalence before deployment.

Expected benefit is fewer CPU hitches, not a large guaranteed average FPS gain.
No worker or simulation changes were implemented in this profiling request.
Opt-in instrumentation is retained for reproduction; normal gameplay has no
profiling panels. Build passed.

## Molde worker trial

The first implementation moves **ridge-cloud regional tracing only** into a
module worker. Convective thermal state and aircraft sampling remain on the
main thread, avoiding independent heat/parcel histories. The same ridge
equations run against a snapshot of the main-thread trigger anchors and cached
z11 Terrarium tiles. Tiles are cloned only when their identity changes, never
detached from the terrain renderer. Molde only; detailed DEM locations retain
the synchronous implementation. Add `weatherworker=0` for the original path.

One request can be in flight. Wind/profile/region changes reject old results;
an identical-condition result can bridge a cache refresh while a job completes.
Worker errors or a 10-second timeout fall back to synchronous calculation.
First ridge results arrive asynchronously; the flight never waits for them.

Final warm 30-second browser trial (50 cloud synchronizations):

| Main-thread operation | mean / p95 / max ms |
|---|---|
| Remaining convective cloud sources | .644 / 1.600 / 3.100 |
| Worker dispatch (including cache-hit calls) | .102 / .500 / 1.500 |
| Cloud field update | .422 / .800 / 1.600 |
| Aircraft air sample | .309 / .500 / 1.100 |
| Weather total | .058 / .400 / 7.200 |

At capture the last completed ridge job took 11.5 ms on the worker and 0.3 ms
to prepare/dispatch. The early launch still had a 33.1 ms convective source
initialization spike; this trial does not eliminate thermal warm-up costs.
No browser errors. Eighteen focused tests passed, including worker/synchronous
ridge equivalence, nonempty ridge cases, terrain sampling, stale result handling,
single-job bounds, unchanged thermal state and worker-failure fallback.

This demonstrates moving expensive ridge work off the main thread, not a
controlled overall FPS gain: viewport, flight position and browser load changed
between runs. Keep the trial scoped to Molde pending broader terrain support.
