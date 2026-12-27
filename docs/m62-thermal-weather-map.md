# M62 · Thermal weather on Takram Vanilla

At Bjorli select **M62 · Takram thermal weather** in Cloud mode, or use
`?location=bjorli&aircraft=as33me&preview=cockpit&cloudMode=thermal-map`.
Flight and Terrain Explorer share the selection. Takram Vanilla remains
the default for a fresh Bjorli profile. Select it again to restore the
original weather texture.

## What changes

The map takes the existing parcel model's condensation position, supply,
amount, top, radius, orientation and shear. It never feeds data back into
the atmosphere or flight dynamics. The wind correction maps the already
advected cap into the same moving coordinates the shader will sample.
This includes the site elevation and the wrapping of the Takram tile.

At each cloud update the CPU adjusts the two low channels of the existing
512 × 512 texture. The first version retained every native peak and
saturated the supply response at 0.42. This gave weak background clouds
and moderately fed caps too much prominence.

The revised map first thins the background around condensate, by up to
38% in the shallow channel and 23% in the deep channel. The influence
extends seven texels beyond the cloud radius, about 1.2 km. It then adds
back native cloud patches, with a gradual supply response from 0.12 to
0.68 and a residual weight of 0.32 for old moisture. These are visual
calibration choices. Each site keeps a stable source patch. The upper part
follows shear as the cap deepens. Each pass takes the strongest contribution
at each texel. A cluster cannot multiply the darkening or erase its active
neighbour. Placement and local coverage change with condensation. The effect
fades from 6.4 to 9 km around the observer and rolls off in clear or
overcast weather. The high channels stay unchanged. No cloud is added for
dry lift, ridge sources without parcel supply or scripted training markers.

The eye, reflection and shadow passes use the same Vanilla shaders,
volumes, lighting, sampling budgets and temporal resolution as before.
The map reuses the existing texture binding. A dirty update uploads
1 MiB at most once per draw, normally about twice a second in flight
or once a second in Explorer. No update is needed in sustained dry air.
A change of cloud mode invalidates history once. Ordinary updates reuse it.

## Real-time flight with the revised map

Run `node scripts/bjorli-molde-realtime.mjs --m62` in an isolated browser.
The same screenshot pilot, instrument inputs, route, air start and weather
described below were used. No accelerated ticks, pauses for screenshots,
injected thermals, engine assistance or altitude resets were used.

The AS 33 Me flew 94.70 km in 2,278.93 simulated seconds and 2,278.70
elapsed seconds. It finished 499.5 m from Molde at 371 m MSL with 362 m
minimum terrain clearance. The final LX9070 status was Terrain conflict.
The test ends on entry into the arrival radius and does not test landing.

The pilot accepted seven targets from 42 cockpit scans. The third and
fifth selections led to two full circles each, gaining 26.4 and 42.4 m.
The others ended at the 22 m loss limit. Across turns the net change was
−41.2 m of altitude and +44.7 m of energy height. The separate accelerated
rehearsal reached Molde with one gain in five attempts. Cloud cues can
still mislead the pilot. In particular, an underside can span several
cores and the projected range depends on an estimate of base height.
The counts are too small to claim an improvement in cockpit success rate.

Chrome 159.0.8154.113 WebGPU recorded 131,078 frame intervals. Median,
p95 and p99 were 16.7, 16.8 and 33.4 ms. Of these, 181 exceeded 40 ms
and 14 exceeded 75 ms. The peak was 249.9 ms in the first reporting
window. The standard adaptive controller used 720 × 450 history for
2,277 samples and 490 × 306 for two. There were six history resets during
27,003 banked frames. Deliberate cockpit scan camera changes are included.
There were no hidden frames, browser errors, failed terrain requests or
LX map gaps. This run includes screenshot and telemetry overhead.

## Earlier accelerated comparison with the first map

Run each with local Chrome WebGPU and the route scenery installed.

```sh
node scripts/bjorli-molde-realtime.mjs --m62 --accelerated
node scripts/bjorli-molde-realtime.mjs --m62 --accelerated --vanilla
```

The AS 33 Me starts airborne at 2,280 m MSL and 68 kt on the strong
preset, 21 June at 14 h local, 8 kt from 140°, 48% cover, 1,750 m base
above the field and 1,250 m depth. The test advances one simulated second
per draw, preserving all 120 JSBSim steps. It holds for cockpit scans.
Omit `--accelerated` for wall clock mode. The runs below were accelerated.

The pilot selects lift targets from cockpit PNGs with the lift guide off.
It estimates distance and drift from the configured base and wind, uses
instruments and waypoints to steer and checks terrain to veto a diversion.
It has no access to parcel positions, map bytes or the simulated lift field.
The pilot ends an unproductive turn at about 22 m lost. Turn gains exclude
the approach. Energy height includes the change in airspeed.

| Measure | Vanilla | M62 |
| --- | ---: | ---: |
| Distance flown | 98.41 km | 95.79 km |
| Simulated duration | 38 min 59 s | 38 min 38 s |
| Scans / terrain vetoes | 48 / 1 | 43 / 0 |
| Positive altitude changes / attempts | 1 / 7 | 2 / 6 |
| Sum of turn altitude changes | −82.2 m | −23.9 m |
| Sum of turn energy height changes | +4.5 m | +44.6 m |
| Minimum clearance | 798 m | 179 m |
| Arrival altitude MSL | 921 m | 183 m |

Both runs stopped inside 500 m of Molde, with a final LX terrain conflict
indication. Neither landed. M62 gained 41.3 m and 22.9 m on the two
completed pairs of circles and lost about 22 m on each of four short
attempts. The tracks diverged and Vanilla finished much higher. One pair of
flights cannot establish a reliable advantage. Existing background clouds
can be unrelated to local lift, cloud can persist after lift decays and
the native density field can erode even a well supplied cap.

## Checks and initial performance measurements

```sh
node --test tests/m62-thermal-weather-map.test.mjs tests/babylon-sky.test.mjs tests/m50-thermal-crowns.test.mjs
npm run build
node scripts/m36-route.mjs --m62=control --timing
node scripts/m36-route.mjs --m62=final --timing
```

The timing commands use the archived M42 route in
`tmp/m42/finish/route-06-11-2300/` from
`node scripts/m31-cross-country.mjs --circle --msl=2300 --m42`.
Keep the reports under ignored local storage. Save the first pair before
repeating the commands in reverse order. Each label reuses its directory.

The initial independent corridor test sampled parcel output every 30 simulated
seconds. At the projected cap the mean increase in the first weather
channel was 152.8 byte levels for supply above 0.4 (1,540 samples) and
60.3 for supply below 0.2 (121 samples). A thermal sample before and after
each map update was identical. This checks the map input. It does not
measure how often the pilot can identify lift from rendered pixels.

Chrome 159.0.8154.113 headless WebGPU on Apple M5, AC power, lid open,
1440 × 900, standard atmosphere and cinematic clouds. The separate 80.3 km
cockpit replay advanced one second of route per frame with 2,396 poses
and 160 weather fields. It exercised 2,390 map uploads per M62 run, much
more frequently per wall second than normal flight. Both modes used
the Vanilla shader, 720 × 450 history and 180 × 113 march. Each run
finished with zero browser errors and terrain failures.

| Run order | Median ms | p95 ms | p99 ms | Peak ms | Frames over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vanilla first | 16.7 | 33.3 | 33.4 | 66.7 | 11 |
| M62 second | 16.7 | 33.3 | 33.4 | 66.7 | 18 |
| M62 first on repeat | 16.7 | 33.4 | 50.0 | 100.0 | 44 |
| Vanilla second on repeat | 16.7 | 33.4 | 50.1 | 133.3 | 99 |

Median and p95 matched within each pair. Slow frames varied considerably
in both modes. These measurements cannot establish zero overhead.

Reviewed five fixed Bjorli chase views against Vanilla and rotated the
Explorer camera before switching M62 to Vanilla and back. The southwest
bank was more developed with M62 and the northern sky barely changed.
All 284 targeted Node tests passed and the production bundle built.
Hashes matched for the 22 atmosphere files and frozen M27 and M35 manifests.

## Revised map verification

The corridor test now uses the renderer's signed wind offset for 4 m/s
from 140°. The original offline diagnostic translated the sampling grid in
the opposite direction. This correction only affects the test. The flight
uses the renderer's integrated wind directly. Re-evaluating the first
map with the corrected drift yielded mean increases of 157.2 and 67.4
levels for fed and weak caps. The revised map yielded 144.9 and 23.6.

For a separate check, take local maxima of at least 220 out of 255 in
the shallow channel within 3.8 km of the observer. Project each peak to
100 m below base using the preset wind and 3 m/s assumed ascent. Query
the existing thermal model without advancing it. This uses an 80-sample
corridor at 30-second spacing. Samples from the same cloud may recur.
The observer is independent of the cockpit controller.

| Weather map | Peaks over 1 m/s thermal lift | Fraction |
| --- | ---: | ---: |
| Vanilla | 79 of 266 | 29.7% |
| Opening M62 with corrected test wind | 710 of 1,595 | 44.5% |
| Revised M62 | 477 of 965 | 49.4% |

The revision removed more false peaks than useful ones. It improved the
fraction of promising peaks while reducing their absolute number. The test
does not simulate occlusion, native shape erosion, pilot recognition or
the time to reach the cloud. Never interpret these numbers as a predicted
probability of a successful climb.

Repeated the 80.3 km archived replay in both orders on the same M5 with
AC power and lid open. All four runs used the Vanilla shader, standard
atmosphere, cinematic quality, 1440 × 900 WebGPU and 160 weather fields.
The two M62 runs each submitted 2,390 updates to the native weather map.

| Order | Median ms | p95 ms | p99 ms | Peak ms | Frames over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vanilla first | 16.8 | 50.0 | 66.6 | 166.7 | 152 |
| M62 second | 33.2 | 50.0 | 66.6 | 116.7 | 163 |
| M62 first on repeat | 16.8 | 50.0 | 66.7 | 116.7 | 162 |
| Vanilla second on repeat | 33.2 | 50.0 | 66.7 | 116.7 | 206 |

Both modes crossed the median refresh boundary when run second. Over the
two runs M62 had 2,393 frames over 25 ms and Vanilla had 2,406. This
stress replay did not establish a consistent slowdown or speedup.

For an eight-second wall-clock replay spanning a weather update use
`node scripts/m36-route.mjs --m62=final --window=1829` and then
`node scripts/m36-route.mjs --m62=control --window=1829`. Both runs
measured 16.7 ms median, 33.4 ms p95 and eight frames over 40 ms.
M62 recorded 419 frames with a 50.1 ms maximum. Vanilla recorded 393
with a 66.6 ms maximum. The window is short and cannot guarantee
performance parity across devices or a full flight.

Verified five fixed WebGPU exterior views, the seven accepted cockpit
images, arrival and the Explorer switch back to Vanilla. Coverage differed
most toward the southwest. The lighting and silhouettes retained the
Vanilla rendering style. The revised checks passed all 285 targeted Node
tests and the production build. The 22 atmosphere files and both frozen
benchmark manifests retained their recorded hashes.

## Follow-up on the two climbs in seven attempts

Use `node scripts/m62-cue-audit.mjs tmp/bjorli-molde-<run>` on a finished
strong afternoon run. The audit replays the parcel model along the one-second
track. Cap and core distances refer to the nearest qualifying source and
cannot prove which cloud produced a particular pixel. Lift estimates at
the projected fix are counterfactual. Older runs have only reconstructed
air. New M62 runs also log the game's existing thermal and total vertical
air samples after steering. The pilot cannot read that series.

All five old losses hit the 22 m cut-off within 7–13 seconds, before a
quarter circle. The first and fourth targets projected into estimated
sink. On attempts two, six and seven the path stayed about 145–149 m
from the fix. Reconstructed thermal lift at the fix was 1.03, 1.60 and
1.24 m/s versus 0.72, 0.14 and 0.23 m/s averaged on those paths.
Some altitude went into airspeed. None of those five turns gained energy.

### Changes to the optional map

The new patch selection prefers native peaks of at least 235 with no
higher value in the surrounding 7 × 7 texels. If a channel lacks such a
peak, the original local maxima remain available. The outer patch blend
falls by up to 22% of its original weight to reduce secondary peaks.
The renderer still uses the original Takram volumes, shaders, upper
channels, native map size and update schedule. The placement and coverage
of low clouds change. The default Vanilla mode is untouched.

The offline test samples 80 corridor positions. It keeps the original
3 m/s projection for a matched comparison and offsets the two deeper
checks by 17 seconds. Counts are peaks over 1 m/s divided by strong peaks.

| Distance below base | Previous M62 | New M62 |
| --- | ---: | ---: |
| 100 m | 477/965 (49.4%) | 522/767 (68.1%) |
| 250 m | 441/936 (47.1%) | 432/751 (57.5%) |
| 500 m | 388/936 (41.5%) | 362/751 (48.2%) |

More of the peaks were useful at each height. At the two deeper levels
some useful peaks were lost as well. These counts describe the weather
texture, before erosion, overlap, perspective and flight dynamics.

### Cockpit validation

The test pilot changes are confined to the flight harness. Use
`--m62 --original-entry` to fly the previous pilot on the new map.
The updated pilot projects the chosen underside upwind by the height gap
times briefing wind speed divided by an estimated rise speed of
2.1 + 0.0005 × gap in metres, in m/s. A 0.11 radian correction approximates
wind veer on this preset. This fit is specific to these conditions. At
600 m below base the old estimate was about 823 m against a median along-wind
offset near 1,110 m in an offline sample of well-fed caps. The pilot now
requires at least 350 m of approach after correction. It aims 50 m to
one side instead of 150 m.

Accelerated rehearsals with the new map gave zero climbs in five with
the original entry, zero in five with the tighter entry alone and one in
six with the revised drift estimate. The Mac slept during an initial
wall-clock attempt. That interrupted flight is excluded.

The first complete real-time run used the new projection and allowed
an earlier turn within 330 m if energy height was increasing. At 68 kt
cruise and circling demand it flew 92.51 km in 2,225.3 simulated and
2,227.0 wall seconds. It arrived 499 m from Molde at 343 m MSL.
There were 47 scans. Gains were −22.0, −22.0, +29.1 and −12.5 m.
Mean measured thermal velocities in the turns were +0.87, −3.50,
+1.73 and +1.00 m/s. Only one turn gained altitude and energy.
The first approach crossed 2.7 m/s before rolling in. The fourth
passed within 44 m of the selected fix but repeatedly left the lift.
The second entered sustained sink despite projecting near a fed cap.

Chrome 159.0.8154.113 on the M5, AC, lid closed, 1440 × 900 WebGPU,
standard atmosphere, recorded 117,818 intervals at 16.7 ms median,
33.3 ms p95 and 33.4 ms p99. There were 116 over 40 ms and three over
75 ms. All history samples were 720 × 450. The previous lid-open run
had a lower p95. The flights differ in route, maneuvers and system state.

### Tighter turns in the final test pilot

Cloud selection remains screenshot-only with the lift guide off.
After committing, the pilot reduces the speed demand to 57 kt within
900 m, returning to 68 kt on exit. It measures changes in energy height
every two seconds using only altitude and true airspeed. Above +0.65 m/s
it may roll in within 550 m, otherwise within 140 m. It adjusts bank by
at most 0.15 rad toward positions where it gained energy. The terrain
veto checks 900 m either side of the fix to cover the earlier roll-in.
The 22 m loss limit and two-circle target are unchanged. These steering
changes affect only the browser test and do not alter player controls.
The accelerated rehearsal yielded one climb in five attempts.

The final 1× AS 33 Me flight covered 86.30 km in 2,065.2 simulated
seconds, 2,065.1 browser seconds and 2,068.0 wall seconds. It ended
499.7 m from Molde at 704 m MSL. Out of 55 cockpit scans, three led
to turns and one other candidate failed the terrain veto.

| Scan time | Mean thermal velocity in turn | Circles | Height change | Energy height change |
| --- | ---: | ---: | ---: | ---: |
| 587 s | +1.52 m/s | 2.00 | +10.8 m | +25.3 m |
| 870 s | −2.12 m/s | 0.07 | −22.0 m | −18.1 m |
| 1,235 s | +0.22 m/s | 0.34 | −22.0 m | −12.2 m |

The second projection was about 1.38 km from the nearest reconstructed
fed cap. The third correction was 1.74 km upwind and still put the
fix about 320 m from a reconstructed core. A single view cannot resolve
the depth of overlapping bases or the variation in individual plumes.
Across the two completed runs, two of seven turns gained both height
and energy. This matches the old count. Different sampled views, flight
paths and pilots preclude attributing a cockpit improvement to the map.

Both crossings used 120 Hz JSBSim without time compression, with zero
hidden frames, page errors, failed terrain loads or LX9070 map gaps.
Both ended with LX9070 reporting Terrain conflict. Neither tested a
landing. The second flight logged 110,849 frame intervals, 16.7 ms
median, 33.3 ms p95 and 33.4 ms p99, with 90 above 40 ms and four above
75 ms. History was 720 × 450 throughout. Six history resets occurred
during 11,423 banked frames.

Reproduce with `node scripts/bjorli-molde-realtime.mjs --m62` then
run the offline audit on the printed folder. The first completed run
was an intermediate pilot revision. The last run used the current code.

### Matched rendering checks

With one Chrome WebGPU page at a time, the eight-second update window
at 1,829 s measured 16.7 ms median and 33.4 ms p95 for both modes.
Vanilla recorded 12 of 377 frames over 40 ms and M62 recorded 9 of 397.
The separate accelerated 80.3 km replay used 2,396 poses and 160 weather
fields. Both modes measured 16.7 ms median, 33.4 ms p95, 50 ms p99
and a 100 ms maximum. M62 recorded 33 frames over 40 ms versus 47 for
Vanilla. Both used the Vanilla shader with zero errors. M62 recorded
2,390 map uploads in this stress replay. The results show no measured
penalty in these comparisons. They do not establish equivalent timing
on all hardware.

Reproduce the window with `node scripts/m36-route.mjs --m62=control --window=1829`
followed by the same command with `--m62=final`. For the accelerated
comparison, replace the window argument with `--timing` and run final
first. Reviewed five matched exterior views, the cockpit scans and
arrival images, and switched between M62 and Vanilla in Explorer.
Low cloud placement differs visibly, including near the sun. Appearance
still uses the same Vanilla density and lighting model.

The 291 targeted tests and Vite production build passed. For the smallest
focused suite run `node --test tests/m51-cockpit-pilot.test.mjs tests/m62-thermal-weather-map.test.mjs`.
All 22 atmosphere files and the frozen M27 and M35 manifests matched
their recorded hashes.

## Distinguishing growing and dissipating clouds

M62 now computes the difference between incoming parcel supply and stored
condensate. The visual map removes the regional low-cover multiplier from
the amount for this comparison. The difference approximates the sign of
the parcel model's moisture tendency. It is neither a new physics state
nor a direct measurement of lift at flight level.

Previously the shallow and deep patches shared a single supply response.
A growing cloud now develops a more connected lower shelf, with the upper
layer still limited by actual cloud depth. With falling supply, the base
weakens first. More of the coincident background fades near that base.
Moisture aloft retains the original sheared patch and thins as the supply
and stored water fall. Both responses use interpolated parcel values
without a frame history or a discrete stage switch. The weights are visual
calibration choices. Patch placement, shader code, noise volumes, lighting,
update rate, resolution and thermal physics remain unchanged. Low cloud
coverage can differ. Vanilla mode still uses the original weather texture.

Run `node --test tests/m62-thermal-weather-map.test.mjs` for the channel,
supply sweep, overlap, coverage, restoration and corridor tests. Offline
peak counts over 1 m/s were 518/761, 429/748 and 358/748 at 100, 250 and
500 m below base. These fractions are close to the preceding map.
In a separate paired check of 80 corridor positions with 8 kt wind,
200 caps with supply more than 0.04 below stored water had a mean
shallow-channel value of 119.3 instead of 140.8. The deep-channel mean
rose from 113.2 to 131.1. These are weather texture bytes, not luminance.

The controlled WebGPU check held one 915 m radius cloud at 1,550 m
above the field, with stored water 0.55 and top 3,400 m. Only supply
varied across 0.74, 0.55, 0.37 and 0.06. The first two views retained
a connected base. The latter two lost the lower shelf, then most of
the upper mass. This isolates the cue and does not reproduce the time
taken to evaporate. Five exterior view pairs and the Terrain Explorer
mode switch also used the Vanilla shader. Overlapping bases can still
be difficult to read.

### Continuous Bjorli to Molde check

Run `node scripts/bjorli-molde-realtime.mjs --m62` and pass its
output directory to `node scripts/m62-cue-audit.mjs`. The unchanged
pilot selected clouds from rendered cockpit images with the lift guide
off. Terrain could veto an approach. After a selection, altitude and
airspeed informed the turn. Logged air samples were used only for analysis.

The AS 33 Me flew 88.16 km in 2,118.93 simulated seconds and 2,120.25
wall seconds. It made 51 scans, with one terrain veto and four attempts.

| Scan time | Mean thermal velocity during turn | Circles | Altitude | Energy height |
| --- | ---: | ---: | ---: | ---: |
| 588 s | +1.55 m/s | 2.00 | +11.9 m | +26.2 m |
| 870 s | −2.14 m/s | 0.07 | −22.0 m | −18.1 m |
| 1,234 s | −0.25 m/s | 0.19 | −22.0 m | −12.3 m |
| 1,410 s | +1.61 m/s | 2.00 | +13.8 m | +28.8 m |

Two climbs in four attempts compared with one in three for the previous
map with this pilot. The counts are too small to establish a better hit
rate. Net altitude across turns was −18.4 m and net energy height was
+24.5 m. The two unsuccessful approaches passed within 42 m of the
estimated fixes. The nearest reconstructed strong cores were about
1,470 m and 495 m from those fixes. A single view can still give a
misleading range or wind correction.

The flight entered the 500 m arrival radius at 568 m MSL. The LX9070
displayed Terrain conflict. No landing was attempted. All 2,120 map
samples had solutions without gaps. There were no hidden frames, failed
terrain loads or browser errors. On the Apple M5 with AC and lid open,
Chrome 159.0.8154.113 WebGPU at 1440 × 900, standard atmosphere and
720 × 450 history, 126,226 intervals measured 16.7 ms median, 16.8 ms
p95 and 16.8 ms p99. There were 36 over 40 ms, four over 75 ms and a
133.4 ms maximum. Five history resets occurred during 16,171 banked frames.

The isolated 80.3 km stress replay used `node scripts/m36-route.mjs --m62=final --timing`
followed by `--m62=control --timing`. Both measured 16.7 ms median,
66.6 ms p99 and approximately 50 ms p95. M62 recorded 135 intervals over
40 ms versus 149 for Vanilla. Both used the Vanilla shader. M62 recorded
2,390 uploads. The separate eight-second `--window=1829` check measured
16.7 ms median for both modes in both orders. With Vanilla first, p95
was 16.8 ms for Vanilla and 33.3 ms for M62. Reversing order gave 33.3 ms
for M62 and 33.4 ms for Vanilla. There was no consistent slowdown in
these samples. Timing parity on other devices is unverified.

All 294 targeted tests and the Vite build passed. The 22 atmosphere files
and both frozen benchmark manifests retained their recorded hashes.

## Three 1× crossings with a tilt correction

The first low channel now follows the feeder by 3.5% of the horizontal
distance from the condensation point back toward the ground source.
The correction is bounded by 14% of the cap radius and half a texel
(about 88 m). A coincident or absent source gives no shift. The second
low channel retains its original shear. Bilinear sampling of a sharp
native peak between texels can leave four weak neighbours. A compact
quadratic weight restores the centre of the lower patch before applying
the existing water, supply, distance and decay weights. These are rendering
approximations. No air samples, aircraft position relative to a target,
or pilot choices are used to decide where a given patch is strongest.
The native mode, volume textures, shaders, lighting, map dimensions and
upload schedule are unchanged. The thermal mode intentionally changes
the placement and local density of some cloud bases.

### Map checks

Run `node --test tests/m62-thermal-weather-map.test.mjs`. The original
4 m/s wind and 3 m/s ascent diagnostic measured 526/756, 478/743 and
379/743 peaks over 1 m/s at 100, 250 and 500 m below base. Before this
change the counts were 518/761, 429/748 and 358/748.

A separate diagnostic samples the same corridor every 30 seconds from
11 s through 2,381 s, at 8 kt from 140° and three cover settings. It projects
each local low-channel maximum of at least 220 within 3.8 km using the
cockpit pilot's briefing estimate (rise speed 2.1 + 0.0005 × gap in metres,
wind direction plus 0.11 radians). The table pools the three settings.
The numerator counts samples with more than 1 m/s of simulated thermal
lift. Peaks on successive scans can be correlated. A texture peak
need not be visible through the canopy or support a climb.

| Below base | Previous map, 2,219 peaks | Revised map, 2,191 peaks |
| ---: | ---: | ---: |
| 250 m | 1,385 (62.4%) | 1,414 (64.5%) |
| 500 m | 1,202 (54.2%) | 1,234 (56.3%) |
| 750 m | 979 (44.1%) | 1,035 (47.2%) |
| 1,000 m | 655 (29.5%) | 756 (34.5%) |
| 1,250 m | 348 (15.7%) | 402 (18.3%) |

### Real-time cockpit results

Run these sequentially with a single rendering window. Audit each
completed output directory using `node scripts/m62-cue-audit.mjs <directory>`.

```sh
node scripts/bjorli-molde-realtime.mjs --m62 --cover=48
node scripts/bjorli-molde-realtime.mjs --m62 --cover=44
node scripts/bjorli-molde-realtime.mjs --m62 --cover=52
```

The AS 33 Me started airborne at 2,280 m MSL and 68 kt, with strong
afternoon weather on 21 June, wind 8 kt from 140°, base 1,750 m above
Bjorli and cloud depth 1,250 m. The test varied low cover, keeping the
pilot and steering code fixed. Only cockpit pixels, camera geometry,
aircraft position, the briefing wind and preset base informed selection.
Terrain could veto a diversion. Once committed, the pilot used airspeed
and altitude to adjust the orbit. The measured thermal velocity was
logged separately after steering. The lift guide was off.

| Cover | Distance | Sim / wall seconds | Scans / vetoes | Turns averaging >1 m/s thermal | Net climbs | Summed altitude / energy height across turns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 48% | 87.93 km | 2,120.53 / 2,121.16 | 48 / 1 | 2/3 | 1/3 | −23.6 / +7.9 m |
| 44% | 87.76 km | 2,115.64 / 2,117.35 | 48 / 1 | 2/3 | 1/3 | −25.1 / +5.9 m |
| 52% | 96.34 km | 2,333.76 / 2,333.08 | 46 / 1 | 3/7 | 3/7 | −40.8 / +35.0 m |

All 13 accepted selections led to turns. Five gained both altitude and
energy height. At 48% the first climb improved from +11.9 to +18.3 m,
but only one of three attempts climbed compared with two of four on the
previous map. There is no demonstrated increase in cockpit climb rate.
These runs share the same day and air mass. The same false cue at
868–870 s produced −2.21, −2.38 and −2.20 m/s mean thermal velocity.
The glider passed within 43 m of each chosen fix, about 1.45–1.48 km
from the nearest reconstructed strong core. The sampled air is measured
in game. The core distances are offline estimates. Another two attempts
averaged +1.04 and +1.01 m/s yet lost altitude through the turns.

Each run entered the 500 m Molde radius at 375, 383 and 794 m MSL
respectively. The LX9070 reported Terrain conflict at each finish.
There was no landing test. There were no hidden frames, browser errors,
terrain load failures or missing map solutions on the three crossings.
Two other runs interrupted by system sleep were excluded and restarted
from Bjorli. The M62 runner now compares the wall and browser clocks
on every poll and stops on a five-second divergence or page reload.

Chrome 159.0.8154.113 WebGPU on Apple M5, 1440 × 900, AC power, lid open.
Median and p95 were 16.7 and 16.8 ms on all three flights. In table order
p99 was 33.3, 16.8 and 16.8 ms. There were 57, 23 and 32 intervals over
40 ms in 124,655, 126,458 and 139,357 frames, with maxima of 133.3, 133.3
and 183.3 ms. Screenshot capture is included in the cockpit runs.

### Isolated timing and visual checks

Run `node scripts/m36-route.mjs --m62=control --window=1829` followed
by the same command with `--m62=final`. The short 476-frame window
measured 16.7 ms median in both modes. Vanilla had a 16.7 ms p95 and
33.4 ms maximum. M62 had a 16.8 ms p95 and 49.9 ms maximum.

Run `node scripts/m36-route.mjs --m62=final --timing` and then
`node scripts/m36-route.mjs --m62=control --timing`. The 80.3 km stress
replay used 2,396 poses and 160 weather fields. Both modes reported
the Vanilla shader and 16.7 / 33.4 / 50.0 ms median / p95 / p99.
M62 had 39 intervals over 40 ms and a 116.7 ms maximum, versus 54
and 100 ms for Vanilla. M62 logged 2,390 uploads in this replay. These
comparisons cover one device and do not rule out individual stalls.

Checked the cockpit selections, arrival views, Terrain Explorer mode
switch, four controlled moisture states and five paired chase views
through Vite. The lower shelf is easier to see under a fed cap. Some
oblique views still present two stacked bases. A separate accelerated
experiment thinning unsupported deeper moisture gave one climb in four
attempts in both configurations. That change was discarded and those
runs are excluded from timing and flight totals.

All 297 targeted tests passed and the Vite production build succeeded.
The 22 atmosphere files and frozen M27 and M35 manifests matched their
recorded SHA-256 values.

## Separating active bases from higher cloud

The M62 map now reserves the densest part of **both** low weather
channels for the thermal model's condensation patches. A native peak
in the deeper green channel could produce a second convincing base
even over a hole in the red channel. Around wet thermal sites the new
maximum background reductions are 50–62% for red (depending on drying)
and 52% for green. The transition reaches full influence closer to the
outer edge of the same footprint. The second pass restores actual
feeder and sheared crown patches by maximum, independently of source
order. A second real feeder can still appear alongside the first.
These weights are visual calibration parameters. Supply, cloud water,
wind, terrain heating and lift calculations are unchanged.

### Matching height references

Flight altitude is local height above the airport datum. Takram measures
radial height. For a flat flight position (x, z), the shell needs an
offset of (x² + z²) / (sqrt(r² + x² + z²) + r), where r is 6,360,000 m
plus the cloud base MSL. For the 1,750 m preset above Bjorli this is
zero at the origin, 83 m near the previous false cue and 456 m at the
Molde goal. M62 applies this to the low shell and the shared shadow
bounds. Vanilla keeps its original heights and weather texture. The
camera, water reflection and cloud shadows retain the same shaders.

A uniform preset matches the physical base overhead. The original
spherical layer still slopes away from the observer, leaving about
36 m difference 3 km farther downrange near Molde. For live fronts
the GPU copy uses corrections at each fixed 25 km forecast node.
Linear interpolation within the grid can leave about 25 m of vertical
error. The weather model continues to read unmodified forecast heights.
Live fronts were checked with a fixture, not a live forecast flight.

### Cockpit and matched-view checks

Run `node scripts/bjorli-molde-realtime.mjs --m62 --cover=48` and
`node scripts/m62-cue-audit.mjs <output directory>`. The same AS 33 Me
air start, 21 June strong afternoon weather, planned route, 8 kt wind
and screenshot pilot as the earlier 48% run were used. No guide, air
samples or cloud-map data informed the selection. Terrain vetoed two
of four choices in 58 scans. Altitude and airspeed informed steering
after commitment. The run used 120 Hz physics at 1×, with no resets.

| Scan | Mean thermal velocity in turn | Circles | Altitude | Energy height |
| ---: | ---: | ---: | ---: | ---: |
| 587 s | +2.01 m/s | 2.00 | +38.8 m | +50.6 m |
| 772 s | −2.40 m/s | 0.07 | −22.0 m | −18.9 m |

Across both attempts the net changes were +16.7 m and +31.8 m of energy
height. The earlier 48% flight gained on one of three attempts and
lost 23.6 m across its turns. A single new run with two attempts cannot
demonstrate a success rate. The second approach passed within 28 m of
the selected fix. The offline reconstruction placed the nearest strong
core about 520 m from the fix. The −2.40 m/s value came from the
simulator's air log. The core distance is an estimate.

The changed route did not reproduce the earlier 870 s view. A separate
controlled Vite comparison used the three earlier scan poses and
reconstructed parcel histories from that flight's one-second track.
Each pair used the same wind clock, pose, sun, cover and parcel inputs
in the previous and revised renderers. At 870 s the unchanged screenshot
selector chose the old overlapping shelf and declined the revised view.
The higher cloud was still visible. Both versions produced selections
at 588 and 1,240 s. This is a display comparison only. It cannot establish
which air the aircraft would have reached. Rising air may be dry, old
clouds may outlast a thermal, and wind can displace a core with height.

The real-time crossing covered 85.845 km in 2,060.92 simulated and
2,063.61 wall seconds. It entered the 500 m arrival radius at 566 m
MSL. The LX9070 showed Terrain conflict. No landing was tested.
All 2,062 navigation samples had solutions, with no gaps, hidden frames,
browser errors or failed terrain loads. The separate accelerated smoke
run is excluded from all real-time counts and timings.

On Apple M5, AC power and lid open, Chrome 159.0.8154.113 WebGPU at
1440 × 900 with 720 × 450 cloud history, 123,190 frame intervals
measured 16.7 / 16.8 / 16.8 ms median / p95 / p99. Fourteen intervals
exceeded 40 ms and one exceeded 75 ms, with a maximum of 116.6 ms.

### Isolated checks for this revision

The 80.3 km stress replay with 2,396 poses and 160 weather fields used
`node scripts/m36-route.mjs --m62=final --timing` and then
`node scripts/m36-route.mjs --m62=control --timing`. Both reported
Vanilla, no errors, 16.7 / 33.4 / 50.0 ms median / p95 / p99 and
an 83.3 ms maximum. M62 logged 34 intervals over 40 ms and 2,390
map uploads. Vanilla had 56 such intervals and zero map uploads.

For the separate eight-second probe substitute `--window=1829` for
`--timing`. All medians were 16.7 ms. With Vanilla first, p95 measured
16.8 ms for Vanilla and 33.3 ms for M62, with four and six intervals
over 40 ms respectively. In reverse order both measured 16.8 ms p95,
with zero intervals over 40 ms for M62 and one for Vanilla. The short
slowdown did not repeat. This is one device and a small timing sample.

The WebGPU checks included the three matched pairs, the two 48% runs'
cockpit scans and arrivals, Terrain Explorer mode switching and the
controlled growing, steady, fading and spent cloud views. The focused
Node suite passed 315 tests with no skips. Recheck the height,
overlap and mode restoration cases with
`node --test tests/babylon-sky.test.mjs tests/m62-thermal-weather-map.test.mjs tests/m31-live-weather.test.mjs`.
The production build passed. The recorded hashes of both frozen
benchmark manifests and 22 atmosphere files matched.

## M62 · Tilt and feeder width

### Reconstructing the earlier miss

Run `node scripts/m62-cue-audit.mjs tmp/bjorli-molde-Faoug3` locally
or substitute the output directory of a completed strong afternoon run.
The second table follows a single candidate by site ID from cloud to
turn. It uses the nearest cap with supply above 0.4 only if the estimated
base falls within its radius. Blank entries mean the reconstruction
couldn't associate the image with a candidate or find its parcel slice.
The closest strong core in the first table can belong to a different
site. A screenshot cannot identify a parcel unambiguously.

At 772 s the pilot's projected base lay 226 m east and 211 m north
of the candidate cap. Its estimate of the upwind displacement was
1,081 m. The reconstructed column shifted 1,432 m between the cap
and the scan altitude, another 227 m west and 270 m north of error
in the estimate. The east-west errors nearly cancelled. At turn entry
the fix lay 32 m west and 519 m north of that site's core, whose
modelled radius was 107 m. The aircraft reached within 28 m of the fix.
The simulator logged mean thermal air of −2.40 m/s on the attempted turn.
The +1.46 m/s at the reconstructed core is an estimate from the one-second
track. Neither this calculation nor the air log is available to the pilot.

### Rendering change

In Takram thermal weather mode, both flight and Explorer now read one
additional non-evolving cross section per existing weather update. Its
height is 450 m below the configured cloud layer, independent of pilot
altitude. Match the rising air to each cap by ground trigger ID. The
weight fades from 2.6 to 3.8 km from the ground trigger, inside the
three-cell search, and falls off near terrain, when supply stops or
when a local condensation height makes the slice unrepresentative.
Elsewhere the previous bounded ground-to-cap estimate still applies.

The low channel follows the observed direction of tilt over the last
20–60 m of effective rise. The shift is limited to 190 m and 32% of
the cloud radius. Weak or missing updrafts can reduce low moisture by
up to 35%. Sustained updrafts can increase it by up to 8%, with a
clamp before writing the byte texture. The revised shelf concentrates
that moisture within 2.5 plume radii where resolution allows, with a
2.3 texel minimum for narrowing. The crown retains its own water,
extent and shear. No new shader, draw, texture or upload cadence.
These distances and weights are visual approximations. Plume strength
does not include every surrounding source of vertical motion.

### Diagnostic comparisons

`node --test tests/m62-thermal-weather-map.test.mjs` exercises wind
reversal, saturation, width, source identity, fade at the search limit
and paired future weather samples with and without the extra read.
The existing multi-height test uses a fixed route, three cover settings
and the same wind estimate throughout. Counts below are low-channel
peaks with projected thermal air above 1 m/s. They measure the map
before ray marching and are independent of the cockpit choices.

| Below base | Earlier, out of 2,186 | Revised, out of 2,226 |
|---|---:|---:|
| 250 m | 1,414 | 1,458 |
| 500 m | 1,234 | 1,298 |
| 750 m | 1,035 | 1,077 |
| 1,000 m | 756 | 792 |
| 1,250 m | 401 | 425 |

### Real-time checks

Both tests used `caffeinate -is node scripts/bjorli-molde-realtime.mjs --m62 --cover=48`
with the same AS 33 Me air start, 8 kt from 140°, 48% low cover,
strong afternoon preset, guide off and unchanged visual controller.
The controller selects from cockpit pixels, camera geometry and the
briefing. Terrain can veto a diversion. Altitude and speed changes
can guide centring after commitment. Track and air analyses are offline.
A climb requires both altitude and energy height gain during the turn.
A separate accelerated check is excluded.

The first revision adjusted tilt and moisture without narrowing the
shelf. It covered 92.03 km in 2,214.73 simulator seconds and 2,215.44
wall seconds. The choice at 772 s changed and terrain vetoed it.
Two of six attempts gained height (+40.5 and +5.0 m). Four reached
the loss limit, for −42.6 m altitude and +19.6 m energy height over
all attempts. On those four misses the base estimate was 607–780 m
from the candidate, larger than the reconstructed wind errors. This
prompted the separate shelf width change. The first flight had 44 scans,
two vetoes and 132,555 intervals at 16.7 / 16.8 / 16.8 ms median / p95 /
p99. Fifteen exceeded 40 ms and one exceeded 75 ms (150.1 ms maximum).

With both changes the glider flew 91.86 km in 2,217.19 simulated
seconds and 2,218.65 wall seconds. There were 46 cockpit scans, four
terrain vetoes and five attempted climbs. Use
`node scripts/m62-cue-audit.mjs tmp/bjorli-molde-ZG8ChT` to reproduce
the local post-flight table. The first revision is in
`tmp/bjorli-molde-dMW5tk`. The screenshots and tracks are local only.

| Scan (s) | Mean logged thermal (m/s) | Height (m) | Energy height (m) |
|---:|---:|---:|---:|
| 193 | +1.81 | +29.1 | +37.4 |
| 389 | +0.68 | −22.0 | −12.5 |
| 531 | +1.80 | +29.5 | +38.7 |
| 722 | −2.65 | −22.0 | −18.5 |
| 1,019 | +0.75 | −22.0 | −12.8 |

Four attempts encountered mean positive thermal air, two sustained a
climb. Totals from unrounded turns were −7.4 m in height and +32.3 m
in energy height. At 389 s the estimated entry was 248 m from a
candidate with a 168 m core radius. At 722 and 1,019 s there was no
strong cap within its own footprint of the estimated base. A visible
edge alone gives a poor range estimate in some overlapping views.
The 531 s climb also shows why associating a photo with the nearest
cap is uncertain. Its reconstructed core did not explain the measured
lift. In a separate fixed-pose WebGPU comparison the 772 s choice
moved to a more distant base. The final route had already diverged
and did not repeat that approach. These small samples cannot establish
an improved climb rate.

Both flights entered the 500 m arrival circle without hidden frames,
terrain load failures or browser errors. All 2,216 and 2,219 LX9070
samples respectively had solutions without gaps. Arrival heights
were 443 and 293 m MSL. Both displayed Terrain conflict. Neither
test attempted a landing.

### Performance and verification

Apple M5 MacBook Air on AC, open lid, Chrome 159.0.8154.113, WebGPU
1440 × 900, standard 720 × 450 history and 180 × 113 march. The final
flight logged 131,339 intervals at 16.7 / 16.8 / 33.3 ms median /
p95 / p99 with 51 over 40 ms, seven over 75 ms and a 200 ms maximum.
The earlier route and first revision had 16.8 ms p99. The routes and
times spent over terrain differ.

After both flights, clamshell sleep interrupted an initial set of
replays. Discarded those runs and repeated the checks on AC with
the lid open. The isolated 80.3 km cockpit stress replay used
`node scripts/m36-route.mjs --m62=final --timing` and
`--m62=control --timing` for stock Vanilla. The local comparison harness
substituted saved pre-change game and map modules in the Vite transform
for the earlier runs and redirected output. Each run used 2,396 poses
and 160 archived fields with no reported errors. Each M62 run used
2,390 uploads, stock Vanilla zero.

| Replay in order | Median / p95 / p99 (ms) | Over 40 ms | Maximum (ms) |
|---|---|---:|---:|
| Earlier 1 | 16.7 / 33.4 / 50.0 | 39 | 83.4 |
| Revised 1 | 16.7 / 33.4 / 50.1 | 65 | 100.0 |
| Revised 2 | 16.7 / 33.4 / 50.1 | 81 | 166.6 |
| Earlier 2 | 16.7 / 33.4 / 50.1 | 97 | 116.6 |
| Vanilla | 16.7 / 49.9 / 66.6 | 124 | 116.6 |

A separate Node CPU comparison alternated the order of map calculations
on each second of the final track, dropping the first 200 samples.
Over 2,019 samples the median update cost rose from 1.029 to 1.060 ms
and p95 from 1.288 to 1.322 ms. The feeder read took 0.042 ms median.
This runs twice a second in normal flight. Matched browser percentiles
were similar but the tail varied. A zero performance cost is unproven.

Verified the matched 587 and 772 s views, external views, controlled
cloud stages, Explorer mode switching and all three sets of cockpit
scans and arrivals in Chrome. The focused suite passed 319 tests with
no skips. `npm run build -- --outDir tmp/m62/drift/build` passed.
Both frozen benchmark manifests and 22 atmosphere files retained
their recorded hashes.

## M62 · Lift from 500 to 1,200 m below cloud base

### What drives the lower edge

The 450 m sample could report a strong parcel even where the net
thermal field included compensating sink. The new map reads three
horizontal sections 500, 850 and 1,200 m below the configured layer.
It matches cores by site ID and reads `air.thermal(position,false)`
at each matched centre. That includes the model's return flow and
mixed-layer motion. It excludes ridge lift, wave, gusts and aircraft
sink. It samples the advected centre and can miss an off-centre
maximum. Each section is weighted by its clearance above
both the ground trigger and the atmospheric relief beneath the drifting
core. No contact mesh or camera height enters this calculation.

The shared drift of neighbouring active plumes sets a local reference
at each level. The map biases a cap's incoming edge towards the
strongest contributions relative to this reference. Sparse neighbours
reduce that adjustment. The shelf cannot shift more than 190 m or
32% of the cap radius. The moisture signal combines 55% sustained
support and 45% peak support. The samples and weights are rendering
approximations. A cloud can outlive a thermal, and an overlapping
cloud can still present a misleading silhouette.

The live sampler reuses net readings for 3 to 6 simulation seconds,
staggered by site and height. A change in sampling height, a core
displacement of 45 m, a clock reversal or a different air model
invalidates the affected readings. Only current sites are retained.
Preset positions and parcel strengths refresh on every map update.
For imported weather, the initial version queried even invisible
clouds and repeated expensive sounding interpolation at each height.
The final version skips those below the map cutoff and refreshes
one imported section per second. A 120 m change of focus or new
sampling height forces a fresh section. This allows up to three seconds
of section lag. The cloud cap itself updates at the usual cadence.
This last optimization applies only to imported profiles and was tested
by replay. The real-time crossing used the strong preset.

The map now bounds its background pass by circle rows, bounds each rotated
patch by its ellipse and skips bilinear reads when the maximum possible
contribution cannot change the byte. The volume shader, texture format,
upload cadence and atmosphere files are unchanged.

### Map tests

Use `node --test tests/m62-thermal-weather-map.test.mjs`. The test
covers a reversal in the vertical wind profile, loss of net lift,
drift into a mountainside, probe expiry and paired atmospheric histories.
The fixed route samples 44%, 48% and 52% cover at 30-second intervals
in the strong preset with 8 kt from 140°. Each peak is projected with
the existing briefing estimate. Higher thresholds test for stronger
thermal air. Earlier and revised counts have 2,226 and 2,143 eligible
low-channel peaks respectively. The diagnostic uses fresh probes
before rendering. The results measure map alignment only.

| Below base | Earlier >1 m/s | Revised >1 m/s | Earlier >2 m/s | Revised >2 m/s |
|---|---:|---:|---:|---:|
| 500 m | 1,298 | 1,386 | 803 | 921 |
| 750 m | 1,077 | 1,240 | 599 | 756 |
| 850 m | 971 | 1,106 | 534 | 645 |
| 1,000 m | 792 | 859 | 437 | 474 |
| 1,200 m | 501 | 515 | 251 | 266 |

The 250 m check gave 1,449 versus 1,458 earlier hits over 1 m/s
and 946 versus 953 over 2 m/s. Proportions rose slightly but absolute
counts fell at this shallower height. The 1,200 m improvement is small.
The focused Node suite passed 323 tests with no skips. The production
build passed with `npm run build -- --outDir tmp/m62/depth/build`.
Both frozen benchmark manifests and 22 atmosphere hashes matched.

### Continuous cockpit flight

Ran `caffeinate -is node scripts/bjorli-molde-realtime.mjs --m62 --cover=48`
on AC with the lid open. Excluded an earlier attempt interrupted by
clamshell sleep. The uninterrupted AS 33 Me air start at Bjorli used the
strong preset at 14:00 with 8 kt from 140°. The unchanged pilot selected
cloud bases from cockpit pixels with the lift guide off. It used camera
pose and briefing wind to project the targets, terrain to veto unsafe
choices and energy feedback once committed. Thermal data was logged
separately for the post-flight audit.

The 1× flight covered 89.52 km in 2,150.41 simulation seconds and
2,152.62 wall seconds. It entered the 500 m Molde gate at 467 m MSL
with Terrain conflict on the LX. No landing was attempted. All 2,152
LX solutions were available, with no hidden intervals, failed terrain
loads or browser errors. Of 49 scans, 17 were in the requested band.
Twelve yielded no target, terrain ruled out four and one led to a turn.

| Scan (s) | Below base at scan (m) | Mean thermal air in turn (m/s) | Height change (m) | Energy height change (m) |
|---:|---:|---:|---:|---:|
| 193 | 202 | 2.48 | +64.6 | +73.7 |
| 354 | 225 | 0.83 | −22.0 | −8.1 |
| 676 | 473 | 0.72 | −22.0 | −14.6 |
| 1,275 | 1,044 | 1.20 | −4.3 | +6.9 |

One of four attempts gained altitude, compared with two of five in
the previous run. The tracks diverged and only one revised attempt
tested the target band. This flight did not establish better climb
success. Run `node scripts/m62-cue-audit.mjs tmp/bjorli-molde-e2Da2y`
on the local capture to reconstruct the last target. The estimated base
was 211 m from the nearest fed cap. The briefing correction was 1,639 m
versus 1,607 m reconstructed drift. The pilot passed within 42 m of
its fix, but the fix was 230 m from the estimated core at entry, outside
its 188 m radius. The estimated centre had 2.65 m/s of thermal air.
This association is approximate because overlapping bases in the image
do not identify a particular thermal.

The local review at `tmp/m62/depth/review.html` includes cockpit
images from both flights and 23 matched pairs reconstructed from
the earlier track at one-second intervals, using fixed times and
fresh probes. Of 19 pairs in the requested band, the same selector
found five candidates before and four after. In the 1,302 s view
the chosen pixel moved up 58 pixels as fragments below the main
cloud changed. At 1,011 m below base, the projected location then
had 2.81 m/s of reconstructed thermal air versus 1.72 m/s earlier.
At 778 m below base the revised image lost a candidate with 2.00 m/s.
In the 1,019 s view the chosen pixel was unchanged. These readings
use the scan time and altitude, before any travel or terrain veto.
These fixed views do not model the outcome of a turn. Also checked
external views at Bjorli, controlled moisture changes, Explorer
mode switching, and both sets of flight scans and arrivals in Chrome.

### Frame timing

Apple M5 MacBook Air, Chrome 159.0.8154.113, WebGPU, 1440 × 900,
720 × 450 history and 180 × 113 march. The flight logged 125,654
intervals. Median / p95 / p99 matched the earlier flight at
16.7 / 16.8 / 33.3 ms. There were 88 frames over 40 ms (previously
51), including 54 during streaming. Six exceeded 75 ms (previously
seven). The longest was 133.4 ms (previously 200 ms).

In an alternating Node comparison using the earlier strong-weather
track, 2,019 one-second samples after 200 warmup updates gave
1.076 / 1.229 / 1.416 ms earlier versus 0.711 / 0.992 / 1.324 ms
revised for median / p95 / p99 map cost including sampling. The
revised lift sampling alone took 0.251 ms median. Flight updates
the map twice a second and Explorer once a second.

For Chrome, repeated `node scripts/m36-route.mjs --m62=final --timing`
using the same local Vite substitution method as above. Each replay
had 2,396 poses, 160 archived weather fields, 80.3 km, the Vanilla
shader, 2,389 or 2,390 uploads and no reported errors. In order of
execution, the first four runs motivated the imported optimization.
The last three repeated the comparison after that change.

| Version | Median / p95 / p99 (ms) | Over 40 ms | Maximum (ms) |
|---|---|---:|---:|
| Earlier 1 | 16.7 / 33.4 / 50.1 | 116 | 116.6 |
| Three sections 1 | 16.7 / 50.0 / 66.6 | 172 | 133.3 |
| Three sections 2 | 16.7 / 50.0 / 66.7 | 164 | 133.3 |
| Earlier 2 | 16.7 / 33.5 / 66.6 | 117 | 116.6 |
| Final 1 | 16.7 / 49.9 / 66.6 | 127 | 250.0 |
| Earlier 3 | 16.8 / 50.0 / 66.6 | 156 | 133.4 |
| Final 2 | 16.7 / 33.4 / 50.1 | 113 | 116.7 |

The median held and the cost of the map on the strong preset fell.
The replay tail varied and one final replay had the largest spike.
The runs do not rule out individual frame regressions.
