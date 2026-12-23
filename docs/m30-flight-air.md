# M30 · Flying through moving air

At Bjorli choose the AS 33 Me or Es, leave terrain airflow enabled and try **Frya · 24 May 2026**. Cross the edge of a thermal in a shallow bank. Listen for the tone to change before the electronic needle settles. The rising wing should roll the glider away from stronger lift. In cockpit view compare airflow at 25% turbulence and zero at similar airspeeds. A supported controller adds a light vibration. Watch individual cumulus caps over several minutes. The [M29 weather settings](m29-validation.md) also give a stable wave case.

## Signals

- **Variometer** — Both audio and display start with total energy from altitude and true airspeed at 120 Hz. The audio path limits its input to ±12 m/s, then filters with time constants of min(0.14 s, 25% of selected damping) and 40% of selected damping. The electronic needle, mechanical backup and trailing average keep their previous responses. The default 1.5 s setting gave a 0.375 s acoustic threshold crossing versus 0.592 s on the electronic channel for an ideal −0.7 to +2 m/s step. Speaker, browser and frame latency are additional. The filter is a simulator choice.
- **Roll** — The standard AS 33 variants sample vertical velocity at ±20% of span from the fuselage, including thermal, mechanical and wave motion. Samples follow heading, bank and pitch. The two extra reads occur at the existing atmospheric refresh of about 10 Hz without advancing parcels. A difference in vertical air gives a difference in local angle of attack. The half-wing approximation uses the 5.5/rad attached lift slope from the AS 33 table. The dimensionless roll coefficient tapers between 9° and 14° absolute angle of attack, saturates smoothly at ±0.004 and is filtered at 120 Hz with 0.25 s lag. Ground contact clears it on sampling. The in-memory JSBSim roll moment is dynamic pressure × area × span × coefficient in lb ft, positive right wing down. It adds no symmetric lift. Source aircraft XML, trim and polar data are unchanged. The sign also drives the existing wing flex where available. This is an approximation of a distributed wing load. It does not simulate distributed stall or structural aeroelasticity. Other models retain their existing wing logic.
- **Rough air** — A 0.85 s running mean removes steady turbulent velocity. Deviations drive a bounded envelope with 55 ms attack, 280 ms release and a fade below 15 m AGL. The cockpit pressure sound and the weaker grip motor share this signal. Existing aircraft load cues remain independent. No extra acceleration or camera shake is applied. These are perceptual gains.
- **Cumulus** — The renderer interpolates position, amount and depth over the last completed 10 s parcel interval. That interval of visual latency avoids predicting future supply. Sustained supply grows the cap toward the parcel ceiling with a 65 s time constant. When supply stops it recedes with a 95 s time constant while the existing condensate fades and drifts. The displayed cap occupies 32–100% of available depth. The underlying cloud shading and M29 parcel heat feedback still use solver state. Legacy, scripted and ridge clouds retain their separate development rules.

## Checks

The [M30 tests](../tests/m30-flight-air.test.mjs) include a signed JSBSim response, equal lift, stall and ground guards, energy compensation, gust decay, audio and controller mixing, cloud interpolation and dissipation. In the imposed gradient test stronger rising air on the right produced −0.0123 rad/s after 0.25 s and the opposite gradient produced +0.0123 rad/s.

The two guided flights used the AS 33 Me and the M29 112° corridor from Bjorli. Each reached 104.9 km radial with zero failed terrain loads. The JSBSim runs used 120 Hz physics and perfect model lookahead. Terrain clearance used contact elevation, separate from atmospheric relief. The lowest start is a stress test.

| Case | Track | Time | Start → finish MSL | Minimum clearance | Applied roll coefficient range |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frya | 113.8 km | 51:01 | 1,700 → 2,250 m | 247 m | −0.00341 to +0.00294 |
| Stable wave | 109.9 km | 52:34 | 900 → 3,438 m | 100 m | −0.00374 to +0.00386 |

The wave case reached −1.71 m/s of signed rotor contribution. Outputs under ignored `tmp/m30/` append roll coefficient, bump level, audio TE and electronic TE to the [M29 profile](m29-validation.md). The headless harness samples the instrument at the beginning of each interval. Browser instruments sample after the physics step. The flights exercise integration and do not measure perceived realism.

```sh
node --test tests/m30*.mjs tests/variometer.test.mjs tests/airflow-audio.test.mjs tests/gamepad-feedback.test.mjs tests/thermal*.mjs
node scripts/m28-cross-country.mjs --m30 --msl=1700
node scripts/m28-cross-country.mjs --m30 --wave --msl=900
npm run test:foundation -- --webgpu
```

Verification on Node 22.23.5 passed 147 focused checks and 540 foundation checks with zero skips. The suites overlap. Production bundling and Chrome WebGPU smoke passed at Bjorli on the standard profile, starting at 1440 × 900 with 1.75 device pixel ratio. Exterior and cockpit captures showed terrain and cumulus. The short browser check does not verify a full cloud life cycle, speaker output or physical controller vibration. The time-dependent checks used numerical signals.

## Final tuning and return to Bjorli

The [return flight](../scripts/m30-return.mjs) starts airborne at 3,450 m MSL. The AS 33 Me flies unpowered on a 112° outbound course, turns at 52.5 km radial distance, returns through the valley and lands toward 300°. The diagnostic pilot operates the controls, gear, airbrakes and wheel brake. JSBSim integrates the entire flight at 120 Hz with one trim before departure. Ground contact uses the Bjorli terrain query locally and the 10 m survey farther out. The atmospheric model samples its own relief. The harness requires actual weight on wheels, deployed gear, more than 100 km travelled, sink under 1.5 m/s at contact, the glider reference point within the modeled runway bounds through rollout, and ground speed below 1 m/s.

Both runs use 38% turbulence in fair air with wind from 300° at 10 m/s. The mixed run transitions to the M29 stable wave setup with 32% turbulence from 120 to 300 seconds, holds until 800 seconds, and transitions back by 980 seconds. This synthetic test blends wind and lift from two independent fields at the centre and both wings. It is a harness scenario, not an observed weather history or a new weather preset. Air samples refresh at 10 Hz with 0.25 s filtering. A virtual dual-rumble controller is serviced at 60 Hz and 60% intensity. The profile records every eighth physics tick.

| Check | Fair throughout | Mixed |
| --- | ---: | ---: |
| Track including rollout | 106.35 km | 106.33 km |
| Time through rollout | 58:56 | 1:00:37 |
| Peak thermal component | 3.53 m/s | 4.43 m/s |
| Peak wave component | 0.21 m/s | 1.51 m/s |
| Contact speed | 52.23 kt CAS | 52.15 kt CAS |
| Pre-contact descent | 0.95 m/s | 0.97 m/s |
| Lateral offset from guidance axis | 0.31 m | 0.14 m |
| Rollout | 97.4 m | 96.3 m |
| Maximum heavy motor command, at landing | 17.0% | 26.6% |

Lift values are sampled vertical air components. Net climb depends on the glider and other air motion. Offsets refer to the nominal runway heading through the Bjorli origin. The strip boundary check uses the local runway centre offset and the simulator's 120° axis. These checks cover the aircraft reference point. They do not assess wingtip clearance or pilot skill.

### Matching the feedback to the flight

The first mixed-weather trace showed little sound contrast between calm and turbulent cruise. We reduced the steady pressure layer, shortened its response from 140 to 85 ms and coupled pressure, airflow and filter frequencies to gusts. Load-induced sound now decays during sustained turns. AS 33 brake noise changes with speed and deployment, and the wind layer recedes slightly during vario tones. The controller attenuates very small disturbances, emphasizes the fine motor in rough air and boosts light touchdown impulses. Transient load in rough air produces extra signed heave and up to 0.003 rad of pitch lag. Cockpit limits stay unchanged.

We compared matched samples with the airbrakes closed. At rough-air levels below 0.01 the median pressure gain fell from 0.0607 to 0.0501. Above 0.15 it rose from 0.0729 to 0.0789. In those rough samples the median fine motor magnitude before master gain rose from 0.0783 to 0.0989. Median absolute head heave increased from 0.129 to 0.138 mm, while quiet heave stayed near 0.051 mm. These are numerical signals and tuning choices. The controller's cutoff and pulse scheduling apply after mixing.

[Chrome offline audio verification](../scripts/m30-sound.mjs) rendered the Web Audio graph at 48 kHz in three-second cases, measuring the final two seconds. RMS amplitude at 58 kt was 0.00368 in steady glide, 0.00545 at a 0.30 gust input and 0.00511 with 65% airbrakes. Muted, stationary and exterior cases were silent. No case clipped. This checks isolated sound settings separately from the flight's pressure gain trace.

The 69 focused tests and 545 foundation checks passed with no skips. The suites overlap. The fresh production build and [virtual Xbox Chrome flight](controller-feedback.md) passed on macOS. The long flights ran headlessly. Physical vibration, subjective sound balance and Windows/Linux hardware compatibility remain unverified.

```sh
node scripts/m30-return.mjs
node scripts/m30-return.mjs --mixed
node scripts/m30-sound.mjs
node --test tests/{m30-flight-air,gamepad-feedback,cockpit-head-motion,airflow-audio,as33-flight,as33me-flight,wing-flex,as33me-wing-flex,input-settings,m28-atmosphere,m29-atmosphere}.test.mjs
npm run test:foundation
```

Ignored `tmp/m30-final/flight.json` and `mixed.json` columns are time (s), track (m), altitude and terrain (m MSL), thermal, wave and turbulence (m/s), heavy and fine grip magnitudes before intensity, heave (mm), pressure gain, along and cross distances (m), CAS (kt), rough-air envelope and spoiler position.
