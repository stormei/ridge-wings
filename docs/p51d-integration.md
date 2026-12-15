# P-51D integration

The P-51D is selectable alongside the ASK21, LS8 and PA-18. It starts airborne
with a running engine, gear up and flaps retracted. It is an unarmed aircraft
for civilian flying/racing experiments, not a combat implementation.

## Original artwork

FGAddon revision 21680 supplies the complete exterior, vintage cockpit,
instrument models/textures, seat, pilot and canopy. The 14 MB GLB contains
495 imported meshes. Original normal maps, markings and authored gauge scales
are retained. Materials use the existing aircraft/cockpit lighting, reflection,
canopy-transmission and instrument-glass pipeline. The panel has not been
replaced by procedural glider gauges. Original texture resolution still sets
the artwork ceiling; visual parity with the extensively refined gliders is
not a demonstrated photorealism claim.

## Flight dynamics and limitations

The real-time WASM JSBSim simulation loads the P-51's own aerodynamic tables,
mass/inertia, flight-control channels, hydraulic landing gear, flap schedules,
Merlin/Packard V-1650-7 engine data and four-blade propeller CT/CP tables.
Fuel is consumed, power produces thrust and controls affect the simulated
airframe. A pilot and two wing tanks are loaded; weapons/store mass is zero.

This is a **browser adaptation**, not a byte-for-byte FlightGear simulation:

- FlightGear property names are bound to standalone JSBSim properties. Legacy
  property-valued switches/gains/clipping are expressed as equivalent functions
  supported by the bundled WASM parser.
- FlightGear's Nasal-dependent custom autothrottle, mixture, cooling and engine
  management systems are replaced by standard JSBSim throttle/mixture and
  automatic supercharger staging. Cold start, failure logic and interactive
  cockpit switch operation are not implemented.
- Idle RPM is 650 instead of the source 130. The propeller's effective Ixx is
  provisionally 500 rather than 50 slug-ft². The bundled native engine-start
  steady-state initializer takes 0.5-second steps; the original inertia makes
  it oscillate to zero RPM. Extra inertia stabilizes initialization but slows
  engine/propeller transients. A better initializer is required before claiming
  accurate transient engine behavior. Original source values remain retained.
- Oil temperature/pressure and RPM/MP gauges use actual JSBSim values. Coolant
  temperature is a cylinder-head-temperature proxy; fuel-pressure indication
  is a running-engine proxy. These are not a full Merlin cooling/fuel system.
- Several legacy lamps and service functions remain inactive. Cockpit gauges
  animate, but individual switches are not clickable. Gunsight/combat omitted.
- Upstream labels the FDM BETA; neither handling nor published speeds are
  professionally validated. This is entertainment, not flight instruction.

## Controls

Arrows: pitch/roll. Q/W: rudder. A/Z: throttle. Page Up/Down: pitch trim.
G: retractable landing gear. Brackets: flaps. B/Space: wheel brakes.
C: cockpit/chase camera. Mouse drag/wheel: look/zoom. R: restart.

Launch retains JSBSim's solved stick/pedal biases instead of copying them into
the Mustang's differently geared trim-tab channels. Default P-51 gameplay uses
**assisted racing handling**: one progressive stick curve requests angular rate
(maximum requested pitch 16°/s and roll 55°/s). Requested angular acceleration
is limited to 0.65 rad/s² in pitch and 2 rad/s² in roll. A PI controller commands the
elevator/ailerons using measured body rates and airspeed-dependent gains. It
automatically compensates residual power-related roll and arrests rotation on
release. The gliders and PA-18 are unaffected.

The JSBSim pitch-rate damping coefficient is multiplied by 1.7 and roll-rate
damping by 1.4 for gameplay. These are explicitly game-calibrated, not measured
P-51 coefficients. Source FlightGear artwork/data remain unchanged; the
conversion script preserves these adjustable factors in the adapted model.

This is explicit game assistance, not authentic P-51 stick-force simulation.
It never writes attitude or velocity, and retains JSBSim aerodynamic forces,
stalls, engine thrust, gravity and motion. There is no altitude, heading or
wings-level target: a deliberate bank or climb remains after stick release.

## Verification

`node --test tests/p51-flight.test.mjs tests/aircraft-selection.test.mjs`
checks standalone model loading, full trim, 60-second sustained flight with
the gameplay neutral-command handoff, fuel
consumption, throttle/thrust response, gear/flaps, flight controls and gauge
bindings. At 6,000 ft / 220 kt TAS, IAS drift is under 0.1 kt and altitude
drift under 3 ft over 60 seconds in calm-air test conditions. Bank remains
within 0.1 degrees and heading drift below 0.01 degrees. A one-second cruise
keyboard pull/release peaks at about 1.6 G and 4.3 degrees pitch in this test.
`node --test tests/p51-rate-handling.test.mjs` tests the current default's
quarter/half/full pitch and roll demands in both directions, the same input
slew limits as gameplay, release, and 20-second low/high-power changes. Both
body rotation rates settle after release. Earlier `p51-handling` tests retain
the direct-surface tuning experiments as reference, not default gameplay.
Live Bjorli browser verification confirmed keyboard pitch-up/climb and a
right bank, with no continuing left roll observed during that check. This
does not validate stalls, landing, sustained aerobatics or the feel of a
user's physical controller.

Build: `npm run build`. Rebuild textures/FDM with the bundled Python running
scripts/prepare_p51_assets.py; GLB with Blender --background --python
scripts/build_flightgear_p51.py. Corresponding GPL sources and notices must
accompany distribution. See public/models/p51d/ATTRIBUTION.md.
