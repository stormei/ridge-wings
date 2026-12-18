# Controller setup and Xbox vibration

In [Flight setup → Controls](/?setup=1&section=controls), choose Automatic or Joystick / gamepad. Press a controller button while the browser has focus, then choose the controller. During a flight, press **P** and open **Controller** to reach the same input page. Choose **Keyboard** for keyboard-only input. The **Keyboard shortcuts** reference is available in every mode.

- **Button assignments** groups actions by flight and view, aircraft systems and trim. Select an action’s binding and press a controller button. Reusing a button clears its old assignment. While this page is open, mapping a button cannot trigger its flight action.
- **Axes & calibration** shows live inputs and lets you choose axes, reverse their direction and adjust the dead zone.
- **Force feedback** appears when the selected controller exposes compatible vibration through the browser. **Test vibration** sends a 350 ms pulse to both grips and any supported triggers. **Test triggers** appears only if the browser reports trigger support and leaves the grips silent.

Changes save automatically. **Escape** cancels a pending assignment, then returns to input selection on a second press. **Back to input** returns directly.

## Vibration

Set **Vibration strength** from 0% (off) to 100%. The default is 60%. Strength is saved under the controller ID independently of stick calibration and button assignments. Identical controller IDs share settings.

RidgeWings uses the [Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator/playEffect) on the selected gamepad. The [trigger-rumble effect](https://www.w3.org/TR/gamepad/#dfn-trigger-rumble) drives both grips and triggers in one command. RT follows airbrake drag and motor speed. LT adds wheel braking during the ground roll. Both triggers respond to ground roll and touchdown. When trigger output is unavailable or rejected, feedback falls back to dual rumble on the grips. Compatible pads can also work. Browser, OS and connection support vary. It does not apply stick torque or trigger resistance. A completed browser command cannot verify physical motor movement.

## Flight cues

| Cue | Source | Response |
| --- | --- | --- |
| First controller input after launch | First frame with a connected controller and nonzero vibration setting | One 350 ms confirmation pulse matching Test vibration |
| Stick load | Rate-limited pitch, roll and rudder inputs scaled by dynamic pressure | A stronger response at speed, fading as the controls return to centre |
| Sideslip | Sideslip angle beyond 4° and dynamic pressure | Fine vibration that builds with slip in either direction |
| Gear extension and retraction | Actual normalized gear travel | A short thump at either end of travel, stronger on extension |
| Touchdown | Rising edge of JSBSim weight on wheels and last airborne vertical speed | Heavy pulse, stronger with sink rate, with a short bounce guard |
| Runway roll | Ground speed and elapsed time while weight is on wheels | A changing texture that speeds up with travel, quiet below 1 m/s |
| Wheel brakes | Brake command, weight on wheels and ground speed | Stronger heavy grip and LT while braking in motion |
| Changing or sustained loads | Changes in normal acceleration and deviations from 1 g | Short kicks for gusts and a lighter sustained cue in a steady turn |
| Glider airbrakes | Deployed speedbrake position and dynamic pressure | Both grips and RT respond to brake extension and speed |
| Propulsion | Electric drive or piston RPM | Low continuous vibration |
| Stall buffet and stall | Angle of attack and the existing flight warnings | Irregular pulses building from 10.5° with a stronger stall cue |
| Overspeed | Existing VNE warning | Repeating double beat |

These are perceptual cues. The mixer reads JSBSim dynamic pressure in lb/ft² with a reference of 12 lb/ft². A 260 ms moving average of normal acceleration separates short gusts from sustained load. The runway texture approximates distance using ground speed and wall time at normal simulation speed. It does not model a surveyed runway surface. The mixer samples every presented frame, including frames between motor commands. It combines independent signals by root sum of squares before clamping and applying the saved strength. The gains and thresholds are simulator tuning values. The flight model, fixed 120 Hz step and aircraft controls are unchanged. Flight cues renew at most once every 85 ms and expire after 180 ms. The 350 ms confirmation plays once per flight, even if the first button press arrives after takeoff. Pause, loss of focus, hidden tabs, disconnect, reset and controller changes stop feedback. After a rejected grip command, the next attempt waits at least 1.5 seconds. Refocusing or reconnecting starts a fresh session. Missing vibration support leaves input usable.

## Verification

```sh
node --test tests/gamepad-feedback.test.mjs tests/input-settings.test.mjs tests/p51-handling.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run build
node scripts/gamepad-feedback-smoke.mjs
```

The Chrome smoke check injects a virtual Xbox pad in a fresh browser profile. It switches between the pad, a joystick without vibration and keyboard input, checks binding, calibration, disconnects, trigger support and grip-only fallback, then drives the AS 33 Me at Bjorli in Cinematic Free Flight with a launch pulse, moderate roll input, the right trigger, pause, reassignment of the pause button, both in-flight test buttons, resume, strength changes and disconnect. For a physical check, use Test vibration, then fly in calm air and extend the airbrakes with RT. Confirm the vibration increases, stops when paused and returns on resume.

On the AS 33 Me at Bjorli, the virtual controller logged a median strong-motor command of 0.19 during a 1.9-second hold at 55% roll, compared with 0.14 previously, at the default 60% gain. The RT segment gave median grip commands of 0.32 and 0.36 with 0.45 on the right trigger. These are normalized browser commands. Physical intensity depends on the hardware. A separate AS 33 Me WASM gear cycle verified the extension and retraction thumps at the end of each five-second travel.
