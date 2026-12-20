# AS 33 Es glide performance baseline

Measured on 9 December 2026. The existing JSBSim model completed **131 steady glides** from 80 through 210 km/h calibrated airspeed (CAS) at 1 km/h intervals. Two consecutive runs produced byte-identical JSON. The existing AS 33 Es and Me flight tests also passed.

| Metric | JSBSim measurement | Manufacturer reference |
| --- | ---: | --- |
| Minimum sink | **0.475 m/s at 85 km/h CAS**, detent 5 | About **0.47 m/s** in the low-to-mid 80s km/h, read from the curve |
| Best glide ratio | **54.8:1**, detent 4 | **56:1** guide line shown in the chart |
| Best glide speed | **110 km/h CAS** (59.4 kt), detent 4 | Roughly **100–115 km/h** from the near-tangency of the guide and 400 kg curve. The manual gives no exact speed. |

The measured maximum glide ratio is 1.2 points below the manufacturer’s guide. At the 14 selected speeds, sink rate differed by at most 0.032 m/s from the approximate chart readings. The largest glide-ratio difference was at 100 km/h, where the model produced 52.4:1 against a chart-derived estimate of 55.5:1.

![Measured JSBSim sink and glide ratio against the manufacturer chart readings](as33-glide-polar.png)

## Manufacturer reference and configuration

- **Primary reference.** Alexander Schleicher’s English *AS 33 Es Flight Manual*, issue 01.11.2020, §5.3.1, Fig. 5.3-1, printed p. 5.9. The manufacturer labels the straight-flight polar a preliminary estimate in the non-approved performance section. I read the 18 m, 400 kg curve at 10 km/h grid marks. The source labels 40 kg/m² wing loading. Sink values below are approximate readings of the plotted line, in positive m/s down. They do not carry the precision of tabulated flight-test data. The publisher and manual issue are also listed in Schleicher’s applicable publications. [Flight-manual chart](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=99) · [Manufacturer publications list](https://www.alexander-schleicher.de/wp-content/uploads/2025/01/336_99_0001_LOAP_03.pdf#page=1)
- **Flap schedule.** The runner reads the 400 kg row of the manual’s 18 m flap-range graph as approximate transitions at 86, 99, 116, 143 and 166 km/h. It selects the faster detent at each rounded transition. The simulator detents are mapped by order to the manual labels. Simulation angles come from the existing XML. [Flap-range chart](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=102) · [Detent definitions](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=104)

| Target CAS (km/h) | Mapped detent | Simulated flap angle | Manual flap angle |
| ---: | :---: | ---: | ---: |
| 80–85 | 5 | +7° | +20° |
| 86–98 | N | +3° | +12° |
| 99–115 | 4 | +1° | +6° |
| 116–142 | 3 | −1° | +3° |
| 143–165 | 2 | −3° | 0° |
| 166–210 | 1 | −6° | −2° |

The JSBSim configuration was the base Es XML at its default 400 kg loaded mass (320 kg empty plus an 80 kg occupant), 18 m span and 10 m² wing area. The run used the model’s default center of gravity (0 in in its own reference frame), no added ballast, gear and airbrakes retracted, no thrust or tow load, and still air in the JSBSim standard atmosphere. Each glide started at 300 ft MSL above zero-elevation terrain. [AS 33 Es model](../public/jsbsim-data/aircraft/as33/as33.xml)

## Selected measurements

The speed at each row is the model’s target CAS and the chart abscissa. Chart-derived glide ratio assumes the plotted speed is approximately true airspeed and uses horizontal speed divided by sink. At 300 ft MSL, mean simulated TAS was within about 1 km/h of CAS across the sweep. Deltas are model minus reference, calculated before rounding. The dashed lines in the figure join sampled reference points. Breaks in the simulated curves mark flap changes.

| Speed (km/h) | Detent | Chart sink (m/s) | Model sink (m/s) | Δ sink (m/s) | Chart glide ratio | Model glide ratio | Δ glide ratio |
| ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 80 | 5 | 0.47 | 0.494 | +0.024 | 47.3 | 45.1 | −2.1 |
| 90 | N | 0.48 | 0.498 | +0.018 | 52.1 | 50.4 | −1.7 |
| 100 | 4 | 0.50 | 0.532 | +0.032 | 55.5 | 52.4 | −3.1 |
| 110 | 4 | 0.55 | 0.560 | +0.010 | 55.5 | 54.8 | −0.8 |
| 120 | 3 | 0.62 | 0.633 | +0.013 | 53.8 | 52.9 | −0.9 |
| 130 | 3 | 0.71 | 0.711 | +0.001 | 50.9 | 51.0 | +0.1 |
| 140 | 3 | 0.82 | 0.807 | −0.013 | 47.4 | 48.4 | +1.0 |
| 150 | 2 | 0.93 | 0.944 | +0.014 | 44.8 | 44.3 | −0.5 |
| 160 | 2 | 1.08 | 1.092 | +0.012 | 41.1 | 40.8 | −0.3 |
| 170 | 1 | 1.24 | 1.227 | −0.013 | 38.1 | 38.6 | +0.5 |
| 180 | 1 | 1.41 | 1.402 | −0.008 | 35.4 | 35.8 | +0.3 |
| 190 | 1 | 1.62 | 1.600 | −0.020 | 32.6 | 33.1 | +0.5 |
| 200 | 1 | 1.85 | 1.821 | −0.029 | 30.0 | 30.6 | +0.6 |
| 210 | 1 | 2.12 | 2.104 | −0.016 | 27.5 | 27.8 | +0.3 |

## Reproduce the baseline

From the repository root, install from the npm lockfile with `npm ci` if needed. Run the following with Node 22. The runner uses the installed JSBSim WASM SDK and needs no browser, native JSBSim, or network access.

```sh
node scripts/as33-glide-polar.mjs > /tmp/as33-glide-polar.json
node --test tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
```

The JSON contains all 131 measured points, the two measured extrema, the source readings and deltas, and hashes for the model, trim solver and WASM binary. This baseline used Node v22.23.5, `@0x62/jsbsim-wasm` 1.2.4-beta.4, and the AS 33 XML with SHA-256 `deba857fdfed861245e288b2873dbb3883fb704f0715eb825edd59161f3980cc`. [Test runner](../scripts/as33-glide-polar.mjs)

Each point gets a fresh JSBSim instance. The existing trim solver balances longitudinal accelerations at the requested CAS. The runner then holds those controls at 120 Hz, lets the model settle for 5 seconds, and samples the next 20 seconds at 10 Hz. It measures positive-down vertical speed and horizontal speed from JSBSim velocity components. Glide ratio is the ratio of those window means, equivalent to horizontal distance over height lost in this straight glide. The runner exits nonzero on trim or step failure, non-finite or inconsistent telemetry, the wrong airframe configuration, excessive drift, or an extremum at a sweep endpoint. The largest observed in-window CAS and sink ranges were 0.205 km/h and 0.054 m/s. Manufacturer differences are reported numerically.

## Open reference questions and limits

- The public 400 kg figure provides no tabulated values, uncertainty bounds, or explicit IAS, CAS or TAS convention for the polar. It also gives no specific center of gravity, atmospheric test conditions, or complete test configuration for that curve. The 56:1 line and the estimated speeds are comparison guides. The chart is the same preliminary source cited by the XML for its clean-drag calibration, so this is a regression baseline against that source.
- The minimum sink is the lowest sampled sink under the selected schedule. It falls one step below a flap transition, so its speed is sensitive to where that transition is placed. The test holds one fixed detent per glide. It does not simulate flap transitions or search every detent at every speed. An exploratory 76 km/h point did not converge with the existing trim solver. The final sweep begins at the lower bound of the published flap schedule.
- The report covers the 18 m, 400 kg Es in straight flight. The manual also shows 600 kg and 15 m curves, which require separate model configurations. The Me’s published summary figures concern a different variant, and the Es manual’s circling polar is unavailable in this issue. [Es manual, 15 m and circling pages](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=100) · [Manufacturer Me summary](https://www.alexander-schleicher.de/en/the-as-33-will-become-an-electric-self-launcher/)

## Proposed acceptance criteria for approval

The repeated sweep used the working tree on `codex/vegetation-forest` at HEAD `1bfcac454e06b6aef47368d6d1f5c2b7b74f123e`. The model, runner, trim solver and flight tests are local inputs in this checkout. The two JSON outputs share SHA-256 `0ebb9064be19c57be969a1aa47eb97197a711f42868d14324f2a01f2f193c98f`. Across the 14 chart samples, mean signed sink error was +0.0019 m/s and root-mean-square error was 0.0177 m/s. The largest mean CAS–TAS difference was 0.61 km/h.

| Check | Proposed limit | Current baseline |
| --- | --- | --- |
| Sink error at each of the 14 chart speeds | Absolute error ≤ 0.040 m/s at every point | Pass · max 0.0320 m/s at 100 km/h |
| Overall sink error at the same speeds | Root-mean-square error ≤ 0.025 m/s, with equal weight per point | Pass · 0.0177 m/s |
| Minimum sink under the fixed flap schedule | 0.44–0.50 m/s at 80–90 km/h CAS | Pass · 0.4755 m/s at 85 km/h |
| Best glide under the fixed flap schedule | 54:1–58:1 at 100–115 km/h CAS | Pass · 54.79:1 at 110 km/h |
| Sweep integrity | All 131 points pass existing runner checks, including converged trim, correct configuration, valid telemetry, mean CAS error < 0.50 km/h, and in-window CAS and sink ranges < 0.25 km/h and < 0.08 m/s respectively | Pass · max ranges 0.205 km/h and 0.054 m/s |
| Shared-model regression | Both existing Es and Me flight tests pass | Pass · 2/2 |

These are proposed simulator regression bands. The sink limits allow a few hundredths of a metre per second for chart interpolation and comparison uncertainty. The glide ratio band brackets the manual's 56:1 guide, and the speed bands reflect the broad extrema and approximate flap transitions. The manual supplies no statistical uncertainty for these bands. Use unrounded measurements for pass/fail.

**Disposition.** The current model passes every proposed gate. Adopt the baseline with zero tuning iterations for this approval. If a later approved calibration has a specific discrepancy to address, propose at most three tuning iterations and twelve candidate evaluations in total. Freeze the runner, reference readings and acceptance limits. Exclude the 90, 120, 160 and 200 km/h chart points from the fit objective and check them after candidate selection. Those points still come from the original calibration curve. Keep any independently measured polar entirely outside fitting and verify its variant, loading, flap and speed basis before use.

Idaflieg reports AS 33 comparison flights. A secondary account cites DLR report EB 124-2024/906 and quotes a result at nearly 600 kg. The original matching 18 m, 400 kg dataset was unavailable for this comparison, so independent 400 kg validation remains open. [Idaflieg campaign report](https://idaflieg.de/?p=2464) · [Nordic Gliding summary](https://nordicgliding.com/polarer-18-meterklassens-gamle-konger/)

## Approved calibration run · 9 December 2026

The original 18 m, 400 kg Es passed all approved simulator gates. The approved plan’s stopping rule selected the baseline before tuning. The run used **0 of 10 engineering iterations**, evaluated no parameter candidates and rejected no tuning experiments. There is one convergence-history entry, the passing initial evaluation. Every parameter delta is zero and the final column represents a fresh measurement of the selected model.

| Gate | Approved limit | Baseline | Final repeat | Result |
| --- | --- | ---: | ---: | --- |
| Largest absolute sink error across 14 speeds | ≤ 0.040 m/s at each speed | 0.032025 m/s at 100 km/h | 0.032025 m/s at 100 km/h | Pass |
| Equal-weight RMS sink error | ≤ 0.025 m/s | 0.017742 m/s | 0.017742 m/s | Pass |
| Minimum sink | 0.44–0.50 m/s at 80–90 km/h CAS | 0.475461 m/s at 85 km/h | 0.475461 m/s at 85 km/h | Pass |
| Best glide | 54:1–58:1 at 100–115 km/h CAS | 54.792226:1 at 110 km/h | 54.792226:1 at 110 km/h | Pass |
| Accepted sweep points | 131 | 131 | 131 | Pass |
| Largest absolute mean CAS error | < 0.50 km/h | 0.014202 km/h | 0.014202 km/h | Pass |
| Largest within-window CAS range | < 0.25 km/h | 0.204834 km/h | 0.204834 km/h | Pass |
| Largest within-window sink range | < 0.08 m/s | 0.054033 m/s | 0.054033 m/s | Pass |
| Shared-model regressions | Es and Me both pass | 2/2 | 2/2 | Pass |

Both sweeps reproduced the pre-approval JSON byte for byte, including all 14 signed residuals in the selected measurements above. Mean signed sink error was +0.001884 m/s. The final sweep and regression checks ran in fresh processes.

### Reserved-speed verification

A separate JSBSim harness loaded the Es with the browser’s unloaded tow-hook augmentation. It used fresh instances, the same trim solver and flap schedule, and 120 Hz stepping at the same initial altitude. After five seconds of settling, it computed mean sink from the change in MSL altitude over 20 seconds. All four reserved speeds passed the frozen per-point sink band of ±0.040 m/s. This checks the measurement method and unloaded runtime augmentation against the same manual curve.

| Target CAS (km/h) | Chart sink (m/s) | Altitude lost (m) | Verified sink (m/s) | Signed error (m/s) | Result |
| ---: | ---: | ---: | ---: | ---: | --- |
| 90 | 0.48 | 9.958584 | 0.497929 | +0.017929 | Pass |
| 120 | 0.62 | 12.654828 | 0.632741 | +0.012741 | Pass |
| 160 | 1.08 | 21.846420 | 1.092321 | +0.012321 | Pass |
| 200 | 1.85 | 36.429861 | 1.821493 | −0.028507 | Pass |

Independent flight-data validation remains open. The published account identifies the 2024 Idaflieg aircraft as an 18 m **AS 33 Me at 599.4 kg**. It was excluded because the approved case is the Es at 400 kg. No matching independently measured polar was available. The preliminary manufacturer curve has the uncertainty and configuration limits listed above. These tests cover straight glides and the existing Es flap and Me electric-drive regressions. Stall, circling, control-response fidelity and Me glide performance remain unverified by this run. [2024 test configuration](https://nordicgliding.com/polarkurven-18-m-den-nye-performance-revolution/)

### Reproduction and isolation

The commands in **Reproduce the baseline** ran in a temporary directory holding byte-for-byte copies of the relevant working-tree inputs at HEAD `1bfcac454e06b6aef47368d6d1f5c2b7b74f123e`. The existing installed dependencies were shared. Node was v22.23.5 and the lockfile and runtime both resolved JSBSim WASM 1.2.4-beta.4. The WASM SHA-256 was `2c79b90ff12c7cd94b36a9af8db07e0bde19ffe4e2716816dc6cea8ad4f8de92`. The original XML hash was verified after the run. The calibration run changed only this note in the workspace.

## Independent flight-test data search · 9 December 2026

Searches of the Idaflieg archive and campaign reports, the DLR electronic library, and specialist soaring publications found no accessible, independently measured straight-flight polar for the **18 m AS 33 Es at 400 kg**. No independent numerical validation was run. The aircraft XML SHA-256 still matched the approved baseline.

| Source | Evidence and disposition |
| --- | --- |
| Idaflieg/DLR 2024 campaign | The public account specifies an 18 m AS 33 **Me** at **599.4 kg**. The variant and mass differ from the requested case. [Published test configuration](https://nordicgliding.com/polarkurven-18-m-den-nye-performance-revolution/) |
| Idaflieg/DLR 2025 campaign | Idaflieg confirms comparison flights at Stendal with a Discus-2c DLR reference. DLR presented preliminary campaign results in January 2026. The public campaign and meeting notes give no variant, test mass, or numerical polar for the AS 33. The incomplete public report catalog has no AS 33 entry and accepts inquiries about unlisted aircraft at `vorstand@idaflieg.de`. [Campaign](https://idaflieg.de/?p=2464) · [Meeting recap](https://akaflieg-berlin.de/wintertreffen-mit-wetterwarnung/) · [Report catalog](https://idaflieg.de/?page_id=1552) |
| Nordic Gliding’s AS 33 Es flight review | Describes handling and operation in wave and turbulent conditions. It provides no controlled sink-versus-airspeed series for the requested configuration. [Flight review](https://nordicgliding.com/test-as-33-state-of-the-art-i-18-m-klassen/) |
| Schleicher AS 33 Es flight manual | Fig. 5.3-1 matches the variant, span and mass. The manufacturer labels it a preliminary estimate and the simulator’s clean drag was derived from it. [Flight-manual chart](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=99) |

## AS 33 Es stall calibration

The run reached the approved **10-iteration limit**. All ten isolated candidates passed the 131-point glide sweep and both Es/Me regression tests. None passed all five fitting maneuvers. The in-game model remains at the original XML SHA-256 `deba857fdfed861245e288b2873dbb3883fb704f0715eb825edd59161f3980cc`. A fresh stall sweep and glide sweep of the original produced byte-identical results to their respective baselines.

### Reference and maneuver

Schleicher’s *AS 33 Es Flight Manual*, issue 01.11.2020, §5.2.2, printed p. 5.4, lists approved **IAS** stall speeds for the 18 m Es at 400 kg. Flap settings 1, 3, N, 5 and 6 were the fit cases. Settings 2, 4 and L were reserved for validation and remained unused because no candidate passed fitting. Fig. 5.2-1 plots IAS versus CAS for selected flap settings, but no verified numerical low-speed conversion was applied in this run. The report therefore treats simulated CAS minus manual IAS as a screening difference. The manual stall table does not document the specific CG, atmosphere, or full test setup for each row. [Stall-speed table](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=94) · [Airspeed calibration figure](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=93)

The WASM harness used the unchanged 400 kg model mass, model-default CG, 18 m span, gear and airbrakes retracted, no tow or thrust, and still standard air. It trimmed a straight glide at 108 km/h CAS and 3,000 ft MSL, settled for five seconds, then ramped commanded angle of attack at 0.15°/s with an elevator feedback controller at 120 Hz. It measured the CAS at peak lift coefficient before the lift break, confirmed by a subsequent fall of at least 0.025 in lift coefficient while angle of attack continued to increase. Mean deceleration covered the preceding two seconds. For recovery, the harness reapplied the original trimmed elevator and measured altitude lost until angle of attack dropped below 10° and CAS rose 10 km/h above the break speed.

The fixed screening gates required a lift break, absolute CAS-minus-IAS difference of at most 5 km/h, pre-break mean deceleration of 1–4 km/h/s, absolute bank below 0.5°, and recovery within the 20-second observation window with at most 70 m lost. The speed band was a provisional engineering screen. The deceleration gate screened maneuver validity around the CS-22.201 reference of approximately 2 km/h/s. A simulated lift break and fixed elevator release do not reproduce the real test’s onset and recovery definitions or its CG range. [CS-22.201](https://www.easa.europa.eu/sites/default/files/dfu/agency-measures-docs-certification-specifications-CS-22-Consolidated-version-CS-22-Amdt-2.pdf#page=12)

### Baseline and closest rejected candidate

Iteration 10 had the lowest RMS speed difference, **0.30 km/h** versus **12.02 km/h** originally. Its flap 1, N and 6 cases exceeded the deceleration gate, so the speeds in those cases do not establish that the lift curve matches the real stall. The released model’s final measurements are the baseline values.

| Flap | Manual IAS (km/h) | Original and final CAS (km/h) | Iteration 10 CAS (km/h) | Original deceleration (km/h/s) | Iteration 10 deceleration (km/h/s) | Iteration 10 result |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 70 | 85.67 | 70.17 | 1.47 | 4.43 | Fail |
| 3 | 67 | 79.51 | 67.20 | 2.11 | 2.35 | Pass |
| N | 64 | 77.09 | 64.21 | 3.21 | 5.68 | Fail |
| 5 | 62 | 71.40 | 61.54 | 3.78 | 2.66 | Pass |
| 6 | 61 | 68.78 | 61.37 | 2.74 | 7.95 | Fail |

### Iteration history

The experiments changed the high-angle lift table from 11° or 12° onward and, for trials 1–9, added a temporary high-angle flap multiplier. The original base lift coefficient peaked at **1.35 at 14°**. The table below lists the proposed base peak, before flap lift, and the additional peak lift coefficient per unit of normalized flap command. Each trial retained the original downstream table entries at 18° and above. Iteration 10 used a cubic rise between 11° and 16° with a zero-slope endpoint and no extra flap multiplier. The in-game parameter delta is zero.

| Iteration | Lift rise | Peak angle | Base peak lift coefficient | Added flap gain | Fit RMS speed difference (km/h) | Stall cases passing | Failed stall cases |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | Starts at 12°, raised 14° point | 15° | 1.86 | 0.10 | 1.58 | 0/5 | 1, 3, N, 5, 6 |
| 2 | Starts at 12°, higher 14° point | 16° | 1.86 | 0.10 | 1.50 | 2/5 | 1, N, 6 |
| 3 | Same shoulder, later peak | 17° | 1.86 | 0.10 | 2.44 | 2/5 | 1, N, 6 |
| 4 | Smooth rise from 11° | 16° | 1.86 | 0.10 | 2.11 | 2/5 | 3, N, 5 |
| 5 | Faster initial rise from 11° | 16° | 1.78 | 0.10 | 2.33 | 1/5 | 3, N, 5, 6 |
| 6 | Faster initial rise, later peak | 17° | 1.78 | 0.10 | 2.30 | 2/5 | 3, N, 5 |
| 7 | Smooth rise, earlier peak | 15° | 1.79 | 0.06 | 1.69 | 1/5 | 3, N, 5, 6 |
| 8 | Cubic rise from 11° | 16° | 1.84 | 0.08 | 1.28 | 2/5 | 1, N, 6 |
| 9 | Cubic rise, later peak | 17° | 1.81 | 0.07 | 1.66 | 0/5 | 1, 3, N, 5, 6 |
| 10 | Cubic rise, lower peak | 16° | 1.76 | 0.00 | 0.30 | 2/5 | 1, N, 6 |

Each trial ran `node stall-sweep.mjs 1 3 N 5 6`, `node scripts/as33-glide-polar.mjs`, and `node --test tests/as33-flight.test.mjs tests/as33me-flight.test.mjs` with Node 22.23.5 and JSBSim WASM 1.2.4-beta.4. The experiments ran on a local `codex/as33-stall-calibration` branch in a temporary repository seeded from the working-tree inputs at Flightline HEAD `1bfcac454e06b6aef47368d6d1f5c2b7b74f123e`. The source workspace received this report only. No merge took place.

The glide outputs retained 0.017742 m/s RMS reference error, 0.032025 m/s maximum point error, 0.475461 m/s minimum sink at 85 km/h CAS, and 54.792226:1 best glide at 110 km/h CAS at the precision shown. The restored original passed both variant tests and a separate altitude-loss check at all four reserved glide speeds. Independent validation of a stall candidate, airbrake and gear effects near stall, CG sensitivity, post-stall handling, and Me stall performance remain open.

### Iteration 10 retest with feedback-controlled deceleration

[The stall sweep](../scripts/as33-stall-sweep.mjs) now ramps a CAS reference to a 2 km/h/s deceleration over four seconds. At 120 Hz it estimates the flight-path angle needed to follow that reference and commands elevator through lift feedback. JSBSim continues to integrate freely. The harness records a simulated lift break or the actual normalized elevator reaching its aft stop, and requires both the final two- and four-second means to be within 2.0 ± 0.3 km/h/s. This tolerance is a simulator test decision around the CS-22.201 reference rate. The lift-break detector uses peak lift and a subsequent fall in lift coefficient. CS-22.201 identifies a real stall by pitch or roll behavior and also recognizes the control stop as a separate maneuver endpoint. [CS-22.201](https://www.easa.europa.eu/sites/default/files/dfu/agency-measures-docs-certification-specifications-CS-22-Consolidated-version-CS-22-Amdt-2.pdf#page=12)

**Airspeed correction.** I rendered the manual’s Fig. 5.2-1 at 600 dpi, inspected the low-speed traces against the axis grid and confirmed the 400 kg IAS values directly on the next page. The lowest visible non-diagonal trace begins near **72 km/h CAS and 68 km/h IAS**, and the solid flap 1 and 3 traces stop above their respective 70 and 67 km/h IAS reference speeds. The chart omits flap 2, 4 and 5, while the N, 6 and L targets of 64, 61 and 61 km/h IAS sit below the plotted low-speed traces. No detent-specific correction is supported at the eight reference speeds. The table retains each source’s airspeed convention without extrapolating or assigning a correction. [Airspeed calibration figure](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=93) · [Stall-speed table](https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=94)

Both XMLs passed the maneuver rate check in all eight gear-up, airbrakes-retracted detents, including the previously reserved flaps 2, 4 and L. The original produced eight lift breaks. Iteration 10 produced five lift breaks and reached the elevator stop in flaps 5, 6 and L before the harness confirmed a lift break. Those three CAS measurements are control-stop speeds. This retest verifies the maneuver rate and simulator regressions. Acceptance against a corrected flight-manual stall speed remains open.

| Flap | Manual IAS (km/h) | Original endpoint CAS (km/h) | Iteration 10 endpoint CAS (km/h) | Iteration 10 endpoint | Iteration 10 deceleration, 2 s / 4 s (km/h/s) |
| --- | ---: | ---: | ---: | --- | ---: |
| 1 | 70 | 83.18 | 71.23 | Lift break | 2.19 / 2.07 |
| 2 | 69 | 82.28 | 70.62 | Lift break | 2.19 / 2.08 |
| 3 | 67 | 80.64 | 69.56 | Lift break | 2.18 / 2.08 |
| 4 | 66 | 78.77 | 68.33 | Lift break | 2.16 / 2.08 |
| N | 64 | 77.02 | 67.17 | Lift break | 2.14 / 2.09 |
| 5 | 62 | 74.62 | 65.37 | Aft elevator stop | 2.12 / 2.08 |
| 6 | 61 | 73.46 | 64.64 | Aft elevator stop | 2.11 / 2.08 |
| L | 61 | 72.99 | 64.39 | Aft elevator stop | 2.10 / 2.07 |

The original model’s final two- and four-second deceleration means ranged from 1.85 to 1.91 and 1.82 to 1.86 km/h/s, respectively. Iteration 10 passed all 131 glide points and every prior glide threshold, with maximum sink change below 0.000001 m/s. Both Es/Me regression tests passed. Two fresh iteration 10 stall sweeps produced byte-identical JSON.

Run `node scripts/as33-stall-sweep.mjs` to test the workspace model or pass a path to an isolated XML as the first argument to test that file. Optional flap names after the XML path select cases. The original XML retained its prior hash. Iteration 10 retained SHA-256 `2583f77b7c5906d44f94535d5929bf8e0e25d8c2230b5ab7af9447ec87ee07c0` and was loaded from a temporary checkout for the glide and regression checks. No aircraft parameters changed in the workspace.

### Comparing the two models in Flightline

In **Flight setup → Aircraft**, select **AS 33 Es** for the original or **AS 33 Es · Iteration 10** for the experimental stall model. Both use the same Es cockpit, controls, and launch setup. Launch the two choices with the same airfield, weather, and assistance settings for comparison. The trial selection applies to the current launch. A fresh setup after the trial remembers the standard Es.

Direct flights use `/?location=bjorli&aircraft=as33` and `/?location=bjorli&aircraft=as33-stall-10`. The experimental entry loads a separate, byte-identical copy of the retested iteration 10 XML. The standard Es and Me continue to load the original base XML. The stall calibration limits above still apply. [Experimental XML](../public/jsbsim-data/aircraft/as33-stall-10/as33-stall-10.xml)

Verification covered selecting the trial in the browser, confirming the standard Es in a fresh setup, and starting both Bjorli free flights. The production build, aircraft selection tests, Es and Me flight tests, and stall-sweep replay against the experimental XML passed.

### Seeded glide calibration challenge

On 10 December 2026, the controlled recovery test used a deterministic drag perturbation and an optimizer denied access to the stable XML and the separate preparation record. The seeded 18 m, 400 kg Es completed all 131 glides but failed four performance gates and the Es regression. Iteration 9 passed the approved gates and the reserved-speed verification. Full-curve RMS sink error fell from 0.20778 to 0.01823 m/s. Independent flight-data validation remains open. The selected XML and complete evidence stay under the experiment directory. [Engineering report](../experiments/as33-calibration-challenge/report.html) · [Reproduction notes](../experiments/as33-calibration-challenge/README.md)

## RidgeWings aircraft selection

Flight setup offers the AS 33 Me (default) and AS 33 Es. A retired aircraft URL returns to setup and an unavailable saved aircraft falls back to the Me. The experimental Es stall model remains available at `/?location=bjorli&aircraft=as33-stall-10` for comparisons. Other assets remain available for tow, AI traffic, films and standalone inspection. This selection change leaves the flight models and polar baseline unchanged.

Run `node --test tests/aircraft-selection.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs tests/simulator-presentation.test.mjs` and `npm run build`. With `npm run dev`, open `/?location=bjorli&aircraft=arcus`, check that setup selects the Me, then select the Es and confirm Load flight opens Bjorli with `aircraft=as33`.
