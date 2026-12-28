# M72 · Bjorli landing practice

Open [M72](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1)
on the active Vite port. Choose **M72 · Set up landing practice**. The
glider waits on the runway while you select conditions. **Start final**
starts immediately, 620 m before runway 30 at 50 m above field elevation.
Choose **Manual from start** or take over using the stick, rudder or brakes.
R repeats the active setup. A/Z adjust airbrakes, B applies wheel brake,
Q/W steer left/right and C switches view. Open **Runway 30 · Landing setup**
to change the next run. Save the pilot evaluation before restarting.
The M71 URL and normal start remain available separately.

## What changed

The M71 baseline already used 120 Hz JSBSim wheel contact, steering,
progressive brake pressure, tip scrapes, bounce counting, a wing runner
and an assisted landing. The initial 21 ground, launch and AS 33 checks
passed. M72 adds the following in the Bjorli Me exercise.

1. Final uses steady wind from the selected direction. Runway 30 stays
   fixed for headwind, tailwind and either crosswind. The approach starts
   crabbed on track. Assist transitions toward a sideslip and aligns the
   nose as it flares. JSBSim resolves yaw and tyre forces. This repeatable
   drill suppresses local lift and wing thermal forcing during final.
2. A span-based induced drag reduction fades to zero at 9 m AGL.
3. The exercise loads a more compliant main spring (8300 lb/ft) and damper
   (950 lb per ft/s) in memory. Peak compression comes from the main wheel.
   Recontact after more than 80 ms off the wheel at speed counts as a bounce.
4. With the main wheel loaded, commanded roll authority falls from full
   at 37 kt IAS to 35% at zero, in addition to aerodynamic pressure loss.
5. A dragging tip adds a signed yaw moment up to 185 lb ft and rolling
   resistance. A turn past 55° with a scrape or rapid yaw flags a possible
   ground loop. Deliberate sharp turns can also trigger this indication.
6. Dry, wet and grass use relative brake and steering gains of 1, 0.61
   and 0.82. Grass also increases rolling resistance. Wet pavement is
   a grip and appearance preset independent of rain. The grass target
   is a simulated parallel lane 14 m right of the centreline.
7. The existing audio and controller paths add a touchdown transient,
   wet rolling hiss and fine vibration, and directional scrape noise and
   trigger signals. Controller hardware and immersion settings affect output.
8. The M71 bevel remains. M72 adds a deterministic gravel fringe and cut
   grass along the runway, leaving space near the apron entrance.
9. Standard, slow and fast approaches use different entry speeds and
   assisted targets. Late flare and abrupt flare deliberately mishandle
   the final metres under assistance. The abrupt profile closes the
   airbrakes and commands back stick. No rebound is scripted.
10. The coach and exported review include first-contact IAS, sink,
    heading error, lateral offset, surface, distance from threshold,
    bounces, roll distance, peak compression and widest deviation.
    An excursion stays flagged after returning within the 12 m target lane.

These are estimates for simulator practice. They have not been calibrated
against real Me landing records. The stored airframe, high-altitude polar
and regional lift model are unchanged. The grass lane is a practice target,
not a survey of actual landing suitability. Terrain outside the graded strip,
damage and gear-up landings are outside this comparison.

## Reproduce

- `node scripts/m72-landings.mjs` runs 15 assisted flat-ground WASM
  landings with the Me model, fixed wind and rate-limited inputs. Output
  goes to the console. The assertions cover contact, stop, recovery,
  relative rollout and bounce behavior. Both 15 kt cases report excursions
  separately from the normal-case checks.
- `node --test tests/m72*.test.mjs tests/m71*.test.mjs tests/m68*.test.mjs tests/as33*flight.test.mjs tests/gamepad-feedback.test.mjs tests/*airflow*.test.mjs tests/m67*.test.mjs tests/pilot-head.test.mjs tests/scenery-surfaces.test.mjs tests/runway-surface.test.mjs tests/input-settings.test.mjs`
- `M72_URL=http://127.0.0.1:4175/ node scripts/m72-check.mjs` checks Chrome
  with rendered terrain. Captures and evaluation JSON go under ignored tmp.
  Add `--live` to leave the setup open for manual evaluation.
- `node scripts/m66-check.mjs` and `npm run build`.

### Measured headless results

All 15 stopped. The two 15 kt runs exceeded the 6 m half-width during
rollout. The assist ran out of directional control. This result describes
the simulated controller and does not establish an aircraft wind limit.

| Case | IAS kt | Sink m/s | Roll m | Max offset m |
|---|---:|---:|---:|---:|
| calm | 57.13 | 0.73 | 259.08 | 0.02 |
| head | 56.97 | 0.71 | 194.1 | 0.02 |
| tail | 57.25 | 1.27 | 305.16 | 0.01 |
| right5 | 57.06 | 0.74 | 249.21 | 2.07 |
| left5 | 57.08 | 1.1 | 252.56 | 2.06 |
| right10 | 56.87 | 1.02 | 245.71 | 4.45 |
| left10 | 56.86 | 0.82 | 240.7 | 4.37 |
| right15 | 56.7 | 1.29 | 239 | 40.66 |
| left15 | 56.68 | 1.12 | 239.04 | 40.24 |
| slow | 55.19 | 1.09 | 241.21 | 0.02 |
| fast | 60.64 | 1.21 | 277.96 | 0.01 |
| hard | 58.42 | 2.06 | 247.12 | 0.01 |
| bounce | 62.12 | 1.65 | 334.11 | 0.01 |
| wet | 57.13 | 0.73 | 338.44 | 0.02 |
| grass | 57.13 | 0.73 | 255.93 | 0.02 |

### Browser verification

Chrome at 1440 × 900 completed a guided right 10 kt dry landing and
exported the pilot review. The main wheel touched at 56.87 kt IAS,
1.02 m/s down, 112.59 m past the threshold and 2.17 m left of centre.
The run registered no bounce, 39 mm peak compression, one wingtip scrape,
4.45 m widest deviation and 245.70 m of rollout. It stopped on pavement.
A restart with left 10 kt, grass, fast and manual selected kept assist off.
Physical grip and trigger output was not measured. All 102 focused tests
and the production build passed. The M66 frozen files and air checks matched,
with the shared game integration flagged for review as expected.

## Xbox surface feedback

Select a surface and press **Test roll · 19 kt** to compare without an
approach. Press R to repeat. The selected profile also applies on
**Start final**. Asphalt produces a smooth hum, concrete adds expansion
joint pulses every 5 m, gravel excites the fine motor in irregular patches
and grass produces slower heavy bumps. The profiles use simulated distance
and speed, fade at walking pace and stop off the ground. Touchdown, brake,
scrape and motor cues mix separately. The existing ground feedback,
controller intensity and device vibration settings still apply.

The concrete and gravel selections are haptic simulations over the paved
strip. They retain dry braking physics and the original runway artwork.
Unspecified paved airports default to asphalt, grass fields and off-strip
travel use grass. These are approximate patterns, not measured surfaces.

Run `node --test tests/m72-rumble.test.mjs tests/gamepad-feedback.test.mjs`
and `M72_URL=http://127.0.0.1:4175/ node scripts/m72-rumble-check.mjs`.
A simulated Xbox actuator in Chrome measured mean heavy/fine commands of
0.062/0.101 for dry asphalt, 0.078/0.045 for concrete (0.209 heavy peak),
0.132/0.246 for gravel and 0.215/0.057 for grass over three seconds per run.
Motor command amplitudes depend on settings and frame timing. Physical
motor response was not measured.

### Parked tree shimmer

At rest on wheels, use centred landscape samples. The four-frame raster offsets can alternate between leaves and background where depth rejection prevents history reuse. Fade offsets back in smoothly from 0.1 to 1.5 m/s ground speed. Airborne and explorer views retain full sampling. History, head movement and flight dynamics stay enabled. Fine edges can still alias during a pan.

Check with `node --test tests/babylon-scenery-*.test.mjs` and `npm run build`. In Chrome WebGPU at 1440 × 900, park the AS 33 Me at Bjorli, switch to chase and orbit toward the hangars. Across 24 frames, mean absolute consecutive green-channel change in rows 350–399 fell from 4.48 to 0.81 on an 8-bit scale. This mixed forest and hangar strip measures local variation, not frequency. `node scripts/m66-check.mjs` flags the intentional scenery-resolve.js source change and shared game.js change. All eight assets and four air checks matched. The frozen baseline remains unchanged.

### Bjorli near-ground grass

Bjorli flights now draw static, opaque grass clumps along the runway. Use
`grassdetail=0` to disable them. Three deterministic meshes are shared by
25 m sections. Roots intersect the flattened terrain at its 4 cm visual lift.
The outer verge grows taller past 11 m from the pavement edge. The apron
entrance stays clear. Density and colour are artistic approximations.
The visual meshes have no effect on ground contact or aircraft dynamics.

Section height fades over 30–68 m from its centre with vertical distance
weighted twice. At 34 m above the field all sections are hidden. The geometry
remains allocated. Each visible section contains 38,000 triangles.

Check with `node --test tests/bjorli-verge.test.mjs tests/babylon-scenery-*.test.mjs`
and `npm run build`. In headless Chrome WebGPU at 1440 × 900 on Apple M5,
park the AS 33 Me in M72 preflight and orbit toward the hangars. Four
alternating 80-frame samples with five sections enabled or hidden yielded
57.1, 55.8, 60.0 and 60.0 FPS respectively. These are animation callback
rates in a single view. They do not establish GPU cost during a rollout
or at full runway coverage. Inspect the verge in low side views for gaps
and compare the same camera with detail disabled.
