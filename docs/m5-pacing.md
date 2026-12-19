# M5 deterministic terrain admission replay

The [Bjorli scheduler](../src/rendering/babylon/flight-frame-budget.js) reserves a submission after an image ring finishes preparation. The previous policy could defer the same burst for three pressured submissions and release every job at once. M5 checks the deadlines of the FIFO queue in order. If later submissions lack room for a prefix at one grant per turn, it advances one grant. Jobs already due must still be released. An isolated job can continue waiting for a cooler frame. Forced work and z16 or nearer rings still bypass the queue.

## Controlled comparison

From the checkout root on Node 22 with local history, run

```sh
node scripts/m5-trace.mjs
node --test tests/m5-pacing.test.mjs tests/babylon-frame-budget.test.mjs
```

The [matrix](../benchmarks/m5-pacing.json) specifies the order of completed terrain rings presented to the scheduler just before each draw. Each number is a zoom level for a whole ring. The departure case forces all four requests. The other cases exercise three or four distant rings, staggered completions and simultaneous mandatory close work. Each runs under fixed synthetic submission costs of 8, 14 or 17 ms and a varying sequence crossing the 14 ms threshold. The mixed stress schedule interleaves 512 eight-frame blocks, advancing seven cases at a time modulo 20. It intentionally repeats departure and overload conditions more often than ordinary flight.

The [runner](../scripts/m5-trace.mjs) loads the production budget module from M0 `6643ec5`, M1 `ff52a29`, M2 `dbe41e0`, M3 `0cf061e` and M4 `2dca4e0` with git show. All five share Git blob `887a2b20e30bf0acbf1cfdf6362f400d6718dce0`. It compares them with the working module and runs every case twice. The [replay helper](../scripts/m5-trace-replay.mjs) checks exact-once admission, urgent bypass, distant FIFO, the three-frame wait limit and agreement between grants and the production renderedUploads counter. It records job identities, submission numbers and a SHA-256 digest of the ordered grants. Four empty frames drain the queue after the input.

| Mixed trace metric | Each of M0–M4 | M5 |
|---|---:|---:|
| Input frames | 4,096 | 4,096 |
| Ring arrivals | 2,559 | 2,559 |
| Initially deferred arrivals | 1,434 | 1,434 |
| Peak distant reservations per frame | 4 | 2 |
| Frames with multiple distant reservations | 231 | 101 |
| Frames with multiple reservations of any kind | 511 | 485 |
| Reservations beyond one per frame, summed | 843 | 689 |
| Sum of waits in frames | 3,380 | 3,045 |
| Maximum wait in frames | 3 | 3 |
| Peak including forced work | 4 | 4 |

At sustained 17 ms pressure, three distant rings behind a mandatory close update went from 0 / 0 / 3 to 1 / 1 / 1 in the following three submissions. Four distant rings went from 0 / 0 / 4 to 1 / 1 / 2. Concurrent close arrivals can still overlap those admissions. Forced departure work is unchanged.

These are deterministic scheduler counts. The loop advances the injected CPU clock and drains promise callbacks without yielding to the real 75 ms watchdog. See [independent pacing verification](../scripts/m5-verify-pacing.mjs) for a separate timer model. This trace excludes probe traffic, GPU readbacks, worker execution, stale mesh retries and actual WebGPU costs. Each reservation counts equally regardless of image size. A decrease in clustered grants alone cannot establish a frame-time or FPS gain.
