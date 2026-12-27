# M58 · Overlapping cumulus volumes

Use `&cloudMode=soaring&scenery58=1` at Bjorli in flight or Explorer. M57 stays the default. Weather profile and Takram Vanilla deliberately suppress parcel influence. MSFS2024 guided the visual direction. No third-party assets were added.

A shallow base, displaced ascending core, optional second tower and three to six smaller columns share a deterministic source seed. Each combines overlapping ellipsoids by filling the residual empty fraction. Wind shear shifts the centres with height. The worker rasterizes bounded sections into a 192 × 192 × 16 R8 texture (576 KiB). Each column spans its dominant source's own depth, with the same 8 m depth codes as M57. This allows hollows, overhangs and separated peaks. The existing 19 km guide still limits horizontal resolution to about 99 m. Where thermals overlap, the strongest column owns the vertical scale. Abrupt changes of ownership can still affect the silhouette.

The 2 Hz guide update sends the owner grid and source parameters to a module worker. The renderer publishes the matching guide, bounds and volume together and discards stale replies. The common eye, reflection and shadow shader samples the volume only where condensed water is present. This adds one filtered lookup there without new ray loops. The visual depth channel changes. Source position, cloud supply, thermal lift and dynamics stay upstream. No capture establishes that a visible cloud guarantees lift.

## Checks

Run `node --test tests/m{39,40,43,47,48,49,50,51,52,53,57,58}*.test.mjs tests/babylon-sky.test.mjs tests/thermal-*.test.mjs` and `npm run build -- --outDir tmp/m58/build`. All 108 checks passed. The 22 atmosphere files and two frozen benchmark files matched their archived hashes. The visual guide generator intentionally differs.

At radii of 400, 750 and 1100 m, 23, 27 and 24 of 100 seeds respectively had two peaks above 75% separated by a trough at or below 60%. This is a side projection of voxels above 40/255 before optical shading. The earlier M57 roof projection gave zero at each radius. The representations differ, so this measures geometric potential only.

Chrome WebGPU at 1440 × 900 with a 720 × 450 cloud target used the [M57 poses](m57-cumulus.md) in landscape Explorer and cockpit replay, a fixed cloud clock and the same source field. Each of eight views per version sampled 120 frame intervals after warmup. Both versions measured a median of 16.7 ms in every view and p95 of 16.7–16.8 ms. The fixed replay showed POSITION LOST on the navigation instrument. These are short rendering checks only. Worker latency, GPU headroom and continuous cross-country pacing remain unverified.

In a synthetic Node fixture with 296 dense sources the first synchronous volume implementation took 15.5 ms median per update. The final main-thread preparation including simulated message cloning measured 1.28 ms versus 2.31 ms for M57 over 60 warm updates. This excludes worker execution and GPU upload. Some large crowns are still rounded, with soft edges at close range.

## Moving-camera revision

The first flight inspection exposed a regular grid over bright crowns. At 1800 × 900 the adaptive low setting had fallen to a 520 × 260 history with only 130 × 65 new rays per frame. The earlier fixed cameras never exercised that case.

The revision uses linear colour and depth weights, a radial history response and less local contrast amplification. It preserves the 16-phase schedule. Low quality with temporal reconstruction uses 38% per axis in place of 34% (581 × 291 history with 146 × 73 new rays at 1530 × 765 input). This spends about 25% more rays at that setting. The cinematic sample count stays fixed. A change in reconstruction dimensions invalidates history.

Seeded peak heights, displaced shoulders and unequal skirts give different profiles across thermals. A rotated octave of the existing 3D shape texture erodes the parcel, with less erosion around its fed lower centre. A cheaper experiment removing this octave and the four margin taps produced visible square contours in flight. It was discarded. The revised projection check found 23, 28 and 26 split profiles out of 100 at the three radii. This tests volume geometry, not pilot recognition.

Use the existing M42 archived route with these commands in sequence.

```sh
node scripts/m36-route.mjs --m58=control --timing
node scripts/m36-route.mjs --m58=final --timing
```

The test server refreshes the thermal field at each simulated second while replay holds the aircraft at the recorded poses. It counts volume uploads in the browser. Reports and endpoint screenshots go under `tmp/m58/finish`. These are accelerated cockpit replays over 80.305 km with 2,396 poses and 160 archived weather fields. They measure frame pacing, not isolated GPU cost, real-time navigation or thermal prediction.

The separate moving inspection used a running AS 33 Me at Bjorli in Chrome WebGPU at 1800 × 900. It covered cockpit and chase cameras, yaw changes and 38% then 53% cloud cover. The retained version reached 581 × 291 in low mode. Bright steps were less pronounced, but edges remained soft and some distant groups still looked disconnected. There is no matched MSFS2024 capture or claim of visual parity. The recorded cockpit track shows POSITION LOST on the map instrument during replay.

Apple M5, Chrome 159.0.8154.113, WebGPU at 1440 × 900, cinematic clouds at 720 × 450. Runs used one benchmark browser at a time. Intervals are in milliseconds. The accelerated replay requests a new atmospheric guide every rendered frame, much more often than normal flight.

| Run | Median | p95 | p99 | >25 ms | >40 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| M57 first | 16.7 | 33.3 | 33.4 | 187 | 10 |
| M58 first | 16.7 | 33.4 | 50.0 | 575 | 45 |
| Discarded shortcut | 16.7 | 49.9 | 66.6 | 1074 | 126 |
| M57 repeat | 16.7 | 33.5 | 50.1 | 1066 | 115 |
| M58 repeat | 16.7 | 33.4 | 50.1 | 924 | 84 |

The retained M58 path uploaded 2,388 and 2,390 volumes respectively with no reported browser errors. Slow-frame counts moved in opposite directions across pairs. This does not establish performance parity. M58 remains opt-in pending stable timing, particularly on adaptive low quality. The 24 archived hashes for atmospheric code and frozen baselines matched. The final suite also includes `tests/babylon-cloud-resolution.test.mjs` and `tests/babylon-temporal.test.mjs`.
