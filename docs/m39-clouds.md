# M39 · Cumulus shape and fine detail

## Scope

The [Norway MSFS 2024 flight](https://www.youtube.com/watch?v=F-7i6U45bZQ&t=110s) guided the contrast between sunlit crowns, sheltered flanks and a flatter condensation level. The implementation uses RidgeWings' existing Takram noise volumes and [M38 lighting](sun-rendering.md). No imagery or code came from the reference.

The Bjorli flight and Explorer cameras select the same shader at page load throughout the regional pack. Append `&scenery39=0` to the Bjorli URL for the M38 cloud field. Earlier opt-outs and the scenery editors retain their previous paths.

- A continuous height remapping allows denser patches in each of the two low weather channels to build higher within their forecast depths. It fixes the normalized endpoints at zero and one. Growth fades in sheet cloud. The thermal guide and street bias still affect coverage. The visual model does not measure vertical velocity or alter lift.
- The standard profile uses the existing 3.33 km repeating 3D shape field to carve irregular shoulders. Higher profiles retain their extra intermediate billow sample. Coarse structure and fine erosion travel together with the wind and vertical evolution. The same density function feeds the primary march, reflection and shadow atlas.
- One existing 32³ texture sample cuts finer folds, with a repeat length of about 541 m on standard and 351 m on the higher profiles. The coarse shape bends its coordinates. When elevated cloud contributes at the same point, the original coordinates take priority. High cloud and the middle deck retain their original height and erosion rules.
- Texture sampling sites, render targets, march budgets and resolution settings are unchanged. The arithmetic and number of occupied samples can change with the new silhouette. Thin wisps can still show the interleaved sampling pattern, particularly against a bright sky.

## Reproduction

Use Node 22 and run the browser checks serially. The capture scripts start their own local Vite servers. Generated files go under ignored `tmp/`. Use a new label for each M27 check.

```sh
node --test tests/m39-cloud-shape.test.mjs
npm run test:foundation
node scripts/m36-views.mjs control --m39
node scripts/m36-views.mjs final --m39
node scripts/m38-compare.mjs final --m39
npm run build -- --outDir tmp/m39/production
node scripts/m27-visual.mjs tmp/m39/production m39-shape
node scripts/m27-compare.mjs m39-shape
node scripts/m35-forest.mjs m39-shape
node scripts/m35-compare.mjs m39-shape
FLIGHTLINE_BUILD_DIR=tmp/m39/production FLIGHTLINE_SMOKE_DIR=tmp/m39/flight npm run test:flight-webgpu
FLIGHTLINE_BUILD_DIR=tmp/m39/production FLIGHTLINE_SMOKE_DIR=tmp/m39/flight-cinema npm run test:flight-webgpu -- --atmosphere=cinematic
```

Open [the local slider](http://127.0.0.1:4173/tmp/m39/views-final/compare.html) with the development server running. The captures use a test-only 30 s cloud clock and inspection poses, including a 151 m translation over 270 frames. The LX9070 can show position lost in paused inspection. The recordings cover three Romsdalen compositions. The production smoke check exercises a separate running flight.

## Local observations

Apple M5 MacBook Air, 16 GB, AC power, lid open, Chrome 159.0.8154.113 using WebGPU. Both versions used the AS 33 Me, 1440 × 900 viewport, standard atmosphere, cinematic clouds, 720 × 450 resolve, 180 × 113 march and 1.00 render scale. Each interval sample covers 240 animation frames after 30 warmup frames.

The 2,000 m view faces 331° down Romsdalen. Across the central 460 columns, the first sustained bright cloud pixels moved from median row 259 to 225 in Explorer and 250 to 219 in the cockpit. The 10th–90th percentile spread increased from 68 to 78 pixels and 69 to 78 pixels respectively. This describes the rendered silhouette in one composition. It cannot establish real cloud height or meteorological accuracy. A first trial with a stronger height adjustment produced a conspicuous ring in the evening cloud. The revised profile opens the gap between the two crowns.

| Romsdalen view | M38 median / p95 ms | M39 median / p95 ms |
| --- | --- | --- |
| Explorer 2,000 m | 16.7 / 16.8 | 16.7 / 33.4 |
| Explorer backlit 1,263 m | 16.7 / 50.0 | 16.7 / 33.4 |
| Explorer near 2,403 m | 16.7 / 16.8 | 16.7 / 33.3 |
| Explorer moving | 16.7 / 16.8 | 16.7 / 33.4 |
| Cockpit 2,000 m | 33.4 / 66.6 | 33.3 / 50.0 |
| Cockpit backlit 1,263 m | 16.7 / 33.4 | 33.4 / 50.1 |
| Cockpit near 2,403 m | 33.4 / 66.6 | 33.3 / 50.0 |
| Cockpit moving | 33.4 / 66.6 | 33.3 / 50.0 |

These are sequential whole-frame observations. Scheduling and system load varied during the captures. Three Explorer p95 intervals and the backlit cockpit median worsened. The other cockpit p95 intervals improved. These runs alone cannot establish parity. Neither backlit view showed bright cloud pixels on the foreground cliff.

A second run reversed the order and ran M39 first after the system load dropped. The same scripts wrote to a separate directory under `tmp/m39/repeat/`. Both versions measured 16.7 ms median with p95 between 16.7 and 16.8 ms in **all eight views**. All settings, including the 180 × 113 march, matched. The 2,000 m silhouette rose by 34 pixels in both modes on this run. This supports maintaining 60 Hz in the tested scenes on this machine. It does not guarantee frame pacing on a long flight or under competing load.

The production build succeeded. The 54 focused tests and 600 foundation tests passed with no skips. The suites overlap. The SHA-256 checksums of both frozen manifests matched the pre-edit copies.

The six M27 comparisons passed at 1280 × 800. Their mean colour differences ranged from 1.95 to 4.47 and detail ratios from 1.036 to 1.119. Sjoa measured 1.11874 against a 1.12 upper limit. M35 passed appearance, instance, triangle, motion, frame and refresh checks at 1100 × 700. Both views held 142,692 instances and 845,498 triangles through the forced refreshes. Explorer measured 16.7 / 16.8 ms and the cockpit 16.7 / 16.7 ms. Each moving replay ran for 180 frames.

The initial cinematic smoke check expected the generic upperSky branch, which the calibrated Bjorli shader supersedes. The check now requires the regional alpine and clearSky calculations plus the M39 plumeStrength and puffUV expressions in submitted WGSL. Standard and cinematic production flights both passed, each with zero differing pixels in the 2048 × 2048 terrain atlas comparison.

### GPU timing

Run `node scripts/m36-views.mjs final --m39 --gpu` and `node scripts/m36-views.mjs control --m39 --gpu` separately to inspect Explorer. Per-pass WebGPU timestamps use the latest window of up to 120 valid measurements from the [frame profiler](babylon-frame-pacing.md). The names below are Babylon render targets. Readbacks affect scheduling, so keep these numbers separate from the uninstrumented frame intervals.

| View | Cumulus motion M38 → M39 ms | Cloud cascades motion M38 → M39 ms |
| --- | --- | --- |
| 2,000 m | 2.56 → 3.08 | 0.46 → 0.52 |
| Backlit | 1.74 → 2.16 | 0.92 → 1.18 |
| Nearby | 3.34 → 1.41 | 0.66 → 0.26 |
| Moving | 3.34 → 3.54 | 0.66 → 0.66 |

Three views recorded higher GPU medians for the primary cloud pass. Timing also varied considerably for other passes. For instance, the nearby landscape composite went from 7.18 to 2.75 ms. The individual pass medians are neither additive nor an isolated cost estimate. The measurements leave some uncertainty about GPU headroom.

## Completion · cloud edges in motion

The target from the Norway flight above is a sharply outlined sunlit crown with a softer, textured flank. At Bjorli, append `&cloudEdges=0` to compare against the opening M39 renderer. The controls apply to both Explorer and flight. The `--m39` still-image script keeps its original M38 versus opening M39 comparison. Use `--edges` for the completion pass.

### Flight protocol

```sh
node scripts/m31-cross-country.mjs --circle --msl=2300 --m39
node scripts/m36-route.mjs --m39=before
node scripts/m36-route.mjs --m39=finish
```

The fresh AS 33 Me JSBSim run used the archived 11 June 2026 12:00 UTC scenario from the [cross-country protocol](m36-atmosphere.md#cross-country-reproduction). The aircraft started at 2,300 m MSL over Bjorli and entered the Molde Årø arrival radius at 1,066 m MSL after 80.31 km and 39 min 55 s. Three turns gained 122 m. Minimum terrain clearance was 696 m. The run ended in the air. All 160 weather fields included station corrections from the Frost archive and none was flagged stale.

The WebGPU replay feeds one recorded second per animation frame at fixed −7° pitch with level wings. It tests the renderer through weather and scenery changes separately from the 120 Hz physics integration. Local low cloud ranged from 0.024% to 16.41%. The 42% and 49% cloud inspection views provide denser coverage. Neither the accelerated replay nor short frame timing windows measure real-time flight endurance.

### Measuring the edge

Use the same hardware, resolution and modes as the opening comparison. The camera and cloud clock stay fixed while eight separate presentations are captured outside the timing loop. The central cloud is measured in a 250 × 165 pixel region excluding a 44 pixel strip around the yaw string. Flicker is the RMS temporal deviation of display luma, in 8-bit units. Width is the median vertical distance between blue minus red values of 30 and 6 in the time-averaged image. These thresholds distinguish blue sky from sunlit cloud for this composition only. A narrower transition and lower flicker are both desirable. The first trial reduced flicker but widened both edges and was discarded.

### Reconstruction

The colour pass reconstructs interleaved rays on the shifted sample grid. Four enclosing rays supply colour, opacity, depth and motion. Four diagonal colour samples bound the previous frame and estimate the opacity around each pixel. A fresh ray now updates the history in proportion to its alignment with the output pixel. The previous frame is ignored at a camera cut or invalid projection. The depth test uses opacity-weighted distance with a separate rejection check for depth changes.

Contrast recovery is limited by the neighbourhood opacity range. It retains the colour per unit opacity and stays within the sampled coverage bounds. The composite applies a continuous contrast curve after the depth calculation. The airlight-only range up to 0.22 opacity stays unchanged. Camera jitter is narrower around the midpoint of each step. The volume, reflections, shadow atlas, terrain, aircraft and weather simulation retain the opening M39 model. No extra frame buffers, textures, ray steps or drawing passes are required. The 4×4 path uses up to 14 texture accesses per output pixel, compared with up to 16 in the opening filter. A texture access count alone cannot predict GPU time.

```sh
node scripts/m36-views.mjs control --edges
node scripts/m36-views.mjs validated --edges
node scripts/m38-compare.mjs validated --edges
node --test tests/m39-*.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m39/edges/production
node scripts/m27-visual.mjs tmp/m39/edges/production m39-finish
node scripts/m27-compare.mjs m39-finish
node scripts/m35-forest.mjs m39-finish
node scripts/m35-compare.mjs m39-finish
FLIGHTLINE_BUILD_DIR=tmp/m39/edges/production FLIGHTLINE_SMOKE_DIR=tmp/m39/edges/flight-standard npm run test:flight-webgpu
FLIGHTLINE_BUILD_DIR=tmp/m39/edges/production FLIGHTLINE_SMOKE_DIR=tmp/m39/edges/cinema-retry npm run test:flight-webgpu -- --atmosphere=cinematic
```

### Completion measurements

[Compare full views and 4× crops locally](http://127.0.0.1:4173/tmp/m39/edges/views-validated/compare.html). Chrome 159.0.8154.113 WebGPU on the same M5 Mac on AC. The control ran with the lid open. The completed captures ran with the lid reported closed using temporary sleep prevention. The 1440 × 900 viewport, 1.00 scale, standard atmosphere, cinematic cloud setting, 720 × 450 cloud resolution and 180 × 113 march matched between renderers.

| Camera | Edge width before → after | Temporal luma RMS before → after | Final median / p95 ms |
| --- | --- | --- | --- |
| Explorer | 5.77 → 3.95 px | 1.308 → 0.536 | 16.7 / 16.7–16.8 |
| AS 33 Me cockpit | 4.92 → 3.11 px | 1.299 → 0.571 | 16.7 / 16.7 |

The time-averaged transitions narrowed 32% and 37%. Luma flicker fell 59% and 56% respectively. All 206 tested columns had both threshold crossings in both versions. Presentation intervals cover the daylight, sunward, nearby and moving windows. The original medians were 16.7 ms with p95 of 16.7–16.8 ms except for 33.3 ms on the moving cockpit path. Neither version leaked bright clouds over the shaded cliff. Fine horizontal bands remain visible in some backlit wisps. These are short refresh-limited measurements. They cannot guarantee the same GPU cost in all conditions.

The production build, 58 focused tests, and 604 foundation tests passed without skips. The test sets overlap. The standard WebGPU production flight passed with zero differing pixels on the 2560 × 2560 terrain atlas. Both benchmark manifests retained their SHA-256 checksums.

### Route results and interruptions

| WebGPU run | Median / p95 / p99 ms | Intervals over 40 ms | Terrain loads | Failed |
| --- | --- | --- | --- | --- |
| Opening M39 | 16.7 / 33.3 / 33.4 | 19 | 8,469 | 0 |
| Completed M39 | 16.7 / 16.8 / 16.8 | 3 | 8,231 | 0 |

Both successful runs rendered 2,396 positions with seven terrain levels, all 160 weather updates and zero browser errors. The final field had 70.6% middle cloud over Molde. The renderer followed the recorded aircraft position and heading. The paused instrument simulation can display POSITION LOST in the inspection captures. Different streaming workloads and machine conditions limit attribution of faster intervals to this change.

The lid closed during the first set of final captures. The clock jumped, some screenshots timed out and one replay recorded 16 failed terrain loads. That incomplete comparison remains in the local logs. The first Sjoa detail ratio was 1.12114 against the 1.12 limit and the cockpit M35 p95 was 33.3 ms. The tests were repeated serially with temporary AC sleep prevention and the original thresholds.

The repeat passed all six M27 views, including Sjoa at 1.11865. Both M35 cameras passed all six checks. Explorer measured 16.7 / 16.8 ms and cockpit 16.7 / 16.7 ms. Both kept 142,692 instances and 845,498 triangles through the refreshes and completed 180 motion frames. The cinematic production flight passed on retry with zero differences on the 2560 × 2560 terrain atlas. Chrome loaded all ten comparison pairs, including the two 4× crops.

## Thin backlit wisps

The Bjorli Explorer and flight cameras share the same change to the interleaved colour reconstruction. Append `&cloudBands=0` to return to the previous M39 edge pass. The earlier `--edges` comparison pins that previous version. Older profiles, unscaled rendering, shadow and reflection passes retain their original paths.

The four enclosing samples already provide two rows of opacity. The shader uses the absolute difference of their row sums to vary the vertical filter width. Where that difference is small, the history accepts more information from neighbouring rows. Across a steep vertical change it retains the narrow footprint. The reduced blend per sample limits flicker. On a static pixel with valid, unclipped history the new weights retain about 34–37% of the previous image after 16 phases. Cuts, reprojection, the terrain depth test, cloud density, ray budgets, texture reads and target sizes are unchanged. Wider ray jitter left stripes and added grain in the trial. A constant vertical filter softened the crowns.

### Reproduction

```sh
node --test tests/m39-cloud-*.test.mjs
npm run test:foundation
node scripts/m36-views.mjs control --bands
node scripts/m36-views.mjs final --bands
node scripts/m38-compare.mjs final --bands
npm run build -- --outDir tmp/m39/bands/production
node scripts/m27-visual.mjs tmp/m39/bands/production m39-bands
node scripts/m27-compare.mjs m39-bands
node scripts/m35-forest.mjs m39-bands
node scripts/m35-compare.mjs m39-bands
FLIGHTLINE_BUILD_DIR=tmp/m39/bands/production FLIGHTLINE_SMOKE_DIR=tmp/m39/bands/flight npm run test:flight-webgpu
FLIGHTLINE_BUILD_DIR=tmp/m39/bands/production FLIGHTLINE_SMOKE_DIR=tmp/m39/bands/cinematic npm run test:flight-webgpu -- --atmosphere=cinematic
```

Use a fresh M27 label for each repeat. The [local comparison](http://127.0.0.1:4173/tmp/m39/bands/views-final/compare.html) includes 4× views of the backlit wisps. Eight untimed 1440 × 304 sky crops per camera use the evening inspection pose, 42% cloud cover and a pinned cloud clock. The metric averages display luma over time and across 12-pixel horizontal segments in two backlit banks. A normalized fourth difference at two-pixel vertical spacing rejects smooth gradients. Its RMS includes some real cloud detail. The separate temporal deviation and daylight transition width help detect added noise or blur. All three measurements are specific to these poses.

### Matched captures

Apple M5 MacBook Air with 16 GB on AC, lid open. Chrome 159.0.8154.113 WebGPU, AS 33 Me, 1440 × 900, standard atmosphere, cinematic clouds, scale 1.00, 720 × 450 reconstruction and 180 × 113 march. The 4× crops show the remaining small irregularities more clearly than the native view.

| Camera | Horizontal ripple RMS | Backlit flicker RMS | Daylight flicker RMS | Daylight edge width in px |
| --- | --- | --- | --- | --- |
| Explorer | 0.583 → 0.383 | 0.681 → 0.559 | 0.545 → 0.410 | 4.01 → 4.07 |
| Cockpit | 0.456 → 0.307 | 0.599 → 0.535 | 0.632 → 0.482 | 3.17 → 3.27 |

The ripple measure fell 34% and 33% respectively. All 206 daylight columns retained both colour crossings in each run. Both cliff checks recorded zero bright leaks. Chrome loaded all 12 comparison pairs. The production build, 61 focused tests and 607 foundation tests passed without skips. The suites overlap.

Each timing window uses 240 presentation intervals after 30 warmup frames. The pinned inspection path includes a 151 m camera translation. These are short checks, separate from the production flight smoke tests.

| Initial median / p95 in ms | Daylight | Backlit | Nearby | Moving |
| --- | --- | --- | --- | --- |
| Explorer before | 16.7 / 33.4 | 16.7 / 33.4 | 16.7 / 33.3 | 16.7 / 33.4 |
| Explorer after | 16.7 / 16.7 | 16.7 / 16.7 | 16.7 / 16.7 | 16.7 / 16.8 |
| Cockpit before | 33.3 / 33.4 | 33.3 / 33.4 | 16.7 / 33.3 | 16.7 / 50.0 |
| Cockpit after | 33.3 / 50.1 | 33.3 / 50.0 | 33.3 / 50.0 | 33.3 / 33.5 |

The initial cockpit pair had variable system load. To repeat only the cockpit timings in reverse order, run the following with the other checks idle.

```sh
node scripts/m36-views.mjs final --bands --cockpit
node scripts/m36-views.mjs control --bands --cockpit
```

The reverse-order repeat matched in all four windows. Both runs measured 16.7 ms median throughout and p95 of 16.8, 16.8, 16.7 and 16.8 ms respectively. The initial cockpit slowdown did not recur. These refresh-limited measurements cannot resolve small GPU costs or predict performance on other devices.

Both production flight profiles passed with zero differing pixels on the 2048 × 2048 terrain atlas. M35 passed all six checks per camera, with median / p95 of 16.7 / 16.7 ms in Explorer and 16.7 / 16.8 ms in flight. The initial M27 comparison passed five views. Sjoa measured 1.12213 against the 1.12 upper bound for fine detail. Its camera looks down at the valley floor. The shader change has no effect on the shadow atlas. A full repeat used the same build and the separate label `m39-bands-repeat`.

All six M27 views passed on repeat, including Sjoa at 1.11877. This view remains close to the existing limit. Both frozen benchmark manifests retained their original SHA-256 checksums.

## Low-sun cross-country check

This test uses the AS 33 Me and the archived MET Norway MEPS forecast from 3 June 2026 at 21 UTC. The noon Frost fixture is outside the flight window, so the run uses no station corrections. The 120 Hz JSBSim flight starts over Bjorli at 3,050 m MSL on 4 June at 21:42 Norway time. It reaches the 500 m Molde Årø arrival radius at 2,211 m MSL after 75.67 km and 30 min 24.65 s. Minimum simulated terrain clearance was 1,654 m. The flight ends airborne.

The cockpit replay uses all 1,826 recorded poses, with heading from the flight and a level bank and +3° viewing pitch to include the sun. Solar elevation falls from 5.57° to 3.67° with 122 time and position updates. This accelerated pass renders one recorded second per frame. It puts heavy pressure on streaming. Normal-speed samples and GPU readbacks are separate. The paused navigation panel can display POSITION LOST.

Local low cover ranges from 0.18% to 43.83%. Much of the low deck is beneath the glider, with high cloud obscuring the sun. A second rendering of the identical path replaces the forecast clouds with a uniform 42% broken layer, base 2,680 m above the Bjorli datum and depth 1,450 m. The wind and solar position still follow the archived flight. The aircraft dynamics are identical in both sets of captures.

### Repeat locally

Use Node 22 and the archived June 4 MEPS grid. Run Chrome checks serially. The control uses `cloudBands=0`. The scripts put the measurements and images under ignored `tmp/m39/low-sun/`. Each run replaces only its named local test output.

```sh
node scripts/m31-cross-country.mjs --evening
node scripts/m36-route.mjs --m39=evening
node scripts/m36-route.mjs --m39=evening-broken
node scripts/m36-route.mjs --m39=evening-broken-control
node scripts/m36-route.mjs --m39=evening-control
node scripts/m36-route.mjs --m39=evening-profile
node scripts/m36-route.mjs --m39=evening-broken-windows
node scripts/m36-route.mjs --m39=evening-broken-coast
```

### Sky inspection

For each variant the test holds the eye and cloud clock still at departure, 7:30, 15:00, 22:30 and arrival. Eight independent presentations per stop use the same ripple and flicker calculations as the wisp inspection. The larger route sample covers x 204–1379 and y 16–287, excluding controls, the yaw string and the horizon. RMS values pool the five views in 8-bit display luma units. The spatial metric includes real edge detail. Empty sky lowers both values, so compare only matched conditions.

With broken cloud, ripple fell from 0.147 to 0.109 and temporal deviation fell from 0.554 to 0.486. Both measures decreased at every stop. The bright fragments on the right at 22:30 and on the approach to Molde still show some fine horizontal structure. Departure had the highest temporal variation and arrival had the strongest remaining ripple in this sample.

In the archived forecast, the sampled sky contained fewer thin edges. Ripple went from 0.0433 to 0.0406 and temporal deviation from 0.193 to 0.191. Two forecast views had marginally higher temporal deviation. These settled crops cannot show a brief change during a weather update.

### Frame timing

Apple M5 MacBook Air, 16 GB, AC power and open lid. Chrome 159.0.8154.113 WebGPU, 1440 × 900, standard atmosphere, cinematic clouds, 720 × 450 reconstruction and 180 × 113 march at 1.00 render scale. All four runs kept seven terrain levels, with zero failed terrain loads and zero recorded browser errors. Timing excludes capture, settling and inspection. Each pass has 1,825 animation-frame intervals.

| Accelerated cockpit run | Median / p95 / p99 ms | Over 40 ms | Peak ms |
| --- | --- | --- | --- |
| Forecast, previous | 16.7 / 16.8 / 33.4 | 9 | 83.3 |
| Forecast, updated | 16.7 / 16.7 / 16.8 | 5 | 66.7 |
| Broken, previous | 16.7 / 16.8 / 33.3 | 9 | 116.7 |
| Broken, updated | 16.7 / 16.8 / 16.8 | 7 | 66.7 |

The five forecast spikes on the updated path occurred at 32.5, 53.1, 57.4, 65.1 and 69.9 km. All five recurred within one recorded second under broken cloud. The previous renderer also spiked in those areas. The updated broken case had two additional spikes at 14.3 and 44.9 km. Single runs under varying streaming and system loads cannot establish a speedup.

### Normal-speed checks and diagnostics

The seven updated broken-cloud spike locations were replayed individually, from four seconds before to four seconds after each event. These windows follow interpolated aircraft poses at wall-clock speed after five seconds of settling. They total 56 seconds and 3,358 presentation intervals. All had a 16.7 ms median and 16.7–16.8 ms p95. Near 53.1 km, one interval reached 50.0 ms. Near 69.9 km, one reached 66.7 ms. The other five windows peaked at 16.8–33.4 ms. Starting from settled scenery changes the streaming workload, so the result cannot predict a continuous 30-minute browser run.

The separate forecast pass with `perf=1` found two or three Three.js image load callbacks at each of the five repeated locations. The three near 53 km took about 72 ms in total. Profiling changes timing, so these intervals are excluded from the table.

A separate sky probe samples 121 consecutive poses at 1/60 s simulation spacing around each nearest 15-second weather update. The browser reads a 1,152 × 288 sky crop at 384 × 96, outside all timing windows. Frame differences include motion as well as lighting. In five of seven windows the largest frame difference occurred exactly on the weather update. The strongest change was at 26:00 of flight time.

In the diagnostic broken-cloud pass, [coast mask conversion](../src/scenery/water/gameplay-coast-mask.js) overlapped six of the seven intervals over 40 ms. Individual 2,050 × 2,050 PNG masks took 11.7–19.6 ms after loading, including the canvas draw, pixel readback and red channel extraction. Groups of two or three arrived together. This finding supports moving mask conversion off the main thread or spacing out the work. It does not explain every spike.

The same pass recorded 103 history resets among 121 weather changes after initialization, all on 15-second boundaries. With the broken layer fixed, this matches the 103 changes in the rounded sun direction in the [weather key](../src/rendering/babylon/sky.js). The [cloud resolve](../src/rendering/babylon/cloud-resolve.js) discards prior samples when the key changes. A reset can be much more visible on a thin bright edge than in a uniform sky.

Repeating the seven movements with per-frame history logging confirmed resets at 05:30, 12:15, 22:45, 26:00 and 28:00. All five had a larger update-frame luma difference than a repeat holding the preceding weather field for one extra second. At 22:45, for example, the difference was 8.81 with the reset and 1.87 with the hold. The other two events at 17:30 and 20:45 reused history and showed no comparable jump. Integrated wind and sampling phase can differ between repeats. These checks point to a transient as weather changes, distinct from steady sampling noise. Test preserving history for small lighting changes while keeping true discontinuities and camera cuts invalidating history. No production rendering, physics or frozen benchmark files were changed for this test.

## Weather transitions and coastline streaming

The Bjorli flight and Explorer cameras now compare successive local cloud layers and the actual sun vector before invalidating the interleaved cloud and shadow history. The renderer still receives the new weather immediately. The M39 banding opt-out retains the previous weather key. Current motion, depth, view and resolution tests still apply.

These are visual continuity tolerances. Changes above five percentage points of cover in any deck, 100 m of local cloud base, 150 m of depth or high base, or roughly 0.25° solar movement start a new history. Changing visibility of the whole cloud pass, realism, comparison mode or regional grid presence also starts a new history. The local comparison avoids resets from a distant edge of the moving weather grid. A rapid sequence of small steps is still subject to the existing per-pixel history bounds.

The coastline reader fetches and decodes PNGs in a dedicated browser worker. It extracts the original north-to-south red channel with an offscreen canvas and transfers the byte buffer. A queue releases at most one completed mask per animation frame for the existing CPU queries and RG atlas. The overview stays available during detail loading. Existing request limits, stale-slot checks, retry handling, filtering, mask resolution and gutters remain in place. Unsupported browsers use the original synchronous conversion and may still see its cost.

### Reproduction

Reuse the preceding evening track. The fixed labels keep the earlier evidence separate and pin the original seven spike locations even when a new run has no spikes. The diagnostic coast pass verifies worker delivery and compares the full masks with a separate HTML image readback after timing.

```sh
node --test tests/m39-*.test.mjs tests/m18-coast.test.mjs tests/gameplay-coast-mask.test.mjs tests/babylon-sky.test.mjs tests/babylon-temporal.test.mjs
node scripts/m36-route.mjs --m39=evening-fixed
node scripts/m36-route.mjs --m39=evening-broken-fixed
node scripts/m36-route.mjs --m39=evening-broken-fixed-windows
node scripts/m36-route.mjs --m39=evening-broken-fixed-coast
```

### Verification

Same Apple M5 MacBook Air, AC power with lid open, Chrome 159.0.8154.113, WebGPU, 1440 × 900, standard atmosphere and cinematic clouds. Both updated replays kept all seven terrain levels, the 720 × 450 history, 180 × 113 march and 1.00 render scale. The recorded JSBSim track, forecast and sampling positions were reused without changes.

| Accelerated pass | Intervals over 40 ms | Peak ms | Median / p95 / p99 ms after |
| --- | --- | --- | --- |
| Archived forecast | 5 → 1 | 66.7 → 50.0 | 16.7 / 16.8 / 16.8 |
| Broken layer | 7 → 0 | 66.7 → 33.4 | 16.7 / 16.8 / 16.8 |

Both runs rendered all 1,826 poses and 122 weather samples. They recorded no browser errors, terrain load failures or history resets during the 1,825 measured intervals. The remaining forecast spike occurred at recorded second 337. Streaming and machine load vary across passes.

In the five settled captures, temporal RMS changed from 0.191 to 0.189 with the forecast and 0.486 to 0.471 with broken clouds. The horizontal ripple metric changed from 0.0406 to 0.0408 and 0.109 to 0.113 respectively. This small increase includes real edge detail and sampling variation. The reconstruction shader, edge sharpness, noise sources, lighting and appearance settings are unchanged.

In the separate coast diagnostic, the same 18 images (overview and 17 detail tiles) went through the worker. All 76,685,380 red bytes matched the prior HTML image and canvas path. There were no main-thread decodes. The longest measured atlas packing and submission interval was 31.2 ms. This work remains on the main thread, so uploads can still contribute to a slow frame. The diagnostic route peaked at 33.4 ms.

The broken-cloud diagnostic reused history on all 121 weather changes, including all seven short probes. In the five probes that previously reset, the pooled RMS change between the last frame and the update frame fell from 6.25 to 0.57 display luma units. This is specific to those five events. It does not describe all ongoing flicker. Cloud position can vary slightly between repeated approaches because the renderer integrates wind.

| Update time | Previous update RMS | Updated RMS | Held field RMS in updated run |
| --- | --- | --- | --- |
| 05:30 | 1.39 | 0.40 | 0.71 |
| 12:15 | 5.65 | 0.76 | 2.86 |
| 17:30 | 0.47 | 0.50 | 0.76 |
| 20:45 | 0.74 | 0.75 | 1.25 |
| 22:45 | 8.81 | 0.61 | 1.94 |
| 26:00 | 7.64 | 0.44 | 2.39 |
| 28:00 | 5.08 | 0.58 | 0.85 |

At the seven original sites the updated normal-speed replay recorded 3,367 frame intervals across 56 seconds. Each window had a 16.7 ms median, 16.7–16.8 ms p95 and 16.8 ms maximum. No interval exceeded 40 ms. The original 50.0 ms and 66.7 ms peaks at 53.1 and 69.9 km did not recur. None of the seven sky probes peaked on the update frame. This check uses settled scenery at the start of each window and does not measure full real-time endurance.

The focused set passed 41 tests. `npm run test:foundation` passed 610 tests, including the water checks, with no skips. The suites overlap. The production build emitted the coast worker. The following commands use the existing frozen comparisons with a fresh capture label.

```sh
npm run build -- --outDir tmp/m39/continuity/production
node scripts/m27-visual.mjs tmp/m39/continuity/production m39-continuity
node scripts/m27-compare.mjs m39-continuity
node scripts/m35-forest.mjs m39-continuity
node scripts/m35-compare.mjs m39-continuity
FLIGHTLINE_BUILD_DIR=tmp/m39/continuity/production FLIGHTLINE_SMOKE_DIR=tmp/m39/continuity/flight npm run test:flight-webgpu
FLIGHTLINE_BUILD_DIR=tmp/m39/continuity/production FLIGHTLINE_SMOKE_DIR=tmp/m39/continuity/cinematic npm run test:flight-webgpu -- --atmosphere=cinematic
```

All six M27 scenery views passed. Both M35 cameras passed all six vegetation checks, with median / p95 frame times of 16.7 / 16.7 ms in Explorer and 16.7 / 16.8 ms in flight. The standard and cinematic production WebGPU checks passed with zero differing pixels in each 2560 × 2560 GPU atlas comparison. Both frozen benchmark files and the three original track, sky and weather files retained their SHA-256 checksums.

## Continuous low-sun flight from Bjorli to Molde

The opt-in evening run uses the existing real-time automatic stick controller, a 3,050 m MSL air start and 70 kt target CAS. It flies the AS 33 Me in the normal cockpit with JSBSim at 120 Hz and rate 1. The test browser reads the local MET Norway MEPS archive for 4 June 2026, starting at 21:42 CEST. No Frost reports or live network weather are used. The flight samples weather at the current aircraft position every 15 seconds. Four regional updates held the preceding grid for roughly 15 seconds while new grid rows loaded. The local weather continued advancing. This run shares the earlier route and start conditions, with fresh aircraft motion and a different cruise speed and cockpit pitch.

### Repeat the test

Use the existing archive at `tmp/weather-cache/2026-06-04.json`. The first command prints a unique run directory. Substitute it for the example argument in the second command. Run the visual inspection after the flight so image readbacks cannot affect frame timing.

```sh
node scripts/bjorli-molde-realtime.mjs --evening
node scripts/m36-route.mjs --m39=evening-realtime --recorded=tmp/bjorli-molde-vMbG8m
```

### Continuous timing

The Apple M5 MacBook Air ran on AC with the lid open, macOS 26.6.2 and Chrome 159.0.8154.113 WebGPU at 1440 × 900. Standard atmosphere and cinematic clouds retained a 720 × 450 reconstruction, 180 × 113 march and 1.00 render scale. The 75.666 km flight took 1,568.79 seconds of simulation and 1,568.65 seconds of measured browser time. The tab stayed visible throughout. It ended airborne within 500 m of Molde Årø at 2,032 m MSL. The sun fell from 5.57° to 4.02°. There were no browser errors or failed terrain loads.

| Interval | Frame intervals | Median ms | p95 ms | p99 ms | Peak ms | Over 25 ms | Over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Entire flight | 93,909 | 16.7 | 16.8 | 16.8 | 150.0 | 199 | 6 |
| First minute | 3,554 | 16.7 | 16.8 | 16.8 | 150.0 | 29 | 3 |
| Rest of flight | 90,355 | 16.7 | 16.8 | 16.8 | 83.3 | 170 | 3 |
| Weather update frames | 104 | 16.7 | 16.7 | 16.8 | 16.8 | 0 | 0 |

The 150, 50 and 50 ms launch stalls occurred within two seconds. The other three came at 24:51, 25:38 and 25:59 (49.9, 50.0 and 83.3 ms). Renderer preparation between transforms and scene rendering took 32.7, 2.8 and 54.6 ms respectively. Terrain imagery was loading during the last two intervals. Those flags do not establish causality. The next useful capture would separate renderer preparation tasks during the final 4 km.

Twenty-one in-flight coast atlas revision checks followed the initial preflight one. The longest packing and submission interval took 15.8 ms. Frame intervals within approximately half a second of these revisions peaked at 33.4 ms. The final revision was about 54 seconds before the next spike above 40 ms. Weather frames used the recorded frame index. Atlas windows use timestamps relative to flight start, so the latter are approximate.

### Visual inspection

The two cloud history resets occurred at 0.37 and 3.40 seconds. All 104 subsequent weather transitions reused history. The timing run logged history every frame and saved camera poses near each change. It captured no images during timing. A separate WebGPU inspection repeated the recorded poses, cloud clock and forecast around each change. Only samples through the last recorded pose are included. The recorder originally collected one further weather field while saving results, which the reader now excludes.

Each transition uses 21 moving views around the update with two 468 × 252 sky regions downsampled by three, clear of the yaw string and inspection toolbar. Six fixed views use eight full-resolution crops each and the existing M39 ripple and temporal metrics. This inspection samples clouds at the normal cockpit angle. The regions differ from the earlier elevated camera checks. Wind integration and temporal sampling phase can change on replay. The captures cannot exclude momentary artifacts between sampled windows.

Across all 104 recorded changes, update-frame luma RMS was 0.435 compared with 0.374 on adjacent frames. In 36 windows the update had the largest difference. The largest update was 0.819 at 05:45, and the largest absolute mean brightness step was 0.434 on the 0–255 scale. Small lighting steps remain measurable. The earlier large flash did not recur in this sample.

The six settled crops measured 0.059 pooled ripple RMS and 0.246 temporal RMS. The strongest horizontal variation was near Molde (0.093), where a dark bank borders the sunlit sky. Visual inspection found soft edges and no obvious repeated horizontal stripes. These are diagnostic observations without a new pass threshold. The M27 and M35 benchmark files and the archived weather grid retained their original checksums.
