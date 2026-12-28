# M67 · Pilot immersion

## Starting point at df17b0e

The [brief](m67-pilot-immersion.md) targets both standard AS 33 variants.
[M30](m30-flight-air.md) already derives gusts from sampled air velocity and
differential wing loads. Flight cues combine these with JSBSim specific
forces, contact, speed, separation, brake and motor state at 120 Hz.
Wing flex reads Nz and the signed wing coefficient. The electronic and
mechanical variometers and LX use their existing energy and navigation
inputs. Changing their lag to follow head motion would give a false
indication in a pull-up. [M34](m34-pilot-trials.md) already records
flights, weather components and subjective markers. Keep those independent
of simulation control and of the visual pilot's decisions.

The six-axis neck springs missed cable and runway texture. The camera's
positive local horizontal axis points left on the AS 33. Applying a body
right offset directly reversed the intended lateral lag. The old air
mixer had continuous pressure and sideslip but no gear or cockpit hardware
events, and the gamepad polling interval could lose a brief onset.
The existing Me master has pickable stick, pedals, latches, vent, nozzle,
gear, trim, airbrakes, flaps, drive and electrical controls, [LX9070](as33me-lx9070.md)
power stages and detail views. Retain those controls, eye and field of view.
The Es has a different panel. No aircraft geometry or animation changes.

## Evidence and limits

- At 0:06 of [The Hard Way Out of the Alps](https://youtu.be/NfgJzPyXHTs?t=6)
  the panel is low in the view with the yaw string against the sky. A cut
  by 0:08 makes this a framing reference only. The player was muted.
- [Christian Mäx on the AS 33](https://www.alexander-schleicher.de/en/die-as-33-knackt-zum-ersten-mal-die-1000km-marke/)
  describes a quiet cockpit. The [FAA Glider Flying Handbook](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/glider_handbook/faa-h-8083-13a.pdf#page=153)
  relates relative wind sound to speed and ventilation.
  [Schleicher's Me description](https://www.alexander-schleicher.de/en/the-as-33-will-become-an-electric-self-launcher/)
  documents the retractable electric drive. Retain the game's existing
  RPM, command, isolation, mast travel and power assumptions.
- The optional briefing reminders select shared cockpit items from
  [AS 33 Es §4.4, p. 4.13](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=67).
  They have no launch authority, no Me-specific procedure and no lock
  detection. Use only in the simulator. The local MSFS add-on manual
  explicitly adapts controls for simulation. Neither it nor the
  [Condor description](https://www.condorsoaring.com/) supplies calibration.
- All gains, spectra and response constants are engineering choices.
  There are no imported sound samples. No calibrated in-cabin recording,
  measured head trajectory or instrumented controller was available.

## Use and signal paths

In flight choose **P → Immersion**. Realistic is the default. Comfort
reduces motion, Full immersion enables turn anticipation. Any slider
can be set to Off. Changes persist locally for both variants when storage
is available. Sound gains multiply the existing airflow volume, controller
gain multiplies the device preference. Vario, radio and LX retain their
own controls. The optional checklist is in the flight briefing.

- Flight cues retain a stable state object and now carry body forces in g,
  angular rates in rad/s, bank in radians, manual look, ground state and
  normalized cable force. A 2 kN perceptual reference and an 85 ms release
  envelope preserve a short event between frames. No feedback writes to
  flight dynamics, weather or rendering resources.
- The AS 33 adapter wraps the frozen neck springs. Counterrotation follows
  fast rate changes and washes out over 250 ms. Breathing is bounded by
  0.45 mm. Coordinated bank and yaw allow up to 0.12 rad of optional look
  into turns. Manual view suppresses it. A tracked pose could replace these
  offsets without changing physics or sensory state.
- The Web Audio graph reuses noise buffers. Dynamic filters separate cabin,
  vent, external wake, rolling, linkage, actuator, impacts and load creaks.
  The chase view has a fixed attenuation. Gear, flap, trim, canopy, nozzle,
  sliding window, power and mast use sampled positions, so events shorter
  than a frame may be missed. The motor oscillator follows RPM and command.
- Grip signals distinguish impact/load and fine airflow. Quiet onset
  bypasses the 65 ms renewal interval. Intervening peaks carry into the
  next 135 ms command. Unsupported actuators remain silent. Browser and
  device drivers control actual duration and motor response.

## Reproduction

Use Node 22.12+ on 22.x and npm ci. Run separate Chrome sessions one
at a time. Keep all raw images and measurements in ignored tmp storage.

```sh
node --test tests/m67*.test.mjs tests/pilot-head.test.mjs tests/gamepad-feedback.test.mjs tests/airflow-audio.test.mjs tests/m30-flight-air.test.mjs tests/aerotow.test.mjs tests/variometer.test.mjs
node --test tests/m66-baseline.test.mjs
node scripts/m66-check.mjs
node --test tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run build
node tests/m67-audio-browser.mjs
node scripts/m67-cockpit.mjs
node scripts/m67-cockpit.mjs stall
node scripts/m67-cockpit.mjs landing
node scripts/m28-cross-country.mjs --m30 --wave --msl=900
node scripts/m30-return.mjs --m67 --mixed
node scripts/bjorli-molde-realtime.mjs --m66 --immersion --compact --cover=44 --wind-from=135 --wind-kt=9
```

For the three pinned comparisons use a fresh label as specified in
[M66](m66-baseline.md). The mixed landing pilot uses synthetic winds and
terrain knowledge. Keep its results separate from the 1× visible-cloud run.

## Verification on Apple M5

AC, lid open, macOS 26.6.2, Chrome 159.0.8154.113, Node 22.23.5.
The 385 pinned sources, eight asset groups and four air comparisons passed.
Only the expected shared game.js review warning appeared. Static WebGPU
comparison m67-qa01 at 1100 × 700 passed with mean / p95 patch differences
of 0.813 / 3 at Bjorli, 0.220 / 1 in Romsdalen and 0.503 / 3 in the
inspection cockpit. The pinned LX diagnostic can show POSITION LOST.
The moving tests had navigation fixes.

### Matched short runs

The local timing harness used the M66 route opening with visual diversions
deferred, terminated at 120 simulated seconds. Vite served the baseline
modules directly from df17b0e. Run fresh Chrome profiles serially, 16 MiB
disk cache limit, 1440 × 900, high trees, adaptive cloud budget, strong day,
44% low cover, wind 135° at 9 kt. Unlock Web Audio with Shift and verify
the context is running. Order was baseline, candidate, candidate, baseline.
The second candidate included the final Bjorli landing gate.

| Build | Intervals | Frame median / p95 / p99 ms | CPU median ms | Over 40 / 75 ms | Reduced grid / 121 |
|---|---:|---:|---:|---:|---:|
| df17b0e | 5636 | 16.7 / 33.4 / 50.0 | 19.1 | 113 / 5 | 9 |
| M67 | 5316 | 16.7 / 33.4 / 50.1 | 19.9 | 177 / 10 | 74 |
| M67 | 5902 | 16.7 / 33.4 / 50.0 | 18.1 | 100 / 5 | 11 |
| df17b0e | 5234 | 16.7 / 33.4 / 50.0 | 20.4 | 177 / 3 | 28 |

The final baseline failed its Node wall-time check by about 7 ms. Its
stopwatch started after the first simulated second. The page measured
119.815 s for 120.017 s simulated. Independently matched poll intervals
differed by 0.086%. An exploratory 90 s run also missed the 99% LX
threshold with 90 of 91 solutions and was excluded. No thresholds changed.
The slower second run in both pairs and differing cloud budgets preclude
a firm performance claim. Pooled stalls over 75 ms were 15 versus 8.
Retest over longer matched runs.

### Contact

Previously a low pass below 3.2 m and 48 kt could end the simulation.
AS 33 at Bjorli now waits for weight on wheels and ground speed below
1 m/s on the surveyed runway. Contact texture uses the same east/south
alignment as aerotow. The M30 mixed headless return with M67 enabled
flew 106.33 km. First contact was at 52.15 kt CAS and −0.966 m/s, followed
by 96.3 m in 6.93 s. Maximum sampled ground heave was 4.78 mm. Peak ridge
and wave contributions were 1.46 and 1.51 m/s. No rotor was encountered
on this high route. The virtual controller sent a peak strong landing
command of 0.213 at the existing 60% device gain.

The separate `node scripts/m67-cockpit.mjs landing` session ran a
straight final in Chrome at 1200 × 800. An isolated Vite transform sets
the air start 1,300 m along the surveyed runway axis, 90 m above datum,
then uses control commands only. First WOW was at 49.32 s, 37.0 m beyond
midfield, 0.041 m lateral offset and −0.915 m/s vertical speed before
contact. Ground speed reached 0.999 m/s at 55.76 s. Maximum lateral
offset on rollout was 0.482 m. The summary appeared. The standard
panel can obscure the aiming point on short final. Seat adjustment
and pilot review would help assess the sightline.

Chrome systems checks covered the briefing, all three presets, custom
slider, calm flight, gear command, airbrake travel, electric extension,
RPM above 1,800 and full stow. Virtual dual rumble issued 45 commands
in that sequence. Short keyboard pull and recovery produced a peak
buffet envelope of 0.932, then below 0.02. The runway tow/release
check exercised the loaded cable but did not demonstrate a full tow to
altitude. The 100% turbulence preset produced only 0.077 peak roughness
in 15 s. In 18 s pilot trials, absolute ridge and wave peaks reached
0.98 and 4.50 m/s respectively. No rotor on these short browser tracks.
The separate `node scripts/m28-cross-country.mjs --m30 --wave --msl=900`
headless diagnostic reached −1.707 m/s rotor and 1.0 bump envelope.
That synthetic stress pilot uses lookahead and tests the air inputs,
independently of the visible-cloud evaluation.

The slow-start browser exercise originally timed out at 45 kt when
returning to that low-speed trim failed to clear the buffet. The revised
50 kt case applied forward stick during recovery. It recorded 16.34° AoA
at 49.58 kt, minimum 47.76 kt and recovery to 5.00° at 53.69 kt. Buffet
peaked at 0.855 and fell to 0.018. The separate Es neutral-flap headless
sweep showed a 3.03 s recovery with 8.54 m altitude loss.

### Continuous M66 route

The first run ran out of disk space saving a scan after 744.7 s. Restarted
at ENLB with the same conditions and `--compact`. This keeps PNG processing
in memory, uses a 1 MiB Chrome disk cache with disk shader caching disabled
and omits raw frames, map and screenshots from the saved result. It retains
the report, turns, quality and track. All original flight assertions ran.
The 1× AS 33 Me test used the existing visual pilot at 1440 × 900 with
June 21 strong weather, 135° at 9 kt, 44% low cover, 18% high cover as
applied, M66 explicitly selected and lift guide off. The pilot used sky
pixels and the existing briefing and navigation inputs with the terrain
veto. Sensory diagnostics never fed the pilot. No human flew the route.

From 2,280 m MSL, the aircraft covered 86.57 km in 2,057.57 simulated
seconds and 2,057.40 browser seconds. Minimum terrain clearance was 371 m.
Arrival was 499 m from Molde at 481 m MSL with LX indicating Terrain
conflict. This is a gate crossing only. All 2,059 navigation samples had
fixes. Zero hidden frames, page errors, failed terrain loads or suspended
audio frames after the five-second startup allowance. Peak absolute
head heave 6.12 mm, peak normalized load change 0.466 and roughness 0.449.
Of 148 scans, three led to turn attempts. The 05:46 and 20:54 attempts
each lost 22 m. At 14:10 the pilot completed two revolutions over 64.9 s,
gaining 15.75 m altitude and 27.75 m energy height. The overall turn
height sum was negative. This flight alone cannot establish how reliably
a human pilot can find lift.

The 117,427 frame intervals measured 16.7 / 33.2 / 33.4 ms at median,
p95 and p99 with 14.8 ms median CPU, 183.3 ms maximum interval and
110 / 5 over 40 / 75 ms. Keep this separate from the matched short pair.

### Audio and build limits

Chrome OfflineAudioContext at 48 kHz produced last-second RMS amplitudes
of 0.00194 / 0.00364 / 0.00840 at 40 / 58 / 95 kt in the cabin and
0.00129 at 58 kt outside. Combined synthetic peak was 0.326. Both
sound gains off gave zero. These tests exclude the motor and vario
and cannot verify loudspeaker sound pressure or perceptual realism.

The M66 baseline test, two AS 33 flight tests and 117 focused tests
passed. Vite transformed 1,441 modules and rendered production chunks
using `npm run build -- --config tmp/m67/build.config.mjs`. The local
configuration imports the regular Vite config and sets build.write and
build.copyPublicDir to false. Insufficient disk space for the 2.2 GiB
public tree prevented validation of an emitted production directory.

### Provisional engineering assessment out of 10

| Area | Score | Evidence still needed |
|---|---:|---|
| Head movement | 7 | AS 33 pilot review of sightline and damping |
| Aerodynamic sound | 6 | Real recordings at known speed, slip and vent settings |
| Cockpit acoustics | 5 | Cabin response and hardware recordings |
| Xbox feedback | 5 | Physical pads and Chrome on Windows, Linux and macOS |
| Turbulence | 6 | Pilot judgement in sustained lee rotor |
| Cockpit interaction | 7 | Full Me-specific control and electrical sequence audit |
| Synchronization | 8 | Measured audio, display and actuator latency |
| Overall immersion | 6 | Pilot comparison with real seat, forces and sound |
| Performance | 7 | Longer matched sessions with stable cloud budgets |
| Norwegian pilot testing readiness | 7 | Suitable for formative trials with known limitations |

A screen cannot transmit sustained G, seat pressure or stick forces. Driver
latency, actual controller output, calibrated acoustic balance, manual
looking in turbulence and true pilot workload remain open. These scores
are engineering estimates. No Norwegian pilot ratings were collected.

## Head movement follow-up

The original Full immersion gain was just 25% above Realistic. The head
slider now uses a continuous curve with extra range in the last fifth.
Travel remains limited to 22 mm lateral, 20 mm vertical and 15 mm fore/aft.
Gaze stabilization adds a filtered counter-roll during bank and yields to
manual looking. A small pitch component follows the existing breath cycle.
These are perceptual settings, without measured pilot calibration.

In the 120 Hz test after four seconds at 1 g, apply 1.3 g and 0.35 rad/s
roll for 300 ms. Absolute vertical travel in mm and roll in degrees follow.

| Preset | Previous mm | Updated mm | Updated roll |
|---|---:|---:|---:|
| Comfort | 1.06 | 0.66 | 0.06° |
| Realistic | 2.91 | 4.79 | 0.54° |
| Full immersion | 3.72 | 11.49 | 1.48° |

Wide previously replaced the Me flying camera with a fixed pose and opening
settings reset it to Pilot. Wide now receives the same head state and
the view selection survives settings changes. Detail views remain steady.
Use `node --test tests/pilot-head.test.mjs tests/m67-integration.test.mjs`
and `node scripts/m67-cockpit.mjs systems`. Earlier flight measurements
and ratings above predate this tuning. Disk space recovered and the
standard production build could now be emitted.

## Xbox grip diagnostics

On macOS 26.6.2 a Bluetooth Xbox Wireless Controller exposed both
dual-rumble and trigger-rumble in desktop Chrome. Using the M67 module on
a separate local page, Chrome returned complete after 352 and 358 ms for
the default 350 ms test and 801 ms for an 800 ms full-strength comparison.
One overlapping test returned preempted. These timings measure browser
responses only. The Immersion test now shows the combined gain and only
accepts explicit completion. Unexpected results follow the failure path.
Run `node --test tests/gamepad-feedback.test.mjs tests/m67-integration.test.mjs`.

The pilot felt neither Chrome intensity nor a separate 650 ms native
Core Haptics grip command. macOS listed both grip localities and reported
unknown battery state. A temporary Chrome session launched with
`--disable-features=XboxUseGameControllerDataFetcherMac` exposed the
controller as 045e:0b13 and returned complete for both intensities.
This flag affects the browser process and cannot be set by a web page.
The simulator has no native helper or browser flag dependency.
The pilot confirmed silence on the alternate path too.

After fitting fresh batteries and reconnecting, the pilot felt both pulses
in standard Chrome. The 60% M67 pulse completed in 352 ms and the 100%
comparison in 802 ms. The battery change and reconnection were not isolated.
This confirms physical grip output for the standalone test. In-flight cue
strength and trigger response still need separate pilot confirmation.

## Five-area flight test update

- Realistic now uses 85% controller gain, Full 100%, Comfort 45%. A saved
  100% Realistic configuration can appear as Custom until reselected.
  Individual curves distinguish compression and load from drive and stall.
  At 60% device gain and 1,800 RPM, Realistic commands 0.212 fine motor
  intensity, Full 0.250. These are simulated commands.
- The old seat filter cancelled constant RPM. A visible component at one
  cycle per four revolutions keeps it below 13 Hz at 3,000 RPM. Road
  texture follows distance. Pressure flutter starts at 24 psf. A damped
  torso follows signed gusts and touchdown, with slower lateral shoulder
  movement driven by body force. These are perceptual approximations.
- Headphones reveal signed sideslip, left sliding window and right nozzle.
  Switches, hooks, latches, mast and gear have distinct contact spectra.
  Sound remains synthesized. Chrome offline stereo checks covered 18 cases.
- Me seat height and backrest under P → Immersion share the existing model
  controls and persist separately from presets. Wide follows the same
  seat as Pilot. The LX panel gives contextual power and startup hints.
  Electrical clicks follow selectors, breakers, buses and LX on/off state.

For this update 140 Node checks passed including AS 33 Es and Me, M66,
LX and the focused suites above. The standard production build succeeded.
Run node scripts/m66-visual.mjs with a fresh label and node scripts/m66-check.mjs
with that label. Chrome m67-flight02 mean / p95 differences were 0.659 / 3,
0.335 / 1 and 0.525 / 3 for Bjorli, Romsdalen and cockpit respectively.
The systems run verified Wide, seat height 100%, backrest 55%, airbrakes,
drive extension and stow, and 56 virtual grip commands. The repeat with
added LX power cycling and the mixed landing rerun were interrupted.
Earlier route and timing results predate these changes. In-flight physical
feedback and subjective cockpit realism still require pilot review.

## Cockpit sound follow-up

Canopy seal noise rises in frequency with airspeed. The AS 33 cabin has
less steady bass, separate left and right spoiler wakes and a pressure
response to the existing separation envelope. Wind loops crossfade at
different periods. The Me drive mixes two blade passages per revolution
with filtered propeller wash and load-dependent upper harmonics. These
are synthesized estimates. No new recordings or licenses were used.

Run `node --test tests/airflow-audio.test.mjs tests/m67*.test.mjs`,
`node tests/m67-audio-browser.mjs`, `node scripts/m66-check.mjs` and
`npm run build`. All 18 Node tests and 22 Chrome offline cases passed.
At 48 kHz the combined stress case peaked at 0.416 full scale, excluding
the variometer and radio. Stopped at zero airspeed and muted drive tests
were silent. A separate 24 kHz stereo comparison used identical synthetic
flight inputs. At 40 kt and 0.7 buffet, second 9–10 rose from −48.9 to
−41.2 dBFS RMS. At 56 kt and 2,500 rpm, second 12–13 fell from −30.8
to −34.1 dBFS. The local listening copies apply equal soft limiting after
measurement. This does not measure cockpit sound pressure or pilot judgement.

### Canopy reference pass

[flywithleo, PURE Glider SOUND!](https://youtu.be/k-qZnSIj_zw?t=66)
was audible on retry. Around 1:06, irregular low pressure noise underlies
distinct instrument beeps. A change in the recording occurs a few seconds
later. Neither aircraft type nor indicated speed was established. No part
of the recording is used as a game asset.

For a relative comparison, use 24 kHz playback, 2048-sample Hann windows
and median power per frequency bin over time, then median across each band.
Relative to 105–200 Hz, 55–105 Hz measured about +7 dB in both sections
of the recording. The synthetic 58 kt steady glide with ventilation at
100% went from −2 to +8 dB and 85 kt from −3 to +6 dB. Retain less
23–55 Hz than the recording (+12 versus +18 dB) to limit sub-bass and
possible microphone rumble. This comparison is not an SPL calibration.
The added pressure layer uses existing noise with 28 Hz highpass and
49 Hz lowpass filtering. The variometer and aircraft physics are unchanged.
Use the cockpit sound follow-up commands above and compare 58 and 85 kt
with motor stowed, no brakes and steady air.
