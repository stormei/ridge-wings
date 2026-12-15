# Terrain-based soaring weather

Project-owned implementation in `soaring-weather.js`; no additional dependency.
It replaces the camera-relative cloud thermal field for player physics, thermal
navigation hints and AI air motion. Coordinates are east/up/south metres.

## Implemented

- Stable 1.3 km terrain cells each test three possible ground triggers. The
  selected anchor favours locally prominent, dry/open terrain and does not move
  with the camera, aircraft or sun. IDs remain stable for AI and navigation.
- Surface-normal solar exposure, night suppression, cloud-cover attenuation,
  afternoon heat retention, and no triggers on mapped water. Land classes
  distinguish forest, scrub, grass, cultivated ground, wetland and urban heat.
- Cached terrain horizon samples reduce heating behind ridges at low sun.
  Clear sky permits blue thermals but produces no thermal condensation caps.
  Wind-dependent trigger search retains lift under strongly advected columns.
- Independent 11–21 minute life cycles with birth, mature and decay phases.
  Heating controls both usable-source density and lift strength, so morning,
  overcast and late-day conditions change the actual field rather than a HUD.
- Wind-advected, widening and slightly meandering thermal columns. The core is
  elliptical and gently irregular rather than a perfect cylinder, with broad
  compensating sink, surface fade and a smooth cloud-base cap.
- Two-scale terrain gradients for ridge lift, plus rising ground sampled ahead
  of the airflow. Lift can begin just upwind of a ridge rather than only on its
  surface. Upwind obstruction produces lee sink, shelter and turbulence.
- A bounded boundary-layer wind profile and coherent, advected three-axis gusts;
  mechanical turbulence responds to terrain roughness and lee exposure while
  convective turbulence responds to thermal strength.
- 10 Hz field sampling with 0.25 s smoothing before east/north/down air motion
  is written to JSBSim at the physics rate. Player and AI use the same field.
- Terrain anchors are lazily sampled and cached, staggered for streamed DEM
  refreshes, and capped at 1024 cells for predictable cross-country memory use.
  Cloud queries include a wider trigger neighbourhood; the guide fades at its
  distant boundary instead of revealing the edge of the local source search.
- A 96×96 world-space condensation guide links active thermal tops to the
  volumetric cloud density. Developing, mature and decaying cells change their
  footprint and vertical growth; some thermals intentionally remain blue.
  The same guide is shared by the main view, cloud shadows, water reflections
  and aircraft environment captures. Native 3D erosion and lighting remain in
  charge of the final cloud shape.
- Source-specific widths, wind-aligned asymmetric footprints and unequal
  development heights break up repeated thermal caps. A second broad weather
  lookup varies background cumulus coverage and crown heights consistently
  across visible, shadow and reflection passes.

## Not yet simulated / validation limits

This is a reduced-order game model, not CFD or a forecast weather engine.
No resolved rotor vortices, mountain-wave/stability profile, moisture transport,
detailed terrain cast-shadow ray tracing, or measured surface heat flux. Land classes
and mapped water are incomplete outside enriched scenery. Source cadence and
strength remain gameplay tuning parameters rather than forecast values.
Actual airspeed/heading response should be evaluated in longer pilot sessions.

Thermal-linked condensation augments rather than replaces the background cloud
field: this allows ordinary non-lifting and dissipating clouds. The inexpensive
non-volumetric fallback still uses its older procedural cards. Old cloud-linked
diagnostic rings are disabled; the direction hint uses the new field. AI target
selection still refreshes periodically and uses simplified flight dynamics and
terrain clearance, not another JSBSim instance.

The condensation guide enters `sampleWeather` before empty-space rejection,
with a finite base/top envelope, and then passes through native shape/detail
erosion. It never adds density after erosion. The fixed-camera inspection page
at `tests/cloud-near-preview.html` includes below-cloud and crown views and a
thermal-guide toggle to check this independently of aircraft movement.

## Libraries and commercial release

- [JSBSim](https://github.com/JSBSim-Team/jsbsim) is already in use. LGPL permits
  commercial use with obligations; the MIT metadata on the WASM wrapper does
  not remove the underlying engine licence. Review corresponding source,
  notices and library replacement/relinking requirements for the shipped WASM.
- [JSBSim FGWinds](https://jsbsim-team.github.io/jsbsim/classJSBSim_1_1FGWinds.html)
  includes stochastic turbulence models, but is not a terrain-aware thermal
  placement engine. Do not enable a second turbulence system blindly on top
  of this field.
- [FastNoiseLite](https://github.com/Auburn/FastNoiseLite) is MIT and could supply
  noise, with its notice retained. It is not a complete soaring-weather engine.
  Not added: this pass uses a small original deterministic value-noise function.
- [FlightGear](https://www.flightgear.org/about/license/) is GPL. Commercial
  distribution is allowed, but copying its weather engine into a proprietary
  game requires careful licence/derivative-work review. No code was copied.

The existing FlightGear aircraft/instrument assets also require a separate
licence inventory before sale. This weather change is **not** legal clearance
for the whole game; obtain qualified advice on the release package.

## Behavioural references (no source code copied)

- The [FAA Glider Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/glider_handbook)
  is the primary physical/operational reference for thermal life cycles,
  windward ridge lift, lee sink, turbulence and pilot-observable behaviour.
- [FlightGear's public soaring documentation](https://wiki.flightgear.org/Soaring)
  was used as a feature checklist: ground type and sun-facing slopes affect
  thermal likelihood, activity changes through the day, not every source is
  usable, and terrain presampling is needed for ridge effects.
- The [FlightGear weather overview](https://wiki.flightgear.org/Weather) informed
  the design goal that ground, cloud, wind and lift should evolve coherently.
  FlightGear is GPL; its weather source was not copied or translated.
- The official [Condor 2 manual](https://www.condorsoaring.com/wp-content/uploads/2021/09/condor-2-manual-1.pdf)
  was reviewed to keep wind, thermal and turbulence parameters understandable
  to soaring pilots. No Condor code or assets were used.

Tests: `node --test tests/soaring-weather.test.mjs tests/thermal-cloud-field.test.mjs`.
