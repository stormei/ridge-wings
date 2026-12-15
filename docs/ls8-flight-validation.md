# LS8 flight-model validation — 17 September 2026

## Reproduce

- `npm run test:ls8`: integration regressions for behaviour already verified.
- `node scripts/ls8-flight-suite.mjs`: JSON measurements from 13 deterministic scenarios.
- `npm run audit:ls8`: same audit, non-zero if acceptance checks fail. Now passes.

Tests load the actual deployed LS8 XML into JSBSim WASM, with calm air,
15 m wings, gear up, 4,913 ft starting altitude, 352.95 kg dry mass and
the game's -0.42 neutral elevator. Normally 120 Hz. No renderer, weather,
gamepad, camera motion, control assistance or altitude hold is involved.
Commands are prescribed test inputs, not the browser's input-smoothing layer.

## Original findings before correction

| Test | Observed result | Assessment |
|---|---|---|
| Balanced dry launch, 120 seconds | 0.30° pitch range; late mean 46.73 KCAS, 0.87 m/s sink | Launch regression passes, not proof of dynamic stability |
| Elevator -0.50 for two seconds, then neutral; 240 seconds | Pitch range grows from 7.20° (15–75 s) to 11.82° (last 30 s) | **Fails settling criterion** |
| Same disturbance at 60 / 240 Hz | Late ranges 12.54° / 11.46° | Persists under timestep refinement; not just rendering or coarse stepping |
| Start at 55 KCAS then hands off | Up to 54.03° pitch range over 240 s | **Unacceptable large oscillation** |
| Nose-up / nose-down trim | Late means 45.64 / 48.24 KCAS | Correct direction; not settled polar measurements |
| Full airbrakes, 10–90 seconds | Mean sink 1.93 m/s versus 0.86 clean, measured 40–80 s | Correct qualitative direction; not a same-speed performance comparison |
| Add 150 kg wing water | Mass 502.95 kg; launch pitch range 35.32° | Mass works; **dry initialization unsuitable for this load** |
| Also add 5 kg tail water | Mass 507.95 kg; CG moves aft | Qualitative mass/CG response only, not approval of this loading |
| Slow pull to model CL-peak alpha then unload | Later large oscillations recur | Recovery/stall behaviour not validated |

Pitch ranges are peak-to-peak, not +/- amplitudes. Acceptance thresholds
are engineering goals for this game, not published LS8 damping limits.
Growing oscillations also occur without any user input after the disturbance.
The existing balanced-launch fix therefore did **not** solve general stability.

## Real-aircraft reference and remaining work

DG Flugzeugbau's [LS8/LS8-a/LS8-18/LS8-b flight manual, June 2016,
section 5.2.2](https://www.nil.fi/sites/default/files/FM-LS8.pdf) gives 15 m
stall references of 37 KIAS clean and 39 KIAS with airbrakes at 384 kg;
at 525 kg these are 45 and 47 KIAS respectively. This is not the LS8-s manual.
Our dry test mass differs, and the harness reports CAS, not the manual's IAS.
Do not compare the minimum speed of an oscillating trajectory directly to
those level-flight stall speeds.

Next correction: investigate the imported pitching moments, CG/reference
locations and aerodynamic derivatives, with the disturbance test as the
acceptance gate. Do not simply add camera smoothing, speed hold or arbitrary
strong pitch damping to hide it. Then solve launch equilibrium per mass/CG,
and validate a quasi-steady speed/sink polar and near-1g stall approaches at
the reference weights. Tail-water loading limits require separate validation.

## Correction and retest

Changed the deployed model's aerodynamic pitch-rate derivative Cmq from -17
to -30. This is still the native dynamic-pressure-scaled aerodynamic moment,
not a pitch/airspeed controller or a direct angular-velocity clamp. Signs,
static pitching moment, elevator authority and lift/drag tables are unchanged.
The [JSBSim control-modelling reference](https://jsbsim-team.github.io/jsbsim-reference-manual/user/concepts/flight-control-and-systems-modeling/)
documents this nondimensional rate contribution to pitching moment.
The value is an empirical simulator calibration, **not measured LS8 data**.
Sensitivity runs at -17/-30/-50/-80 gave late disturbance ranges of
11.82/0.89/0.065/0.005 degrees; -30 preserves a gradual decay rather than
the nearly dead response of the stronger candidates.

Added a bounded initial-condition solver in `ls8-launch-trim.js`. It solves
body-axis forward/vertical acceleration and pitch acceleration for CAS,
alpha and descent angle at neutral elevator. It uses the actual loaded model,
not a square-root weight correction that ignores tail-water CG changes.
Repeated zero-time `runIc` evaluations settle derivative history before each
finite difference. It only runs on launch/reset. On failure it restores the
finite fallback and reports non-convergence through the canvas diagnostic and
browser console. No force or feedback is added during flight.

| Retest | Result |
|---|---|
| Dry solved launch | 0.012° pitch range over 120 s |
| Small pitch disturbance | Early 4.49° → late 0.89° peak-to-peak |
| Same disturbance, 60 / 240 Hz | Late 0.93° / 0.87° |
| Faster release | Early 17.82° → late 3.55° |
| 150 kg wing-water launch | 0.022° range; 63.56 KCAS equilibrium |
| 150 kg wing + 5 kg tail launch | 0.017° range; 55.83 KCAS equilibrium |
| Loaded disturbance | Early 4.75° → late 1.05° |

All seven audit acceptance checks now pass. There are 14 scenarios, including
the added loaded-disturbance test. Startup speeds differ with CG because the
same elevator neutral is retained; this is not automatic pilot trim.

Stall exploration was extended to 300 seconds. It is not a standardized
near-1g stall-speed test; spin, polar and real-aircraft recovery fidelity are
still **unvalidated**. Browser handling, turbulence, turns and landing also
remain outside this deterministic audit. These results address the two
reported failures, not full LS8 certification or a match to every real loading.
