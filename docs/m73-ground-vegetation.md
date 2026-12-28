# M73 · Bjorli ground vegetation

M73 extends the grass prototype described in [M72](m72-landing-practice.md).
Use `/?location=bjorli&aircraft=as33me&cloudMode=m66&m73=1` for the cold
start and landing exercise. The improved verge also appears in normal
Bjorli flights. Use `m72=1&m73=0` for the prototype or `grassdetail=0`
to suppress the verge. The M72 gravel shoulder is retained in landing practice.

## What changed

- Grass uses a permanent base within the active area and a denser layer
  close to the eye. Each 25 × 18 m section combines 27,200 tapered
  blades with 6,336 staggered tufts. Each tuft uses three angled cutouts
  with a shared procedural texture of 185 curved strokes. Low leaves cover
  the soil and taller leaves maintain a broken silhouette. Three base geometries, two
  flora geometries and one fill geometry are shared along the runway.
- Local east and north wind components bend the grass in runway coordinates.
  Phase varies along the field. This is a section-wide shear with fixed
  ground points. Individual stems have no independent physics.
- The outer strip adds yellow, white and pink flowering weeds and small
  willow-like shrubs. These are procedural interpretations of a summer
  meadow. They do not represent a botanical survey.
- Standalone gravel from M72 is supplemented with uneven stone crowns
  and exposed soil extending into the grass. Variable spacing and a
  ragged edge break up the asphalt-to-turf boundary.
- Dark roots, graduated tips and low contact shadow patches beneath shrubs
  suggest occlusion. There are no new shadow maps or moving sun shadows
  per blade. The existing aircraft shadow remains independent.
- Swaths vary blade height and colour across the maintained width. A
  compressed wheel path follows the grass practice line on each side.
  These marks are static. The opening for apron access spans runway-local
  275–375 m, restoring two 25 m sections beside the original exclusion.
- The forest already has multiple levels of detail. Near the field at low speed the
  transition distance scale increases by 24% before the forest's existing
  adaptive factor and limits. It activates below 8 m/s and returns to normal above 12 m/s. User tree settings are retained.
- The frame budget uses a smoothed maximum of frame interval and recent GPU
  pass timing from the existing renderer when available. Readings expire
  after 2.5 seconds. Frame pacing alone works when GPU timing is unavailable. Above 21 ms the second layer contracts and
  below 18 ms it expands more slowly. At rest the extra layer reaches
  28–39 m from each section centre even under load. It contracts to
  12 m during fast rolls. Speed trims the extra density from 5 to 19 m/s. Base grass extends 54–68 m. Vertical distance counts double.
  At 34 m above the runway there are no visible verge meshes. Geometry
  stays allocated. The normal flight profiler keeps its own sampling cadence.

All geometry is local to the runway. There are no changes to contact,
wind simulation, controls or the AS 33 flight model.

## Verification

Run the Vite server on port 4175 or set M73_URL to its root URL.
Each browser check writes to a fresh ignored directory under tmp.

```sh
node --test tests/bjorli-verge.test.mjs tests/m7[12]-*.test.mjs tests/babylon-scenery-*.test.mjs tests/aircraft-ground-shadow.test.mjs tests/bjorli-ground-*.test.mjs
npm run build
node scripts/m73-check.mjs --baseline
node scripts/m73-check.mjs
node scripts/m73-check.mjs --live
```

The automated check flies the cold-start sequence through liftoff in the
cockpit, resets, starts an assisted dry Runway 30 final in a 10 kt right
crosswind, switches to chase after 2.2 seconds and waits for a full stop.
Use `--landing` for the approach alone. Timing uses consecutive animation
callbacks within each displayed phase. These are observed browser rates
and 95th percentile intervals, not isolated GPU costs. The live option
opens a side view for inspecting the grass and apron.

### Initial M73 measurements on Apple M5, Chrome WebGPU, 1440 × 900, AS 33 Me, M66 clouds

The comparison uses the earlier static meadow as baseline. Its initial
landing run retained a reference to a detached phase indicator on restart.
The baseline landing was repeated separately with the corrected phase
reader. Its takeoff figure comes from the initial flight. A first enhanced
version measured 46 FPS on takeoff. The final version reuses existing
renderer samples and reduces nearby detail at speed.

| Phase | First baseline FPS | M73 FPS | Repeat baseline FPS | M73 p95 ms |
|---|---:|---:|---:|---:|
| Takeoff roll | 59.4 | 49.7 | 46.7 | 33.4 |
| Final | 41.2 | 35.3 | 32.3 | 50.0 |
| Flare | 47.7 | 43.4 | 44.3 | 33.4 |
| Rollout | 51.1 | 48.0 | 48.8 | 33.4 |

The repeat used a complete launch, reset and landing immediately after the
optimized run. Variation between baseline runs prevents a precise estimate
of the added cost. M73 remained slightly slower than both baselines in
flare and rollout. Headless Chrome measurements do not guarantee the same
timings at desktop resolution. Separate GPU cost was not measured.

M73 touched down 113 m in at 56.9 kt IAS with a 1.0 m/s sink rate and
zero bounces. It stopped after a 246 m roll with a maximum lateral offset
of 4.5 m. These numbers describe this simulated exercise only.

### Denser ground cover

The initial measurements above predate the tuft cutouts. At the lowest
quality the eye on the runway centreline was farther from both grass tile
centres than their 12 m fill radius. The revised range keeps close grass
visible while parked. Colour, height, lean and dry patches vary across
the swaths. Fine leaves are cutouts and can look flatter at steep angles.

In headless Chrome on the same M5 at 1440 × 900, switch to chase, orbit
towards the hangars and zoom out one step, then orbit to the opposite
side. Each sample covers 150 animation callbacks with the adaptive setting
at minimum. The earlier field-side view measured 48.3 FPS and the revised
view 48.6 FPS. On the apron side the corresponding rates were 51.7 and
52.9 FPS. These short samples cannot resolve small performance differences.

The revised automated flight measured 49.4 FPS on the takeoff roll,
35.7 on final, 46.3 in the flare and 49.0 on rollout. The corresponding
p95 frame intervals were 33.4, 49.9, 33.4 and 33.4 ms. No GPU samples
were reported in this run. Adaptation used frame pacing. The landing
again recorded 56.9 kt IAS, zero bounces and a 246 m rollout.

## Reusable windsock

Bjorli now mounts a moving windsock at the original club mast location.
In another airfield import `createWindsock` from
`src/scenery/airfield/windsock.js` and attach the returned root to an
upright, metre-scale parent. The position is the pole foot in parent
coordinates. The air sampler receives the world swivel position, including
ground elevation and mast height.

```js
const sock = createWindsock({height: 4.8, length: 2.4, diameter: 0.6, fullKnots: 15});
sock.root.position.set(x, ground, z);
airfield.add(sock.root);
// Each visible frame, using the simulator clock in seconds
sock.update(simSeconds, point => weather.sample(point, false));
// When removing a standalone installation
sock.dispose();
```

An owning scenery hierarchy that disposes all child resources can handle
cleanup itself, as at Bjorli. Wind components are east and north in m/s
toward the destination. Positive world Z points south. A meteorological
wind **from** the west sends the fabric east. The horizontal flow at the
mast includes local shelter and gusts. During assisted or manual final
practice the runway exercise supplies the same fixed vector to the aircraft
and windsock. The sock is independent of aircraft speed and altitude.
Sampling is capped at 10 Hz near the field. Normal simulation pause holds the pose. The M73 weather editor
advances a separate visual time offset while parked and refreshes the
local air sample without stepping the flight model. The fabric sways
in light wind, with the loose-fold motion falling to zero in calm air.

The direction response and full extension use the 3 kt and 15 kt benchmarks
in [FAA AC 150/5345-27F](https://www.faa.gov/documentLibrary/media/Advisory_Circular/150-5345-27F-Wind-Cone.pdf).
The mast dimensions and response curve are simulator assumptions. A damped
swivel follows the shortest turn. Squared axial speed drives inflation with
separate fill and collapse times. Thirty fixed-length segments approximate
gravity droop, flattening, folds and flutter. The stripes are visual markings.
This is an approximate visual indicator without a calibrated fabric model,
vertical draft response or certified speed accuracy.

Run `node --test tests/airfield-windsock.test.mjs tests/bjorli-airfield.test.mjs tests/bjorli-ground-changes.test.mjs`.
In a temporary Chrome WebGPU close-up at 1440 × 900, a 270° wind setting
at 0, 7 and 26 kt yielded about 0.23, 1.73 and 5.57 kt at the swivel.
Changing the direction to 90° at 26 kt reversed the cloth with 5.56 kt
at the swivel. Actual local samples vary with terrain and weather.
The Runway 30 right-crosswind exercise supplied 15 kt and the sleeve reached full extension in the same close-up.


### Checking wind from the parked glider

Press **O** in M73 preflight. A close-up of the mast opens beside the
weather controls on desktop displays at least 960 CSS pixels wide. The
readout below Wind speed shows local speed and the direction wind comes
from. The tail points downwind. Surface drag and local gusts can produce
a much smaller value than the weather setting. Resume restores the
previous view. The separate **Windsock** button holds the close-up until
you return to the glider or release the brake.

Runway 30 landing exercises keep their prescribed steady wind and label
it as fixed in the editor. The landing selector takes effect on starting
the exercise. Use preflight for live weather adjustments.

Run `node scripts/m73-check.mjs --weather` to check the visible controls
without injecting a camera or weather samples. Use
`node scripts/m73-check.mjs --live --windsock` for interactive inspection.
