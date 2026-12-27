# M66 · Takram parcel transport

Select **M66 · Takram parcel transport** at Bjorli in flight or Explorer,
or use `cloudMode=m66`. Thermal Vision can also select M66 from flight.
Vanilla remains the default without a saved choice. M65 remains available.
Both modes use the existing Takram moisture renderer. Switching the air
feeding the map may change cloud placement, timing and coverage. The
shaders, graphics settings and flight model are unchanged.

## What moves with the air

[M65](m65-advected-moisture.md) matches rising sections by ground site
and delays a scalar supply signal. M66 also carries the temperature,
total specific water, condensed water and horizontal position of the
incoming air. Each site has up to three 400 m sections below nominal
base. Store samples every 8 m of accumulated ascent. Apply the M65
entrainment and saturation calculation to the arriving state in steps
of at most 125 m. The current environmental profile still supplies the
entrained air. A partial section close to the ground and the portion
below the lowest sampled level use the diagnostic ascent directly.

In the fair and strong convective presets, initialize and entrain
subcloud air from one mixed layer referenced to the airport. Use
9.8 K/km of dry cooling and conserve its total specific water up to the
nominal base. Previously, starting a new dry ascent from the milder
free-air temperature on each hillside delayed cloud formation over
high ground. Above base, entrainment still uses the environmental
profile. Saturation and latent heat determine whether liquid actually
forms. The mixed layer is an approximation and does not override an
imported sounding, force a wet base or apply to blue or stable days.

Use mean local wind from the atmospheric ridge and valley flow at both
ends of each section, in metres per second east and south. Reuse a wind
sample for 7–10 seconds or 60 m of core motion. Subtract accumulated
wind displacement at entry and add it back at exit. A change in wind
therefore acts on the portion of the journey after that change.
Estimate travel time from 80% of the mean core strength with a 0.55 m/s
floor. Adjust by up to a quarter of that time using the measured
along-wind tilt. Weight tilt by the drift variance divided by the sum
of drift variance and squared core widths. Calm or poorly constrained
conditions retain the rise-rate estimate.

Compare the predicted arrival with the observed same-site core. The
Gaussian overlap uses the two radii in quadrature and adds 25% of the
estimated drift distance in quadrature along the wind. This allowance
models uncertain rise time. Crosswind separation receives no such
allowance. Carry the overlap centre forward as the starting position
of the next section so a bent plume retains earlier drift.
Test atmospheric terrain clearance at endpoints and the
midpoint. A missing or blocked section breaks transport there. Its
replacement has to refill before passing fresh supply.

At the cap the same overlap constrains the location and strength of
fresh condensation. Follow the measured bend toward the inflow by
at most half a section. Bound this target to half the cloud radius
and relax the offset over six seconds relative to the moving cap.
The existing net thermal reading, packet supply and
liquid profile still gate growth. A dimensionless reservoir bounds the
contribution of this site to the native map and moisture volume. Its
target is the liquid response times the net flow and connected supply
product normalized to saturate at 0.25. Formation and loss use 45 and
150 second time constants. A fading cloud can remain after lift ends.

## Boundaries and checks

This is a reduced model for existing thermal caps within 3.8 km. It
initializes previously unseen columns in equilibrium with current wind.
It cannot reconstruct distant releases, guarantee clearance between
terrain probes or determine a unique source for overlapping clouds.
The travel speed, overlap allowance and response times are modelling
assumptions. The model diagnoses continuity from the existing air field.
It neither fills gaps with artificial lift nor moves the wing updraft to
the rendered cloud. The test pilot has no access to the transport state.

```sh
node --test tests/m66-parcel-transport.test.mjs tests/m65-advected-moisture.test.mjs tests/m65-trajectory.test.mjs tests/thermal-vision.test.mjs
node --check scripts/bjorli-molde-realtime.mjs
node --test tests/m65-cloud-tracker.test.mjs
npm run build -- --outDir tmp/vision/m66finish/build
node scripts/bjorli-molde-realtime.mjs --m66 --cover=44 --wind-from=135 --wind-kt=9
```

All 20 focused checks passed with Node 22.23.5. The build succeeded.
The checks include pulse travel, wind shear and changes, an intervening
ridge, interrupted supply, condensation and a paired Bjorli air sample.
The 24 pinned atmosphere and baseline hashes matched. All 126 recorded
atmosphere, Babylon, cloud renderer and benchmark files matched their
pre-M66 hashes. These were the initial checks before the flight work.

## Visible cloud test

The M66 test pilot uses the position and shape of a shaded shelf in
up to two earlier cockpit images, corrected for camera movement and
briefed wind. Try offsets of 0–350 m above nominal base in 50 m steps.
Prefer the lowest offset consistent with the contour below the crown.
The dark inflow edge already projects toward the rising air, so reduce
the drift correction by the equivalent of 150 m of ascent, capped at
half the correction. These are visual estimates. Overlapping layers
and a changing cloud can defeat them. Use `--fixed-base` for the M65
projection. This logic is confined to the test script.

Only photographs and briefing/navigation data can select a target.
Terrain clearance can veto it. After commitment, altitude and airspeed
can change the turn entry and centring. Retain the same two-turn,
100 s, 22 m loss and cloud-base limits. A positive turn height and its
change in energy height are recorded separately. The diagnostic observer
records the air after rendering for later analysis. No overlay is visible
and the observer supplies no inputs to target selection.

### M66 flight results

AS 33 Me from Bjorli to the 500 m Molde gate, air start at 2,280 m
MSL, standard cockpit, high trees. The strong preset used 21 June at
14:00, 135° at 9 kt, 44% low cover, 18% high cover as applied, base
1,750 m above the airport datum and depth 1,250 m. This is prescribed
weather. The initial accelerated checks with a fixed base and then
parallax alone gave 0/2 and 1/3 positive turns. Both used reduced grids
for much of the flight. They served as diagnostics only.

The final 1× WebGPU run flew 91.15 km in 2,145.3 simulated seconds
(35:46 wall time). It reached the gate at 780 m MSL with a minimum
clearance of 780 m. LX indicated “Terrain conflict” at the gate. The
route test ends airborne and provides no landing or final glide check.
No page errors, hidden frames, missing map samples or terrain load
failures were reported. All 126 scans replayed from their saved PNGs
and pose data with identical observations and decisions. Five led to
attempts, with no terrain vetoes or unfinished approaches.

| Selection | Estimated cue | Gap to nominal base | Turn height | Energy height | Mean thermal updraft | Best 10 s |
|---|---|---:|---:|---:|---:|---:|
| 03:14 | Steady | 164 m | +56.5 m | +72.8 m | 2.44 m/s | 2.96 m/s |
| 06:21 | Steady | 191 m | −22.0 m | −8.9 m | 0.98 m/s | 1.92 m/s |
| 11:10 | Growing | 443 m | +31.2 m | +44.8 m | 1.85 m/s | 2.17 m/s |
| 16:44 | Steady | 679 m | +82.0 m | +97.6 m | 2.71 m/s | 3.52 m/s |
| 22:04 | Steady | 765 m | −22.0 m | −11.0 m | 0.55 m/s | 1.21 m/s |

The five turns gained 125.6 m combined, or 195.3 m in energy height.
Three gained altitude. Best 10 s is a retrospective rolling average
of the thermal air component within the turn. It excludes aircraft sink.
All five choices led to rising air, with different durations and strengths.
The first and third had two overlapping candidate footprints. At 06:21
the aircraft reached 46 m from the likely core, then drifted out. At
22:04 the shaded edge was about 697 m from the likely shelf centre.
The aircraft stayed at least 532 m from that core. A trial using the
lateral centre of the continuous dark region improved four estimates
on the same images but increased the 16:44 error from 136 to 274 m.
That alternative was left out. Geometry alone cannot identify the
source of a pixel. Scans without a decision do not count as successes.
One flight, one growing target and no selections from more than 800 m
below nominal base limit conclusions about other conditions.

### Paired checks and performance

A local Node reconstruction sampled each second on the same earlier
M65 track (ECkwB1) with the initial and updated M66 implementations.
At closest approach within 2.5 km, 115 sites had matching columns and
cores above the atmospheric terrain. Across the 45 classified as
feeding in both, median offset at aircraft height fell from 766 to
549 m. Thermal air directly under the estimated base exceeded 1 m/s
at 26 sites, up from 19. These internal samples include off-screen sites.
Across 33,782 column samples, half-opacity onset more than 300 m
above nominal base or absent fell from 25,304 to 1,650 (all dry).
These are model diagnostics against the preset, not observations of
actual atmospheric moisture. Feed classifications changed 173 times
versus 169 originally. Total absolute feed change rose from 40.27 to
46.20. Improved spatial alignment does not imply less temporal variation.

Apple M5 on AC power, Chrome 159.0.8154.113, 1440 × 900. The built-in
cloud budget remained enabled. Separate short runs held the same
initial course for about 89 seconds with no diversions or diagnostic
air survey. They ended within a metre of one another. A prior pair
that allowed different diversions was discarded. The full flight
includes the independent diagnostic observer.

| Run | Frame median / p95 / p99 ms | CPU median ms | Over 40 / 75 ms | Reduced grid samples |
|---|---|---:|---:|---:|
| Original M66 opening | 16.7 / 33.4 / 50.1 | 21.0 | 144 / 6 of 3,855 | 42 / 90 |
| Updated M66 opening | 16.7 / 33.4 / 50.1 | 20.5 | 110 / 9 of 3,967 | 38 / 90 |
| Updated M66 full route | 16.7 / 33.4 / 33.4 | 18.2 | 670 / 18 of 106,390 | 31 / 2,146 |

The full flight peaked at 266.7 ms. All reduced 490 × 306 grid samples
were in the first minute. Subsequent samples used 720 × 450.
The alternating Node replay after the first minute took 1.102 versus
1.118 ms median and 1.662 versus 1.724 ms p95 per update for columns,
volume and weather map combined, excluding the common air solver and
GPU. Neither a short timing pair nor the one full run rules out rare
stalls. The previous M65 cockpit flight had 442 / 11 intervals above
40 / 75 ms on a different track and working tree.

375 automated checks and the production build passed on Node 22.23.5.
All 127 pre-edit atmosphere, rendering and benchmark hashes and all
24 pinned hashes matched. No frozen reference was regenerated.
