# M65 · Advected moisture

Select **M65 · Takram advected moisture** at Bjorli in flight or
Explorer, or pass `cloudMode=m65`. Thermal Vision offers the same mode
from the flight shortcut. Vanilla remains the default without a saved
preference. M64 is still available. The two moisture modes share a
renderer label. Check the selector as well as the canvas diagnostic.

## Continuous ascent

The first M65 implementation combined readings at several heights taken
at the same instant. A change below base could affect the crown immediately.
M65 now tracks the supply of rising air by source ID and distance travelled.
The native Takram weather map and the 12-slice moisture texture read the
same path. This changes where and when cloud grows. The shader, textures,
lighting, quality settings and the air sampled by the glider are unchanged.

* Follow the same rising core from up to 1,200 m below base through
  400 m sections. Transport the supply between adjacent levels at 80%
  of their mean packet strength, with a 0.55 m/s floor. Each section
  keeps a circular history at 8 m intervals. An absent section above
  ground interrupts the supply and reconnects with an empty history.
* Sample two more sections at 400 and 800 m above base. Refresh the
  six levels half a second apart on a three-second cycle, refreshing
  all levels for new sites. Smooth core positions over three seconds.
  Cloud growth bends towards these measured centres, falling back to
  the existing shear profile where the measurements run out.
* Track the last 1,600 m of ascent above base using the cap speed.
  Start the map samples at or above the estimated half-opacity level
  of the liquid profile. Stored moisture can persist higher up while
  the lower cloud loses its supply. Native background cloud remains.
* Each path represents a site, not an individual parcel. The history
  transports supply along the evolving centreline. It does not conserve
  the mass or reconstruct the exact horizontal trajectory of each release.
  First sight of an existing site assumes steady conditions. A time jump
  over ten seconds, rewind, change of air model or loss of the site
  discards history. The model cannot recover unseen growth before entry.

## Model and limits

* The weather tile, curl, large shape and erosion detail now sample a
  common position traced back by the integrated horizontal displacement
  in metres. CPU map placement subtracts that displacement before the
  cube projection. WebGPU uses the existing local chart approximation.
  The motion check uses the same units and invalidates history across
  mode switches. Flight uses elapsed weather time and Explorer uses its
  own running clock. Takram assets, layer proportions, erosion functions,
  lighting, ray budgets and adaptive settings are retained. Density,
  placement and motion can differ from Vanilla.
* The repeating background uses one wind at the reference column and
  nominal base. The preset uses its shear and veer. Imported data use
  reference wind layers. This is an approximation for distant and high
  cloud. Nearby caps retain the solver's terrain-relative drift and shear.
* Select caps by distance from the transported cloud within 3.8 km.
  Batch lookups around their **ground** cells to find the same site at
  base, 400, 800 and 1,200 m below, and 400 and 800 m above. Group
  imported bases to 250 m. Test atmospheric terrain at the core. The
  aircraft height and camera bearing do not determine the diagnostics.
  Influence fades over the outer 1.2 km. Losing a site drops its short
  history. Only sites already present in the solver can be sampled.
* Reconstruct an ascending parcel from the source temperature, dew point,
  stored heat and environmental profile in steps up to 125 m. Model dry
  cooling at 9.8 K/km. Mix environmental air into total water and heat,
  then solve the vapour/liquid split with latent heating and evaporative
  cooling. Interpolate the result into the existing 12-slice texture.
  The initial 18% retained temperature anomaly, 0.18–0.40 per km mixing,
  8.2 km pressure scale height and 0.22 g/kg condensate response are
  engineering assumptions. This is a diagnostic ascent through the current
  profile. The frozen solver still owns packet release, the nominal base,
  stored cloud amount and lift at the wings. Individual releases within
  one site remain averaged. A weak diagnostic can coexist with native
  background cloud or older water.
* Section strength measures one site's rising packets. A separate net
  thermal sample 400 m below the nominal base checks for cancellation by
  surrounding air. Reuse for 5–8 s or 45 m of core motion. Apply the
  M64 20 s build and 12 s decline response to fresh feed. Neither the
  guide nor the image detector feeds the simulation.
* M65's test pilot combines range and drift uncertainties in quadrature
  with a wind-dependent allowance. The earlier sum could reject all
  targets at large height gaps. The image thresholds, terrain check,
  steering and exit rules are unchanged. Replaying the old rule on all
  48 saved M65 scans gave the same choices.

## Reproduction

Use Node 22. The route requires desktop Chrome with WebGPU. Supply its
printed output directory to the last command. That reconstruction is
for the stated weather fixture and reports to stdout.

```sh
node --test tests/m65-trajectory.test.mjs tests/m65-advected-moisture.test.mjs tests/m64-continuity.test.mjs tests/m63-moisture.test.mjs tests/m62-thermal-weather-map.test.mjs tests/m51-cockpit-pilot.test.mjs tests/thermal-vision.test.mjs
npm run build -- --outDir tmp/vision/m65final/build
caffeinate -is node scripts/bjorli-molde-realtime.mjs --m65 --cover=44 --wind-from=135 --wind-kt=9
node scripts/m64-continuity-audit.mjs tmp/bjorli-molde-XXXXXX --m65
```

The expanded suite passed 358 tests with Node 22.23.5. The new tests
check speed changes, history wrap, delay, interruptions, bending, growth
and decay in both renderer inputs. Production bundling and the 24 pinned
M27/M35 and atmosphere hash checks passed. All 106 files checked against
the start of this change matched, including the renderer shaders, air
solver, route pilot and benchmarks.
Separate Chrome checks passed for the flight shortcut, rotating the
Explorer camera, switching cloud modes and adjusting, toggling and
closing Thermal Vision. These checks were outside the timed flight.

## Visual test pilot update

The M65 route now compares cockpit images by default. Add `--single-frame`
to the route command above to reproduce the earlier pilot. The tracker
uses up to two earlier views 4–24 seconds old. It projects the current
base onto a vertical plane using the briefed height, then compensates
for aircraft motion, gaze and briefing wind. It compares crown coverage
and shading under the cloud in the shared part of each image. This
approximation can confuse overlapping clouds or changes of perspective.
The pilot asks for another scan after 5 s with a candidate or 10 s
without one, subject to polling, altitude and turn limits.

Unconfirmed and fading patches are skipped. Growth improves a candidate's
rank. The first real-time run was stopped by request before Molde.
At the 25-minute checkpoint one of five turns gained height (+93.4 m).
The tracker twice rejected apparent decay before choosing a nearby edge
as steady. A subsequent change requires two positive comparisons to
reconsider a recently fading patch while that history remains. Replaying
the saved images withheld this turn. The revised rule has no full flight
timing or success rate. The additional screenshots cost test time only.
Focused checks use `node --test tests/m65-cloud-tracker.test.mjs tests/m51-cockpit-pilot.test.mjs`.

## Continuous ascent flight with the earlier single-frame pilot

An AS 33 Me started airborne over Bjorli at 2,280 m MSL in the strong
June 21 preset at 14:00 local. Applied cloud cover was 44% low and 18%
high, with a 2,333 m MSL base and 135° wind at 9 kt. In Chrome WebGPU
the glider covered 91.72 km in 2,214.03 simulated seconds and 2,213.89
elapsed seconds. It entered the 500 m Molde gate airborne at 337 m MSL.
The LX indicated terrain conflict. This test ended before landing.

The automated pilot picked targets from unmarked cockpit images with
camera geometry, briefed base and wind. Terrain could veto a turn. The
pilot used flight instruments after committing. A local instrumented copy
of the route script recorded diagnostics separately after rendering
with Thermal Vision hidden. Replaying the 36 images reproduced every
selection. The pilot assesses one image at a time and cannot compare
growth across successive views.

Seven candidates led to one terrain veto and six turns. One gained
52.3 m. Together the turns lost 57.8 m, or 20.1 m in energy height.
Three misses projected outside all registered base footprints and one
projected into four overlapping footprints. On the remaining miss at
10:12, the matching core at glider height went from +1.05 to −0.92 m/s
over the 72 s approach. Normalized base supply fell from 0.54 to 0.09
while the signal 600 m higher was still 0.63. These are model inputs,
not measured pixel brightness. Closest approach was 312 m for a 172 m
core radius. Even the successful turn had only a fading footprint match.
An edge in a single image cannot uniquely identify the feeding source.

At closest approach within 2.5 km, 46 of 56 feeding sites with matching
IDs and sufficient clearance exceeded +1 m/s at the core. Only 30 did
so directly below the base. At 500–1,200 m below base the counts were
11 and 7 of 17, with a median offset of 1,340 m. These include off-screen
sites. The flight does not demonstrate better cloud-only navigation.

### Performance

Apple M5, AC power, lid open, Chrome 159.0.8154.113 WebGPU, 1440 × 900,
high trees. The two real-time flights followed different tracks.

| M65 version | Median / p95 / p99 ms | CPU median ms | Frames over 40 / 75 ms | Worst ms | Reduced grid samples |
|---|---|---:|---:|---:|---:|
| Initial | 16.7 / 33.3 / 33.4 | 15.3 | 264 / 25 of 117,747 | 416.7 | 21 / 2,114 |
| Continuous ascent | 16.7 / 33.4 / 33.4 | 17.0 | 442 / 11 of 115,497 | 166.7 | 0 / 2,215 |

All new samples used the normal 720 × 450 cloud grid. The increase
in frames over 40 ms prevents a claim of unchanged frame pacing.

A separate local Node comparison replayed the same one-second track
samples through retained initial M65 code and the new model, alternating
order and excluding the first minute. Section sampling plus both texture
updates took 1.05 / 1.12 / 1.62 ms mean / median / p95 initially and
1.04 / 1.09 / 1.67 ms with trajectories. This excludes the shared
solver and GPU. Over 33,522 consecutive pairs of observations, summed
absolute feed changes fell from 93.04 to 65.21 and classification
changes from 207 to 178. This measures continuity of model inputs.
It does not establish how well a pilot can see the difference.

## Historical results before continuous ascent

### Initial M65 flight

AS 33 Me, 2,280 m MSL airborne start, June 21 at 14:00 local, strong
preset, 44% low and 18% high cloud as applied, 2,333 m MSL base, 135°
at 9 kt. The pilot used cockpit images and the weather briefing to
choose lift, with a terrain veto. Altitude and airspeed guided centring
after commitment. The lift guide stayed off. An ignored local copy of
the runner recorded Thermal Vision observations after draws for debrief
only. The stock runner records screenshots, turns, route and timing.

The simulator covered 88.94 km in 2,113.44 simulated seconds and
2,113.48 elapsed seconds. It finished 499 m from the Molde gate centre,
airborne at 435 m MSL with the LX reporting terrain conflict. No landing
was attempted. There were no hidden frames, browser errors, failed tiles
or missing LX samples.

Seven of 48 scans produced a candidate. Terrain vetoed two. One of five
turns gained height (+41.4 m). Combined turn height was −30.9 m, or
+4.3 m in energy height. Two misses had no matching footprint at the
projected edge, one had four overlapping bases and one missed the
nearest plausible core by about 395 m. The successful turn's only
footprint match was classified as fading. Footprint overlap cannot
identify which source produced a given pixel. The previous M64 flight
had two gains in six attempts. This run provides no evidence of better
cloud-only climb success.

At closest approach within 2.5 km, for feeding sites with matching
parcel IDs and terrain clearance above 10 m, 69/77 cores exceeded
+1 m/s at aircraft height versus 29/77 vertically below the diagnosed
base. At 500–1,200 m below base the figures were 26/28 and 7/28 with
1,522 m median offset. These internal samples include off-screen sites.

### Initial timing and comparison

Apple M5, AC power, lid open, Chrome 159.0.8154.113 WebGPU,
1440 × 900, high trees. The two flights took different paths.

| Route | Median / p95 / p99 ms | CPU median ms | Frames over 40 / 75 ms | Worst ms | Reduced grid samples |
|---|---|---:|---:|---:|---:|
| M64 | 16.7 / 33.3 / 33.4 | 16.1 | 313 / 19 of 120,485 | 233.3 | 5 / 2,206 |
| M65 | 16.7 / 33.3 / 33.4 | 15.3 | 264 / 25 of 117,747 | 416.7 | 21 / 2,114 |

The longest M65 interval was in the first second. A later 266.6 ms
interval occurred around 34:22. The grid dropped from 720 × 450 to
490 × 306 near arrival. These tails prevent a blanket performance claim.

The separate Node reconstruction alternates order on the same recorded
track. It times section sampling through volume rasterization once per
second after the first minute, excluding the common weather solver and
GPU. Normal flight refreshes at about 2 Hz. On the M65 track a retained
copy of the prior rasterizer gave 1.19 / 1.80 ms median / p95 for M64
against 0.67 / 1.07 ms for M65. The optimized rasterizer returned
byte-identical M64 volumes at all 2,115 points.

With **both** using that optimization, M64 took 0.61 / 1.14 ms and M65
0.69 / 1.23 ms. M65 saw more columns and 178 feed classification
changes against 144 for M64. Of 70 mutually feeding sites, both had
26 directly below above +1 m/s. Median core displacement fell from
746 to 736 m. The more detailed thermodynamics alone do not resolve
the uncertainty of projecting one photographed edge into drifting air.
