# Low-pass terrain validation

## Protocol

M0 is a clean Vite production build of `45c4741c`. Each WebGPU check opens a fresh headless Chrome 159.0.8154.113 session on Apple M5, 16 GiB, AC power, lid open, Node 22.23.5. Viewport and rendered runway timing samples are 1280 × 800 at DPR 1. Bjorli scenery review uses the AS 33 Me landscape camera, 14:00, wind control 12, cinematic Takram clouds at 38%, trees enabled. The route uses 601 interpolated poses over 20 seconds after terrain and vegetation readiness plus five seconds. The camera moves through a paused simulation. Measure live flight separately.

Reproduce with an isolated output directory per revision and a unique label per run. The harness records in `tmp/bjorli10/<label>`. QA used an isolated copy under `tmp/ngqa/` with browser version logging and post-recording stills.

```sh
npm run build -- --outDir tmp/terrain-review/build
node scripts/bjorli10-lowpass.mjs tmp/terrain-review/build terrain-time runway --takram --timing-only
node scripts/bjorli10-lowpass.mjs tmp/terrain-review/build terrain-runway runway --takram
node scripts/bjorli10-lowpass.mjs tmp/terrain-review/build terrain-alpine alpine --takram
```

- Runway crosses the grass verge and drainage margin from 41 m down to 5 m and back, relative to the 583 m strip. Inspect the graded asphalt, adjacent swales, grass and apron for displacement artifacts.
- Alpine crosses the south slope from (−1260, 5022) to (−790, 4834) metres east and south of Bjorli, 26–10–26 m above a moving average of DTM10. This is a camera path, not a guarantee of exact clearance above displaced geometry. Matched stills use pose indices 0, 195, 300, 450 and 585 after recording. Cloud pattern and streaming state may differ between sessions.

## Runway frame pacing

The timing-only run omits the video encoder and screenshot capture. Intervals are browser animation callbacks, not GPU timestamps. Percentiles use nearest rank. The 1% low is 1000 divided by the mean of the slowest 1% of intervals rounded up to a whole frame.

| Build | Intervals | Mean FPS | 1% low FPS | Median ms | P95 ms | P99 ms | Max ms | >25 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| M0 | 1191 | 59.50 | 32.69 | 16.7 | 16.7 | 16.8 | 50.0 | 8 |
| M1 first candidate | 1148 | 57.35 | 25.68 | 16.7 | 16.8 | 33.4 | 50.1 | 49 |
| Revised M1 | 1059 | 52.91 | 18.85 | 16.7 | 33.4 | 50.0 | 66.7 | 119 |
| M0 repeat | 1070 | 53.46 | 17.36 | 16.7 | 33.4 | 50.0 | 100.0 | 110 |
| Revised M1 repeat | 1030 | 51.46 | 18.85 | 16.7 | 33.4 | 50.0 | 66.7 | 147 |

These runs used five ASTC 4×4 KTX2 maps. The last two runs were consecutive
after the other browser checks. The difference narrowed from 6.59 to
2.00 FPS while the control itself lost 6.04 FPS. These samples cannot
isolate the cost of the terrain changes. Browser startup also slowed over the session. The candidate misses the 60 FPS target and has more intervals above 25 ms. A 20-second scenery replay cannot establish sustained flight performance or long-term memory stability.

## Image inspection

- The alpine path starts 22 m beyond the southern boundary of the nominal 10 × 10 km square. Most of the pass is within the square. The five matched views show a small change to the near surface, especially the first part of the descent. The first candidate still reads as a smooth slope with high-frequency texture, and the pale snow boundaries remain conspicuously soft. The ground change is hard to distinguish at reduced playback size. This candidate does not pass the requested large visual improvement criterion.
- Local QA captures use `tmp/ngqa/m0alp` and `tmp/ngqa/m1alp` for alpine, `tmp/ngqa/m0run` and `tmp/ngqa/m1run` for runway. Each contains `pass.webm`, the recording log and a sheet of sampled frames. Separate pacing logs are in `tmp/ngqa/m0time/lowpass.json` and `tmp/ngqa/m1time/lowpass.json`. Keep these local.

## Revised upland build

The second M1 candidate adds physical ribs in brown heath and a separate
instanced pass for adjacent stone fragments. The local QA label is `m2`.
This is still milestone 1. The scripted alpine trajectory clears the
unsmoothed DTM10 by 10.32–27.27 m at the 601 sampled positions.

- At 0–5 seconds, the smooth pale patches remain distinct from the newly
  broken surface along their edges.
- At 10–15 seconds, the camera passes a series of convex ledges. The near
  crest hides part of the next depression and clustered rocks enter view.
  The change is obvious even at reduced playback size. Several ribs still
  appear similar. Close views show some dark speckling on steep faces,
  and the loose rocks could use better contact shadows.
- For the five matched stills, 54–70% of lower-half pixels changed by
  more than 10 levels of mean absolute RGB difference on an 8-bit scale.
  The first candidate changed 10–26%. These numbers measure visibility
  of the difference. They cannot measure geographic truth or realism.

At 5–41 m above the runway, the asphalt remains planar and the swales
retain their continuity. The airfield changes are intentionally small.
The revised alpine and runway recordings both reported WebGPU without
page errors. All camera recording runs are excluded from the timings.

## Automated checks

The production build completed with Node 22.23.5. Commands for the local
headless review follow.

```sh
node --test tests/*terrain*.test.mjs tests/*ground*.test.mjs tests/m41-rocks.test.mjs tests/m93-airfield.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run test:foundation
npm run test:babylon
npm run typecheck:water
npm run test:water
npm run test:ls8
```

All 186 focused checks, the water type check, 42 water tests and eight LS8
tests passed. The first foundation group passed 425 of 427. Its runner
stopped there, so the remaining groups ran separately. Babylon passed 185
of 188. All five failures reproduced on a separate source export of
`45c4741c` using the same local data and dependencies. They cover the old
ground blend expression, M35 forest inventory, cinematic ridge receivers
and two cloud cascade assumptions. No expectations or snapshots were
changed to accept these failures.

## Continuous flight and second departure

`node scripts/m140-validation.mjs tmp/ng/ribs ngM1 --native` ran a separate
63 s live AS 33 Me flight with exterior, cockpit and exterior legs of 21 s
each. It covered 2324 m at 1280 × 800. All 3611 intervals used native scale.
The flight averaged 57.30 FPS (55.20, 59.81, 56.91 per leg). P95 was
16.8 ms, P99 33.4 ms, maximum 66.7 ms and 162 intervals exceeded 25 ms.
The slowest rolling ten seconds averaged 53.2 FPS. The script reached
its final pacing assertion and failed it. No browser errors occurred.

A separate Schänis AS 33 Me free-flight launch used terrain photographic
scans in Chrome WebGPU. The last 321 × 321 grid reported 34,661 changed
vertices, 5.36 cm RMS displacement and zero changed outer vertices. The
runway remained visible and the page reported no validation errors. The
overhead launch view verifies the shared flight path, not how every other
airfield's buildings, forests or alpine surfaces appear.

## Matched fixed views

The twelve [baseline cameras](visual-baseline.md) were repeated with the
revised build at identical camera and weather settings. Across these
equally sized grids, the RMS height difference against the saved contact
surface increased from 4.50 cm to 13.25 cm. All twelve grids in both runs
had zero displaced outer vertices. The fields and village gained shallower
relief than the exposed alpine site. The valley panorama is largely unchanged.
Repeated views can share the same near grid, so this statistic describes
the review set, not a uniform sample of the region.

The local gallery under `tmp/bjorli10/landforms/` combines the 12 preset
pairs and five alpine pairs. Chrome decoded both 1280 × 800 images for
each view, exercised the divider and decoded all four WebM recordings.
