# M6 uninterrupted endurance protocol

The [camera runner](../scripts/regional-endurance.mjs) uses the AS 33 Me cockpit inspector at Bjorli. It leaves the flight model paused. The standard route has 1,800 poses per leg at 1280 × 720. An isolated WebGPU build serves one pinned image at all map addresses. This exercises repeated terrain updates under deterministic payloads. It does not test flight duration, distinct scenery or real network latency.

## Continuous gate

[The browser loop](../scripts/regional-continuous.mjs) plays the next leg in the callback that observes completion of the last pose. There is no turn delay for collection, screenshots, disk I/O or a Playwright acknowledgement. Recording the first interval of each leg from the previous callback covers the turn itself. The DevTools request for live page heap runs asynchronously once per leg and can perturb frame times.

[The analyzer](../scripts/m6-endurance.mjs) requires a complete return to the runway and at least 3,600,000 ms on each of the animation timestamp, browser monotonic and wall clocks. It checks the exact leg sequence, pose counts, supplied weather, WebGPU renderer and absence of reported errors. An animation or wall gap of one second or more fails. The browser also rejects negative wall gaps, nonpositive animation gaps and visibility changes. The analyzer allows up to 500 ms clock disagreement in cumulative readings and between successive leg durations. These cutoffs are engineering rejection thresholds chosen for this run. They permit shorter stalls, which remain in the timing distribution. Clearing them establishes no guarantee of thermal equilibrium or absence of throttling.

Seven atlases must remain allocated at 170 MiB of base-level texels, with decoded images within 48 MiB. In-flight requests and blends are allowed during motion. After the last return, the runner settles and drains the terrain queue and forces collection. The gate verifies completed image closures, live and decoded image counts, successful loading, partial atlas activity and samples from the page and four workers. The output includes process RSS in KiB. Shared pages and non-graphics allocations limit its interpretation. No device memory estimate follows from it.

## Interpreting retention

Only the initial and final samples force garbage collection in continuous mode. They include startup and cache warmup effects. Live return samples include temporary allocations and asynchronous sampling delay. The trend uses the [M5 method](m5-validation.md), grouping returns by Babylon creation count since the last cache reset. Within each group remove mean heap and mean motion time and regress the remaining heap deviation against the time deviation. Report the slope in MiB per motion hour with 100- and 500-creation bins and the number of samples in repeated groups. Missing repeat observations produce a null slope. An extrapolation from a short run can be unstable. A slope from live V8 observations cannot be compared directly with post-collection slopes or establish that a leak exists or has been fixed.

The separate paused mode reads historical M4–M6 offline diagnostics with collection between legs. M5 run `tmp/regional-xBeg1w` had 3,656.521 s of motion, with a maximum single-leg residual of 991.950 s between elapsed and motion durations. The post-collection slopes reproduced at +13.604 MiB per motion hour for 56 matched returns and +13.717 for 58 returns with wider bins. This historical mode always reports a paused diagnostic. Earlier milestones lack the bind-cache phase counter. Use the regional comparison for their shorter timings.

## Reproduce

Use Node 22.12+ on the 22 line, Chrome with WebGPU and an installed checkout. Fetch the pinned tile set once if needed. The isolated build helper reads committed HEAD. Set BASE to its first output line.

```sh
node --test tests/m6-endurance*.test.mjs
node scripts/m2-verify-terrain.mjs --fetch
node scripts/m3-replay-build.mjs m6
node scripts/regional-endurance.mjs "$BASE/m6/dist" standard --offline --continuous
```

Set RUN to the printed regional output directory. Use the first command during acquisition. The second evaluates the completed hour. Use the third only when the historical M5 evidence is present.

```sh
node scripts/m6-endurance.mjs "$RUN" --partial
node scripts/m6-endurance.mjs "$RUN"
node scripts/m6-endurance.mjs "$RUN" --baseline tmp/regional-xBeg1w
```

Appending --trial to the regional runner requests one round trip. Evaluate it with --partial. A trial cannot qualify as an hour. For an older paused diagnostic use --diagnostic on its directory. The optional baseline checks browser version, CPU and physical memory before presenting separate measurements. It does not attribute differences to the implementation.
