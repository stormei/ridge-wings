# PA-18 Super Cub — initial flyable integration

This note describes the earlier flyable integration. The Babylon planner lists the gliders and Eurofox 2K. A legacy `/?location=bjorli&aircraft=pa18` link returns to flight setup. The Cub model, preview module and JSBSim checks remain in the repository. Run `node --test tests/aircraft-selection.test.mjs tests/pa18-preview.test.mjs tests/pa18-flight.test.mjs` to verify routing, the exported variant and the flight model.

## Controls

- A / Z: increase / decrease throttle; gamepad throttle also supported.
- Arrow keys: pitch and roll; Q / W: rudder.
- [ / ]: flaps, 0–50 degrees.
- Page Up / Page Down: nose-down / nose-up pitch trim.
- Hold B: both wheel brakes.
- C: cockpit / external view; mouse wheel: zoom; R: reset in flight.

Airborne starts use JSBSim full trim for the launch altitude, with pitch,
roll and yaw trim retained. Changes in power/flaps require pilot retrimming.

## Implemented

FlightGear PA-18 geometry, bush wheels, smooth skin normals, original textures,
Cub-specific fabric/paint/rubber materials, LS8-derived inside/outside glass,
one-shot cockpit reflection capture, self-shadowing and terrain shadow proxies.
Original XML pivots/interpolation drive primary analog instruments, stick,
rudder, elevator, ailerons and flaps. RPM drives the propeller/blur and a modest
recorded Piper piston-engine sound. No glider-only gauge overlays or vario beeps.

The propeller integrates JSBSim engine RPM, with a continuous solid-blade to
shutter-blur transition and a soft rotation-averaged disk at flight RPM.
Engine audio uses two endpoint-crossfaded sections of a real Piper run-up,
crossfaded by RPM/load and pitch-shifted with actual RPM. Cabin playback is
quieter and low-pass filtered. The source does not identify its exact Piper
variant or engine; it is not a verified PA-18/O-320 recording. The 2200 RPM
sample reference is an artistic calibration, not measured source telemetry.
Recording levels and selected steady sections were inspected numerically;
in-game subjective listening remains necessary on the user's audio system.

## Flight model scope and provenance

Derived from wlbragg/J3Cub revision 7d9c8d34ffd24aaaab7f1448cd14573d16f3d26e.
Rebuild with `python3 scripts/prepare_pa18_fdm.py`; the retained source subset
and GPL notice are in `assets/source/flightgear-pa18`. The script documents
each adaptation: one Lycoming O-320 150 hp engine, matching fixed-pitch prop,
PA-18 aerodynamic/control switches, bush-wheel mass/drag, front-seat pilot,
direct wing-tank feeds, fixed taildragger contacts. FlightGear's Nasal-dependent
engine multiplexing, fuel-transfer, icing, damage and alternate gear systems
are not executed. This is **not** the Cessna FDM renamed.

The upstream shared J-3/PA-18 model calls itself ALPHA and retains provisional
mass/aerodynamic data. This port is playable, not a validated PA-18 training
simulation. Performance, stall/spin behaviour and ground handling need a
dedicated comparison against a PA-18 handbook and pilot feedback. Secondary
avionics/radios and detailed engine-management failures are not simulated.
Procedural engine audio is a placeholder, not a recorded Lycoming soundset.

## Verification

`node --test tests/pa18-flight.test.mjs tests/pa18-preview.test.mjs`
checks real WASM loading, 30 seconds of stable calm-air trimmed flight, fuel
consumption, throttle thrust response, full flap travel and control outputs,
plus exported animation metadata and runtime pivot interpolation.
Cockpit/exterior views and keyboard throttle/flaps were also checked in-browser.
