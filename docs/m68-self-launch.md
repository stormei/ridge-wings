# M68 · AS 33 Me self-launch

Choose **Self-launch · Cold & dark** at Bjorli. Use the right-hand coach or
the matching cockpit controls. Open **Checks & controls** for current states
and alternate controls. The existing electric runway start and airborne
starts remain available. R restarts the exercise and clears unsaved notes.

## What the exercise covers

1. Cold start places the glider on the selected runway with the wheel brake
   held, canopy opening, harness loose, supplies off and motor stowed.
   Shutdown is available when stopped with the mast down and propeller still.
2. Main and reserve buses feed separate flight and COM selectors. The radio
   breaker and CU-34 circuit are independent. The LX9070 uses its existing
   startup and profile/elevation screens. Low-voltage bus selection is binary.
   Only the simulated drive pack tracks usable charge.
3. Deployment needs a secure canopy and a live drive. Positive power waits for
   full extension and brake release. Power down and stow use the existing
   propeller rundown, indexing, mast drag and 18 Ah drive model.
4. Hover readouts include switch positions, electrical sources, motor demand
   and ventilation. Drag the flap grip vertically through detents or scroll.
   Drag the trim knob for fine movement.
5. Use the white handles or K to close, lock, then unlock and open while
   parked. The emergency releases are separate. The lock is a logical state
   using the existing canopy animation. Window and nozzle remain adjustable.
6. The coach shows flap, trim, airbrake and gear state. Ground retraction is
   inhibited. Use G for gear, comma/period for flaps, Page Up/Down for trim,
   A/Z for airbrakes and B for the wheel brake.
7. The guided sequence reads live controls. Confirm stick, rudder, trim, flap
   and airbrake checks yourself. That confirmation is a pilot acknowledgement.
   The coach does not measure full control travel.
8. The existing local seat height and backrest preferences carry over.
   Choosing takeoff assistance saves the preference in this browser. Automatic
   handover leaves that preference unchanged.
9. The runway direction uses the wind component. Optional help uses only
   elevator, ailerons and rudder at 120 Hz. Arrows, Q/W or more than 20%
   analog input transfer control, as does full stow. The pilot decides when
   to cut power and flies the approach and landing. Wheel brake demand is
   capped at 30% above 1 m/s in this exercise to avoid pitching over.
   Sustained ground contact starts rollout. Stop before shutting down.
10. **Pilot evaluation** exports a local JSON file with experience, score,
    notes and simulated events. No data is submitted. Save before ending.
    Review control reach and movement, startup order, tracking, rotation,
    climb, stow, sound and braking with an experienced AS 33 pilot.
    Independent pilot assessment remains open.

## Scope

This is a simulator exercise based on the [existing cockpit](as33me-v1.md)
and [manufacturer aircraft overview](https://www.alexander-schleicher.de/en/flugzeuge/as-33/).
The sequence, interlocks, timings and assistance are simulation choices.
No serial-specific approved checklist or pilot sign-off was available.
Do not use this guide to operate an aircraft. No changes to the aircraft
XML, mass, aerodynamic coefficients or model assets. Use light wind for
evaluation. Stronger crosswinds can cause substantial lateral deviation
before the rudder becomes effective. Assistance holds heading after liftoff
without terrain avoidance or automatic landing.

## Verification

- Run `node --test tests/m68-launch.test.mjs` for interlocks, takeover,
  contact debounce, and the 120 Hz JSBSim run. It uses a flat extended
  surface, Bjorli geometry, 1.2 m/s quartering wind and scripted braking.
  The landing checks contact and stopping beyond the runway, without a
  simulated traffic circuit.
- Run Vite and set `M68_URL=http://127.0.0.1:4173/ node scripts/m68-check.mjs`
  (use the active port). Chrome exercises cold start, ventilation, LX,
  deployment, assisted departure, gear, climb, cutoff, stow, evaluation
  export and restart. Screenshots go into a new ignored tmp directory.
  The scripted cutoff is a test trigger only.
- Run `node scripts/m66-check.mjs` and `npm run build`. The M66 shared
  game.js changes are expected. No M66 reference captures were replaced.
