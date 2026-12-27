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

Use mean local wind from the atmospheric ridge and valley flow at both
ends of each section, in metres per second east and south. Reuse a wind
sample for 7–10 seconds or 60 m of core motion. Subtract accumulated
wind displacement at entry and add it back at exit. A change in wind
therefore acts on the portion of the journey after that change.
The travel speed is 80% of the mean core strength with a 0.55 m/s floor.

Compare the predicted arrival with the observed same-site core. The
Gaussian overlap uses the two radii in quadrature and adds 25% of the
estimated drift distance in quadrature along the wind. This allowance
models uncertain rise time. Crosswind separation receives no such
allowance. Test atmospheric terrain clearance at endpoints and the
midpoint. A missing or blocked section breaks transport there. Its
replacement has to refill before passing fresh supply.

At the cap the same overlap constrains the location and strength of
fresh condensation. The existing net thermal reading, packet supply and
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
npm run build -- --outDir tmp/vision/m66/build
```

All 20 focused checks passed with Node 22.23.5. The build succeeded.
The checks include pulse travel, wind shear and changes, an intervening
ridge, interrupted supply, condensation and a paired Bjorli air sample.
The 24 pinned atmosphere and baseline hashes matched. All 126 recorded
atmosphere, Babylon, cloud renderer and benchmark files matched their
pre-M66 hashes. The route harness accepts `--m66`. No M66 browser
flight, visual inspection or frame timing was run.
