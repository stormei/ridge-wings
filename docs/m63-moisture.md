# M63 · Shared thermal and cloud water

Choose **M63 · Takram 3D moisture** in Cloud mode at Bjorli, or use
`?location=bjorli&aircraft=as33me&preview=cockpit&cloudMode=moisture`.
The same selection is available in Terrain Explorer. M62
(`cloudMode=thermal-map`) and Vanilla (`cloudMode=takram`) remain available.
This first implementation is opt-in. It preserves saved selections.

## How an updraft becomes visible

1. Flight and Explorer read the existing advected parcels from the
   active soaring weather instance. The flight model still samples that
   instance at the wings. Only the usual weather loop advances it.
2. The M62 sampler can now retain each contributing core's east, south,
   height, radius, clearance and net thermal velocity. It samples 500,
   850 and 1,200 m below the configured deck. These are local metres
   relative to Bjorli's datum. A positive pulse beneath atmospheric relief
   is excluded. Terrain used for contact and the streamed mesh stay
   outside this calculation.
3. `src/simulation/moist-thermal.js` matches the sections and the parcel
   arriving at condensation by site ID. The atmospheric model supplies
   the condensation height, saturation history, retained cloud amount,
   supply, top and shear. Wind has already transported the base.
   The incoming water flux uses the positive part of net thermal air,
   weighted by cross section and terrain clearance. A strong isolated
   updraft below a dry ceiling cannot create a cloud by itself.
4. `src/rendering/clouds/moist-volume.js` evaluates the liquid profile on
   12 levels above condensation, packed more closely near the base.
   A narrow fresh region follows the arriving parcel while the older,
   broader region leans with relative shear toward the crown. Each cell
   records the maximum weighted condensate signal and local influence in
   two bytes. Overlap is order independent. The 128 × 128 × 12 texture
   spans 8,192 m across at 64 m spacing and occupies 384 KiB. Its planar
   origin snaps to world cells. The edges blend into M62. The volume
   moves with the glider or Explorer and stays fixed during camera rotation.
5. The camera, reflections and cloud-shadow passes sample the same
   texture before Takram's height filter and erosion. Fresh liquid
   can fill a hole in the low weather channels. A weak feed can thin
   them. Native detail, lighting, upper bands and distance settings
   are unchanged. The texture is allocated on demand, reused and
   disabled when empty. A weather update publishes once per draw at
   most, normally twice per second in flight or once in Explorer.

## Limits of this first model

The coupling is one-way. Flight dynamics and cloud guidance share
parcel physics, and the displayed condensate cannot generate lift.
The model diagnoses water from the existing condensation altitude.
It uses sounding temperature when available, otherwise the profile
lapse rate, an 8.2 km pressure scale height, and dry and moist lapse
rates of 9.8 and 6.5 K/km. Total parcel water is held constant during
this diagnostic ascent. The difference between total water and vapour
capacity above saturation is liquid. Cloud supply and stored water
control replenishment and decay. The flux normalization, mixing and
opacity are rendering approximations. There is no new latent-heat
feedback, precipitation solver or independently measured liquid water.

This is a sparse model. It can miss off-centre maxima. The existing
net lift cache lasts 3–6 seconds with a 45 m displacement limit.
Imported sections refresh in rotation over three seconds. The extra
base sample is taken at the configured height and loses positional
influence over a 300 m difference from a local condensation level.
The source search fades between 2.6 and 3.8 km from the ground trigger.
Profiles with full overcast, clear air, no attached thermal, or strong
drift beyond the local field fall back to the M62 weather map. A cloud
can persist after lift fades. A cloud base seen through the canopy
may overlap other clouds and does not guarantee a climb.

## Verification

- `node --test tests/m63-moisture.test.mjs tests/m62-thermal-weather-map.test.mjs tests/babylon-sky.test.mjs`
- `npm run build -- --outDir tmp/m63/build`
- `caffeinate -is node scripts/bjorli-molde-realtime.mjs --m63 --cover=48`
  on macOS. Omit the caffeinate prefix on other systems.
- `node scripts/m62-cue-audit.mjs tmp/bjorli-molde-<run>` for post-flight
  reconstruction. The audit has no connection to the pilot.
- `node scripts/m36-route.mjs --m63=control --timing` for M62, then
  `node scripts/m36-route.mjs --m63=final --timing` for M63. These
  replays require the archived M42 track and weather. One second of
  route per draw stresses weather and streaming together. This is a
  separate measurement from continuous flight.

## Active and fading bases

The completed M63 option keeps tracking a thermal site's stored water
even after its feeder sampler stops at zero supply. The difference
between retained water and incoming supply controls how much of the
lower column has dried. This estimate fades with the site's range,
local condensation height and remaining cloud amount. It does not
introduce another air query for remnants.

The volume uses net inflow to maintain a compact, continuous base.
Retained water fills in higher up the column, with a later transition
in a drying cap. The two channels still accumulate maxima independently.
Thus an overlapping old cap can mask a background shelf without adding
water to a fresh stem. All three passes use the same volume.

The diffuse lighting approximation gives the lower sides of disconnected
banks more sky exposure during broken convection. Fresh condensate
preserves the deeper shade below an actively supplied column. The
maximum nearby feed sets the strength of the background adjustment.
It fades at the boundary of the local grid and in overcast conditions.
The shader reuses the existing water sample. The exposure calculation
leaves extinction, upper layers, step count and texture sizes unchanged.
Nearby cloud contrast is a visual cue. A dark shelf may still be an
overlap, and the strongest rising air can be well upwind at wing height.

### Continuous flight verification of the revised bases

Both runs used the initial AS 33 Me air start, weather, cockpit
selection algorithm and steering policy described below. The first
revision changed the water distribution and reduced the lower weather
contribution. Its uninterrupted flight (`tmp/bjorli-molde-RJjuva`)
reached the gate in 2,282.7 s. Only two of six attempts gained height,
with a net loss of 10.2 m across turns. Two apparent bases had no clear
matching supplied cap in the audit. The final version restored the
original blend strengths and added the diffuse exposure response.
Accelerated development runs are excluded from real-time results.

The final 1× run (`tmp/bjorli-molde-MOBKNH`) covered 92.08 km in
2,206.6 simulated seconds, 2,208.2 wall seconds. It reached the Molde
gate at 499 m distance and 556 m MSL with the LX showing Terrain
conflict. No landing was attempted. Minimum recorded clearance was
543 m. All 2,208 navigation samples had solutions, with no gaps,
hidden intervals, loading failures or browser errors.

| Scan (s) | Below base (m) | Mean thermal air (m/s) | Height (m) | Energy height (m) |
|---:|---:|---:|---:|---:|
| 194 | 200 | 2.49 | +63.8 | +73.5 |
| 416 | 254 | −0.40 | −22.0 | −12.4 |
| 658 | 533 | 2.01 | +33.8 | +47.3 |
| 1,174 | 877 | 1.92 | +38.8 | +47.1 |
| 1,340 | 1,000 | 1.99 | +36.4 | +52.0 |

Of 49 scans, 43 produced no target, one was vetoed by terrain and
five led to turns. Four gained height. Net gain while circling was
150.8 m and energy height gain was 207.5 m. Between 500 and 1,200 m
below base the pilot made 21 scans, passed on 17, had one terrain veto
and climbed on all three attempts. The pilot could use measured energy
to centre after choosing a target. Two successful turns began more
than 300 m from the projected aim. At 416 s the reconstruction placed
the aim 234 m from a candidate core of radius 154 m. The actual orbit
encountered sink. Identification from the reconstructed field is
uncertain. Five attempts on a single weather preset cannot establish
an 80% success rate across weather or prove the cause of each climb.

At 1440 × 900 on the same Chrome WebGPU setup, 129,407 frame intervals
had median / p95 / p99 of 16.7 / 16.8 / 33.3 ms. There were 116 over
40 ms and 10 over 75 ms, compared with 90 and three initially. The
maximum of 183.3 ms was the first interval. Adaptive resolution dropped
to 490 × 306 for seconds 3–15 and otherwise stayed at 720 × 450.
After the first minute, 83 frames exceeded 40 ms versus 85 initially,
and seven exceeded 75 ms versus one. Startup and outliers remain variable.

### Matched comparisons for the final revision

Four isolated 2,396-frame WebGPU replays used the M63 route command
above with the initial M63 source files restored in the test server
for the two control runs. Both versions used the moisture profile.
In order, initial, revised, revised and initial had 89, 113, 107 and
114 intervals over 40 ms. All four measured 16.7 / 33.4 / 50.1 ms
median / p95 / p99. No browser errors occurred. Moisture uploads rose
from 534 to 559 per replay because a remnant can now remain registered.
These results support comparable typical frame pacing. They cannot
rule out a cost in the slowest frames.

The local review at `tmp/m63/finish/review.html` includes the flight
captures and 12 matched WebGPU views reconstructed from the initial
M63 track. In these fixed views the unchanged detector still selected
bases at all three earlier successful scans. Of the earlier misses,
it rejected the shelf at 349 s and still selected a base at 1,370 and
1,698 s. The other six views remained unselected. The lighting change
can be subtle. These comparisons reuse the same viewpoint and do not
measure how human pilots interpret the cues.

Node 22.23.5 passed all 334 selected tests including the M63 water,
overlap, clearance, front and rendering tests. The production build
passed with a chunk size warning. The M27 and M35 manifests and 22
atmosphere files matched the archived hashes. Both cockpit pilot and
real-time runner matched their pre-revision hashes.

## Initial continuous flight results

AS 33 Me from Bjorli, 2,280 m MSL air start, 68 kt target, 14:00,
strong preset, 48% cover, 8 kt from 140°. The pilot used cockpit
images, pose and briefing wind to choose lift. Terrain could veto
a diversion. After committing it used instrument energy feedback to
centre the turn. The lift guide was disabled. Thermal logs and source
identification were used only in the subsequent audit.

The uninterrupted 1× run (`tmp/bjorli-molde-AbUNNw`) flew 92.02 km in
2,203.08 simulated seconds and 2,202.94 wall seconds. It entered the
500 m Molde gate at 652 m MSL. The LX displayed Terrain conflict.
No landing was attempted. Minimum recorded clearance was 639 m.
All 2,205 LX samples had solutions. No hidden intervals, browser errors
or terrain failures were recorded. The volume was uploaded 4,244 times.

| Time of scan (s) | Below base (m) | Thermal air in turn (m/s) | Height change (m) | Energy height change (m) |
|---:|---:|---:|---:|---:|
| 193 | 202 | 2.49 | +64.3 | +73.5 |
| 349 | 208 | 0.67 | −22.0 | −10.6 |
| 672 | 449 | 1.78 | +20.8 | +30.8 |
| 1,198 | 860 | 2.39 | +64.1 | +78.9 |
| 1,370 | 925 | 0.62 | −22.0 | −13.4 |
| 1,698 | 1,232 | 0.07 | −22.0 | −10.5 |

Three of six attempts gained altitude. Totals for circling alone were
+83.2 m height and +148.6 m energy height. Of 47 scans, 39 had no
selected cue and two had a terrain veto. Between 500 and 1,200 m
below base there were 18 scans, 14 without a cue, two vetoes and two
attempts. The earlier M62 run had one climb in four attempts overall
and no climb in its single attempt in the band. Paths and arrival
times at the thermals differed. This sample cannot establish a
general success rate or isolate a causal improvement.

At 860 m the reconstructed air at the aim point was +2.59 m/s.
At 925 m the aim was about 197 m from a candidate 200 m radius core
and had +1.18 m/s at entry. The pilot came within 42 m of the aim but
the orbit averaged only +0.62 m/s of thermal air. Overlap can make
the nearest source association ambiguous. In particular the 1,232 m
target had no convincing matching fed cap in the reconstruction.

### Timing

Apple M5 MacBook Air on AC with lid open, Chrome 159.0.8154.113,
WebGPU 1440 × 900, standard 720 × 450 history and 180 × 113 march.
The 128,093 real-time intervals had 16.7 / 16.8 / 33.4 ms median /
p95 / p99 against 16.7 / 16.8 / 33.3 ms on the earlier M62 track.
There were 90 intervals over 40 ms against 88 on M62, three over
75 ms against six, and a 133.3 ms maximum. There were six history
resets over 22,638 turning frames. These counters cannot establish
the absence of visible flicker.

### Accelerated streaming and post-flight changes

The first two M63 stress replays reached 33.2 and 33.3 ms median
versus 16.7 and 16.8 ms on M62. Following the continuous flight, the
rasterizer was changed to visit only the covered span of each rotated
ellipse per row. The shader now uses the existing third-order regional
cube-face projection and combines the bounds and activation checks.
The plume inputs, physical model, resolution and ray budgets stayed
the same. A rotated, partially clipped footprint is checked against
direct evaluation. The projection is approximate and the final shader
was tested by replay, without repeating the entire 1× flight.

Final isolated WebGPU runs in order, 2,396 poses per run at 1440 × 900
with 160 weather fields on the archived 80.3 km track. All four
finished without browser errors.

| Mode | Median ms | p95 ms | p99 ms | Over 40 ms | Peak ms |
|---|---:|---:|---:|---:|---:|
| M63 | 16.7 | 33.3 | 33.4 | 14 | 66.7 |
| M62 | 16.7 | 33.4 | 50.0 | 61 | 83.4 |
| M62 | 16.7 | 50.0 | 50.1 | 145 | 133.3 |
| M63 | 16.7 | 33.5 | 50.1 | 116 | 116.7 |

Variation between runs was large. This shows no measured median
frame-time loss on this machine. It does not establish a speedup.
In a separate Node CPU check alternating the two paths on the M62
track, 1,952 updates after warmup took 0.69 ms median for M62 and
1.41 ms for M63 including feeder reads, map and volume generation.
The respective p95 values were 1.22 and 2.23 ms. This excludes GPU
uploads and draws. At normal flight cadence this work runs at 2 Hz.

### Other checks

- The combined M62 regression selection and M63 tests passed 330/330
  under Node 22.23.5. The production build passed with a chunk size
  warning. The two frozen manifests and 22 atmosphere files matched
  the archived hashes.
- Explorer switched from M63 to Vanilla and back. The final WebGPU
  comparison used 12 matched poses with reconstructed parcels from
  the earlier M62 flight. The cockpit detector selected a base in
  seven M62 views and four M63 views. These were deliberately selected
  scenes. Fewer selections do not establish better accuracy. The local
  review in `tmp/m63/review.html` separates these pairs from actual
  cockpit captures and marks decisions after the flight.

## Follow-up · missed thermal and weather variation at 1×

### Why the previous pilot missed at 416 s

The previous run (`MOBKNH`) provides both a cockpit image and the air
sampled on the actual path. The pilot selects the midpoint of a shaded
band beneath a brighter crown in one camera view. It projects that ray
to the briefed base and offsets the result upwind. A broad or overlapping
shelf can put that midpoint well away from the parcel feeding the cloud.

At 416 s, 254 m below base, the thermal component at the aircraft was
+0.99 m/s. It dropped to +0.02 at 430 s and −0.10 at 431 s, before the
turn at 433 s. The glider came within 49 m of the aim. It encountered
−0.40 m/s mean thermal air and −0.48 m/s mean total vertical air in the
turn and reached the 22 m loss limit in 8.8 s, only 0.14 of a circle.
This was a short failed entry. It never completed a search around the base.

An offline replay finds a possible feeder (`-7:-11`) still producing
about +3.0 m/s at its centre. At entry, the aim was 103 m west and
210 m south of this centre. The offset was 234 m and the characteristic
radius was 154 m. The closest sampled pass to the moving centre during the turn
was 207 m. The mean absolute difference between replay and recorded
thermal air along the turn was 0.006 m/s. Agreement along the track
does not validate the field away from it or identify the cloud uniquely.

The projected point on the base was 40 m west and 312 m south of
the candidate cap. The pilot allowed 469 m of drift versus about 590 m
in the reconstruction. The wind error partly cancelled the base error.
Holding the entry and all other offsets fixed, subtracting the base
error gives a 120 m miss distance. Subtracting only the wind error
gives 315 m. These are geometric sensitivities, not alternate flights.
The evidence favours an off-centre visual target over a disappearing
thermal. A future test could track the same underside across successive
views to separate overlapping bases. This series kept the selector,
energy centring, terrain veto, exit thresholds and soaring model fixed.

### Reproduction

Use the same summer afternoon, AS 33 Me air start and gate as above.
Run separately in Chrome with a single simulator window. The route
server uses the strong preset at 14:00 with a 1,750 m base relative
to Bjorli, 18% upper cloud cover and lift guidance off. The weather
cases are controlled variations of a preset, not live observations.
A visual pilot chooses targets from cockpit pixels, camera pose,
briefed base and wind. Terrain can veto a diversion. After selection
the controller can use aircraft energy to centre. It never receives
the sampled air, cloud identities or reconstructed cores.

```sh
caffeinate -is node scripts/bjorli-molde-realtime.mjs --m63 --cover=38 --wind-from=140 --wind-kt=8
caffeinate -is node scripts/bjorli-molde-realtime.mjs --m63 --cover=48 --wind-from=155 --wind-kt=7
caffeinate -is node scripts/bjorli-molde-realtime.mjs --m63 --cover=56 --wind-from=125 --wind-kt=10
caffeinate -is node scripts/bjorli-molde-realtime.mjs --m63 --cover=44 --wind-from=135 --wind-kt=9
node scripts/m62-cue-audit.mjs tmp/bjorli-molde-MOBKNH --json
```

Use each completed output directory in place of the reference for
the last command. The audit adds the approach and turn at one-second
intervals in JSON mode. Positive x is east, positive z is south.
Candidate positions come from the same ground source at aircraft
height, with a changing radius. The air at the aim is reconstructed.
Only the air along the recorded track was measured. A missing candidate
means the reconstruction could not associate a fed cap reliably.

The air-mass preset used to overwrite explicit low cover on startup.
The isolated route server now preserves the explicit value and passes
the selected wind to the pilot. The M63 runner records the applied
controls in `appliedWeather` and checks them against the requested
settings, except for the separately derived high layer. Earlier logs
of requested cover alone cannot confirm a non-default value was applied.

### Four completed crossings

Each row represents a separate continuous WebGPU flight at 1×. The
original reference is excluded. The output IDs are suffixes under
`tmp/bjorli-molde-`. A climb requires positive net altitude from
roll-in to exit. Net height includes unsuccessful entries.

| Output | Low cover | Wind from | km flown | Sim / wall s | Scans | Terrain vetoes | Climbs / turns | Net height m | Energy height m |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| irL93L | 38% | 140° 8 kt | 88.24 | 2106.0 / 2109.2 | 45 | 2 | 2 / 4 | +18.3 | +57.1 |
| Xps777 | 48% | 155° 7 kt | 89.62 | 2196.0 / 2194.7 | 45 | 3 | 2 / 7 | +8.3 | +61.0 |
| Dfef89 | 44% | 135° 9 kt | 102.77 | 2437.3 / 2440.0 | 42 | 0 | 5 / 9 | +87.6 | +189.5 |
| wEPWER | 56% | 125° 10 kt | 84.62 | 1940.7 / 1943.8 | 47 | 0 | 0 / 2 | −23.3 | −6.3 |

The four flights covered 365.25 km in 8,679.9 simulated seconds.
All reached the 500 m gate airborne. The LX showed terrain conflict
at each endpoint. No landing was tested. Minimum clearance was 641,
583, 599 and 887 m respectively. There were no hidden intervals,
browser errors, failed loads or missing LX samples on completed runs.
The last run lacked a solution on one of 1,942 samples.

Of 179 accepted scans, 152 produced no target, five were vetoed and
22 led to turns. Screenshots too late for the two-second decision
window are excluded. Nine turns gained altitude, six gained over 20 m
and ten gained energy height. Across all turns the net changes were
+90.9 m altitude and +301.3 m energy height. Five of 12 turns within
500 m of base gained altitude, four of nine from 500 to 1,200 m and
zero of one farther below. These are selected opportunities on a
repeated route. They cannot estimate the fraction of all clouds
that contain lift or isolate the effect of wind from cover.

- At 430 s in Dfef89 the reconstruction again identified `-7:-11` as
  a possible source. The aim was 415 m from its estimated centre
  (160 m radius). Measured thermal air peaked at +1.22 m/s at 432 s
  on approach and fell to −0.33 m/s at 438 s as the pilot banked.
  The pilot's early entry rule uses changes in aircraft energy after
  commitment. Rising air alone need not trigger an early turn.
- At 1,200 and 1,332 s in Xps777, candidate cap offsets were about
  718 and 423 m. The drift vector errors were 148 and 107 m. Both
  entries were in sink. A universal increase in drift correction
  would miss the larger visual positioning issue.
- Replaying the saved PNGs reproduced all 179 decisions, including
  target coordinates and scores. In wEPWER, 10 of 47 scans lacked a
  qualifying crown and shelf. Another 16 lacked enough open sky under
  the shelf, two failed projected range, nine failed uncertainty or
  score and eight failed distance to the corrected aim or approach
  direction. Only two survived all filters. At 874 s the turn averaged
  −3.50 m/s thermal air. At 1,209 s it averaged +1.35 m/s over two
  circles, gaining 14.1 m energy height while losing 1.3 m altitude.
  The latter was useful rising air despite failing the climb criterion.

### Timing and exclusions

Apple M5 MacBook Air, AC, lid open, Chrome 159.0.8154.113 WebGPU,
1440 × 900, high trees, standard adaptive cloud resolution. Rows
follow the flight table. The final column counts one-second samples
at the smaller 490 × 306 cloud grid instead of 720 × 450.

| Output | Intervals | Median / p95 / p99 ms | Over 40 / 75 ms | Peak ms | Smaller grid |
|---|---:|---:|---:|---:|---:|
| irL93L | 94,003 | 16.7 / 50.0 / 66.7 | 6733 / 669 | 883.4 | 705 |
| Xps777 | 111,033 | 16.7 / 33.4 / 33.4 | 265 / 14 | 166.7 | 341 |
| Dfef89 | 121,250 | 16.7 / 33.4 / 33.4 | 340 / 19 | 116.7 | 556 |
| wEPWER | 108,205 | 16.7 / 33.3 / 33.4 | 53 / 6 | 200.0 | 0 |

The first flight suffered substantial stalls. macOS storage services
also showed high CPU use during testing. Causality is unproven. Two
56% starts ended with a destroyed page context and a clock gap around
a reload. Two 44% starts reloaded early. No partial tracks were spliced
or included. Later runs logged navigation requests and WebGPU context
loss separately. The earlier failure cause remains undetermined.

A separate 2,396-pose replay of the 80.3 km track with 160 weather
fields used the final M63 timing command above with output redirected
to an isolated directory. It measured 16.7 / 16.8 / 33.4 ms, six
intervals over 40 ms and no browser errors. Typical median timing
matched the prior revision. The intermittent stalls, adaptive grid
changes and reloads prevent a claim of uniformly unchanged performance.

Node 22.23.5 passed all 334 checks in the prior M62 selection plus
`tests/m63-moisture.test.mjs`. The original text audit matched the
archived output byte for byte. Both frozen manifests and 22 atmosphere
files matched the archived hashes. The pilot, game, sky, Takram and
moisture modules also matched their pre-test hashes. The local review
at `tmp/m63/series/review.html` uses captures and reconstructed overlays
after the flights. Chrome loaded all 233 views including the reference
and five arrivals. Captures and reports remain ignored.

## Thermal Vision

Press **L** in free flight or Terrain Explorer to switch between Thermal
Vision and the previous lift guide. The flight settings also include
Thermal Vision under Lift guide. Open the small Thermal Vision legend
to adjust opacity. The guide is optional and unavailable during pilot
trials, dedicated thermal lessons and cloud film captures.

Choose **M63 · Takram 3D moisture** in Cloud mode to compare a core
and its moisture supply. The flight overlay shortcut now selects
[M64](m64-continuity.md). Both use the existing cloud mode preference. Toggling the guide
alone leaves the renderer as selected.

* Green strands mark positive thermal air. Pink inner strands highlight
  segments where both ends reach 2 m/s. Blue shows sampled descending
  air on the flanks. Arrows and animated pulses indicate direction.
* The dashed circle marks the model radius at the observer's height.
  The speed is the thermal component at the selected core, excluding
  ridge and wave lift, aircraft sink and variometer response. Distance
  is horizontal from the observer to that core.
* The cloud tag uses the same thermal site ID in the most recent M63
  source list. Base offset measures horizontal separation between the
  core and the diagnosed condensation position, rounded to 10 m.
  The status shows Fading when the drying fraction exceeds 0.25,
  otherwise Feeding when feed exceeds 0.25, otherwise Weak feed.
  These are display thresholds. A missing match leaves the core unpaired.
  Looking above the cores can show a retained cloud on its own.
* The guide samples up to five nearby sites within roughly 4 km.
  Fourteen levels and a separate observer-height query use existing
  parcels with evolution disabled. A survey starts at most once per
  second during steady motion, with at most six generator steps per
  frame. Strands interpolate between adjacent samples. Their width,
  lateral spread and accelerated motion are illustrative. Gaps,
  occlusion and limited selection can hide a site. The M63 tag identifies
  model input and cannot identify an overlapping cloud from pixels.

### Checks

Run `node --test tests/thermal-vision.test.mjs tests/m63-moisture.test.mjs tests/lift-flow.test.mjs tests/lift-flow-probe.test.mjs tests/lift-guide.test.mjs`
and `npm run build`. In Chrome, open the cockpit URL above, then add
`&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer` for Explorer.
At Bjorli turn towards 050 degrees, look slightly above the horizon and
compare the height marker to the base tag. Check both cloud modes, L,
opacity and the close button. Wind, weather and time affect the view.

For the previously recorded MOBKNH approach at 433.02 s, the log gives
−0.32 m/s thermal air at the aircraft. A one-second offline reconstruction
using the flight weather, track and shared field yielded −0.33 m/s there.
Site `-7:-11` had +3.02 m/s at that height, 353 m from the aircraft,
with a feeding M63 column offset 556 m from the core. This illustrates
one possible miss. It does not prove which visible cloud the pilot chose.

Chrome 159.0.8154.113 WebGPU on Apple Metal 3 at 1440 × 900 passed
the cockpit and Explorer checks including switching between Vanilla
and M63, opacity, close and L. A separate fixed Bjorli Explorer view
with M63 (340° heading) alternated Auto, Vision, Vision, Auto with
360 animation intervals per block. Median / p99 was 16.7 / 16.8 ms
in all four blocks. This short display-paced check cannot measure
spare GPU capacity or establish sustained flight performance. The Vite
build and 344 targeted Node tests passed. Frozen benchmark manifests
and 22 original atmosphere files matched the archived checksums.
