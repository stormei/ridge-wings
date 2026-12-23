# Controller setup and Xbox vibration

In [Flight setup → Controls](/?setup=1&section=controls), choose Automatic or Joystick / gamepad. Press a controller button while the browser has focus, then choose the controller. During a flight, press **P** and open **Controller** to reach the same input page. Choose **Keyboard** for keyboard-only input. The **Keyboard shortcuts** reference is available in every mode.

- **Button assignments** groups actions by flight and view, aircraft systems and trim. Select an action’s binding and press a controller button. Reusing a button clears its old assignment. While this page is open, mapping a button cannot trigger its flight action.
- **Axes & calibration** shows live inputs and lets you choose axes, reverse their direction and adjust the dead zone.
- **Force feedback** appears when the selected controller exposes compatible vibration through the browser. **Test vibration** sends a 350 ms pulse to both grips and any supported triggers. **Test triggers** appears only if the browser reports trigger support and leaves the grips silent.

Changes save automatically. **Escape** cancels a pending assignment, then returns to input selection on a second press. **Back to input** returns directly.

## Vibration

Use **Enable vibration** to turn feedback off while keeping your **Master intensity**. The default is enabled at 60%. Zero intensity also mutes the device. Both settings are saved per controller ID independently of axis calibration. Controllers with identical IDs share settings. The test buttons are the only source of a 350 ms confirmation pulse.

RidgeWings uses the browser [Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator/playEffect) with no companion software. Chrome on Windows, macOS and Linux must expose a compatible vibration actuator. Support can vary with the controller, connection, driver and OS. If only input is available, axes and buttons continue to work and the feedback page stays hidden. Optional trigger effects fall back to grip rumble on rejection. The browser controls motor magnitudes and duration. Exact frequencies and physical stick torque are outside this API.

## What you should feel

| Situation | Response |
| --- | --- |
| Smooth glide or steady coordinated turn | Quiet, including held controls, uniform lift and constant load |
| Rough air and thermal edges | Short low rumbles from changing normal load, finer vibration from turbulent air and changing wing loading |
| Stall onset and recovery | Progressive fine buffet with slower decay as flow reattaches |
| Touchdown | Low impact scaled by the last airborne descent rate and the gear reaction during the first 85 ms of contact. A 350 ms guard suppresses repeat hits |
| Ground roll | Distance-based texture that increases with ground speed. Paved runways are smoother than grass. Wheel braking adds a left trigger cue |
| Airbrakes | Light buffet and right trigger response from actual speedbrake position and dynamic pressure in flight |
| Propulsion | Subtle vibration proportional to RPM, reaching its modeled maximum at 3,000 RPM |

## Integration and limits

[Flight cues](../src/flight/flight-cues.js) sample JSBSim after each 120 Hz step. The module has no browser dependency. A future flightstick adapter can read the same impact, load, surface, braking, buffet, motor and rough-air channels. [Gamepad feedback](../src/flight/gamepad-feedback.js) mixes them into heavy and light motors and optional triggers. The mixer combines magnitudes by root sum of squares and bounds each output before applying intensity. It renews 135 ms commands at most once every 65 ms of wall time. This limits overlap and lets abandoned commands expire. Pause, loss of focus, hidden tabs, disconnects, reset and device changes stop output. Grip errors cause a 1.5 s retry delay.

The load signal removes a 320 ms moving baseline and ignores deviations below 0.025 g. Air disturbances combine the [turbulence envelope](../src/flight/air-bumps.js) with transient differences in wing loading, wherever differential wing samples exist. Wing flex reads the same signed roll coefficient and normal load. Cockpit pressure sound uses the rough-air envelope. The head follows the existing damped acceleration response with up to 6 mm additional vertical lag for transient load in rough air, inside the existing 20 mm limit. Switching vibration off has no effect on visuals or audio. No haptic output feeds back into JSBSim.

Stall buffet uses a 10–14.5° angle-of-attack ramp and JSBSim stall hysteresis when available. Separation builds with a 90 ms time constant and decays over a 380 ms time constant. Sound follows the same separation estimate. This is a shared approximation across aircraft. Dynamic pressure is in lb/ft². Ground force is upward body-axis gear force divided by weight. Roughness uses runway width, length, heading, local centre and surface type. Outside the runway rectangle the model assumes rough ground, including paved areas without surface classification. These values are simulator tuning choices.

## Verification

Run from the project root with Node 22. Keep preview builds and screenshots in ignored storage.

```sh
node --test tests/{gamepad-feedback,input-settings,m30-flight-air,cockpit-head-motion,airflow-audio,as33-flight,as33me-flight,wing-flex,as33me-wing-flex,p51-handling}.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/haptics/build
FLIGHTLINE_SMOKE_DIR=tmp/haptics FLIGHTLINE_BUILD_DIR=tmp/haptics/build node scripts/gamepad-feedback-smoke.mjs
```

The focused suite passed 58 checks and the foundation suite passed 542 with no skips. They overlap. Two one-second AS 33 JSBSim contact tests at 50 kt and an initial height of 2.6 ft measured peak gear reactions of 2.68 and 6.31 times weight at −1° and −4° initial descent angles. Peak normalized impact before master gain was 0.50 and 0.91 respectively. This checks force scaling in simulation.

Chrome on macOS at 1200 × 800 with a virtual Xbox controller exercised the production AS 33 Me flight at Bjorli. The check covers controls, saved intensity and off state, unsupported joystick input, dual and trigger commands, pause, resume and disconnect. It cannot confirm real motor response or Windows and Linux device support.

[Final M30 tuning and landing checks](m30-flight-air.md#final-tuning-and-return-to-bjorli) cover the quiet-air response, finer gust texture, landing pulse, head pitch lag and matched audio measurements.
