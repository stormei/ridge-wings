# ARCUS flight calibration — 10 November 2026

This remains an experimental simulation, with evidence-based targets rather than a fully identified aircraft model.

## Evidence

- [Schempp-Hirth Arcus flight manual, September 2013](https://vinon-soaring.fr/en/preparing-your-flights/downloadable-documents/48-useful-documents/49-flights-manuals?download=7:arcus-aava-en), sections 4.5.3.1, 4.5.3.3–4 and 5.2.2: reversal, flap schedule and stalls. This is the unpowered Arcus, rather than Arcus M. It describes an older 750 kg envelope; the current manufacturer's 850 kg specification is retained separately.
- [XCSoar PolarStore.cpp](https://github.com/XCSoar/XCSoar/blob/master/src/Polar/PolarStore.cpp), retrieved 2026-11-10: Arcus entry attributes its polar to idaflieg measurements in 2025. Reference mass 704 kg; sink 0.6097, 0.7199 and 1.2116 m/s at 100, 130 and 170 km/h. Attribution was verified in XCSoar; the original idaflieg measurement report was not independently obtained. The 2013 manual explicitly leaves its polar unmeasured.

## Implementation

The generator converts published polar points to CL/CD and interpolates drag by lift coefficient. Thus loading and bank affect performance through forces. The polar replaces the old generic drag parabola. Flap mismatch, gear, airbrake, slip and separation drag are added; actual sink need not equal the optimum polar in a different configuration. Outside the three reference points, drag is an estimate.

The seven selectable flap positions S, −2, −1, 0, +1, +2 and L replace five generic positions. The existing visual actuator's −12…+12 range carries these as seven equally spaced command positions; these numbers are **not measured physical hinge angles**. Camber-dependent lift and a moving drag bucket approximate the manual schedule. Flap pitch moments and true flap/aileron gearing remain unmeasured.

Peak lift approximates forward-CG manual stall targets. Manual speeds are IAS; treating them as CAS introduces pitot/static uncertainty. Aft-CG oscillating IAS values are deliberately not treated as aerodynamic lift measurements. Separation decreases lift and aileron authority and increases drag. Spin onset, recovery height and dynamic stall are not validated.

Roll-control derivative increases from 0.055 to 0.27, calibrated against the manual reversal. Pitch and yaw damping, elevator/rudder derivatives, inertia, and mass locations remain estimates. No in-flight stabilization or automatic coordination is added. The reversal test supplies a coordinating test pilot; its trajectory is not a certified handling evaluation. Steady-turn radius, adverse-yaw transients, control forces and CG-dependent stability need further flight-test data.

## Verification

`node --test tests/arcus-flight.test.mjs tests/arcus-aircraft.test.mjs`: 20 tests pass. Includes a 120-second unassisted glide, free 30-second polar checks at 704 kg (1000 ft, within 0.08 m/s of published sea-level sink), 90-degree reversal within 15% of 4.8 seconds, coefficient-derived forward-CG stall targets within 1.5 km/h, aileron softening, slip drag, gear, airbrakes and ground support. Stall checks verify the lift envelope, not a complete decelerating stall maneuver. Build passes with the existing bundle-size warning.

## Pitch, yaw, spin and CG evidence audit — 10 November 2026

Further primary-source searches covered the unpowered Arcus manual, Idaflieg publications and campaign reports, and DLR results. RC models, the unrelated SB-13 Arcus and modified research aircraft were excluded. No public Arcus pitch/yaw time histories, identified stability derivatives, inertia measurements or instrumented spin trajectories were located. This is a search result, not proof that no such records exist.

The manual supplies a 50–290 mm CG envelope relative to the wing-root leading edge (2.7), approximate midpoint-CG trim endpoints of 70 km/h in L and 200 km/h in S (4.5.3.1), and CG/flap-dependent spin descriptions (3.5). These constraints are now recorded in `arcus-flight-data.js`. They do not identify a unique set of six-degree-of-freedom coefficients. The runtime visual origin still has no measured mapping to the manual datum, so its nominal CG cannot be claimed to occupy a certified position.

[Idaflieg's publications page](https://idaflieg.de/?page_id=1802) offers handling investigation results on request at vorstand@idaflieg.de. Its [campaign report](https://idaflieg.de/?p=2464) confirms Arcus handling investigations, but does not publish the measurements. Its dynamic-identification project described there used AK-8 and AS33, not Arcus. Obtaining the Arcus Zacher protocols, associated loading/CG records, control inputs and response traces is the next evidence requirement. No external contact was made.

Added executable checks for ±120 mm physical CG displacement at constant mass and for elevator/rudder impulse signs. All eight flight tests pass. Aft CG reduces restoring pitch response in the existing JSBSim force/moment model; that behavior already existed and needed no coefficient change. The displacement is relative to the simulation reference, not an asserted mapping to the real datum. The impulse checks establish direction and numerical integrity, not real-world response timing.

No pitch/yaw derivative or spin coefficient was changed in this audit. Quantitative spin fidelity and recovery-turn matching remain unimplemented/unverified. Matching a recovery-turn count alone would not establish correct spin dynamics. This audit adds sourced constraints and regression coverage, not a new measured handling calibration.

## Estimated handling tune — 10 November 2026

This section supersedes the preceding audit's unchanged-coefficient status. The user authorized comparison-based estimates. These changes are engineering judgments informed by the installed ASK 21 simulation and the similar-sized Duo Discus, not newly measured ARCUS derivatives.

| Parameter | Before | After | Reason |
| --- | ---: | ---: | --- |
| Elevator moment derivative | −1.10 | −0.90 | Moderate authority reduction while retaining forward-CG low-speed trim |
| Rudder moment derivative | −0.065 | −0.050 | Reduce authority toward the comparison model; retain yaw damping |
| Empty-body pitch inertia, slug ft² | 1450 | 1100 | Reduce unusually sluggish pitch response relative to the smaller comparison glider |
| Empty-body yaw inertia, slug ft² | 5500 | 5300 | Modest reduction; preserve strong span-driven inertia |
| Empty-body roll inertia, slug ft² | 4200 | 4200 | Preserve calibrated reversal behavior |
| Pitch stability derivative | −0.70 | −1.20 | Retain positive static margin at the aft test limit |
| Zero-alpha pitch moment | 0.055 | 0.0963 | Preserve approximately the existing nominal glide trim |

The inertia values above are base-body values: JSBSim adds occupants and parallel-axis terms. They are not claims about measured total aircraft inertia. Pitch and yaw damping remain −24 and −0.20 respectively. Elevator travel remains ±18°; rudder travel remains ±25°.

Estimated CG alignment assigns the default 610 kg configuration to 170 mm, the midpoint of the manual's 50–290 mm range. `buildArcusFdm({cgMm})` shifts the empty-mass station to produce each requested default-loading total CG and lets JSBSim calculate the physical moment arms and inertia. No extra CG moment correction or stabilizer is added. This alignment is a modeling assumption, not a measured relation between the visual origin and the real wing-root datum. Later occupant-weight changes naturally change CG; the requested generator position applies to default loading only. Normal gameplay continues to use the midpoint configuration.

The nominal linear static margin is approximately 170 mm; aftward displacement of 120 mm leaves approximately 50 mm in the linear attached-flow approximation. Actual nonlinear stability is checked through calculated pitch acceleration around each trimmed state, rather than relying solely on this approximation.

The CG sweep samples every 30 mm from 50 through 290 mm (nine positions), at 45 kt with +2 flaps, 58 kt with neutral flaps and 90 kt with −2 flaps: 27 cases at 610 kg. Every case trims, has negative local pitch-acceleration slope, sustains 30 seconds of free trimmed flight within 0.25 kt, and responds to elevator/rudder pulses with settling pitch/yaw rates. The final sideslip after rudder release is below 0.012° in all cases. The most demanding forward-CG low-speed case uses 90.2% aft elevator. The launch trim solver limit was expanded from 90% to 99% travel to find that equilibrium; surface travel itself was not increased.

Numerical results: `reports/arcus-cg-handling.json`. These are discrete attached-flow handling checks across the complete CG interval, not proof of stability at every speed/loading/configuration. They do not establish phugoid damping over many cycles, stick-free stability, control forces, developed spins or spin recovery. No spin coefficients were tuned. The existing glide-polar, reversal, stall-envelope and ground-contact regressions also pass.

## Estimated spin model — 10 November 2026

The user authorized analogy-based spin tuning. This supersedes previous statements that spin coefficients were unchanged. The [ASK 21 comparison project's published results](https://github.com/MrChillStorm/ASK21) provide a qualitative reference for CG-sensitive entry, finite autorotation and recovery in less than a turn. It reports comparisons against AFFTC tests, but this implementation does not copy its aerodynamic code or transfer ASK 21 coefficients directly. The earlier unpowered Arcus manual remains the aircraft-specific constraint: forward CG resists sustained spins; middle/aft CG can sustain rotation. The analogy is weaker for the larger 20 m Arcus and its flap system.

Changes are aerodynamic moments within JSBSim, not scripted attitude or spin-rate control:

- Separated-flow activation is zero through 12° alpha, ramps above stall, and fades toward 90°. Normal-flight derivatives remain intact.
- Roll damping receives an estimated +0.78 increment at full separation, allowing autorotation, with a −8 times normalized-roll-rate-cubed term limiting growth.
- Separated-flow yaw stability decreases by 0.12 and yaw damping decreases in magnitude by 0.14; a +0.12 normalized-roll-rate coupling supplies differential-wing yaw response.
- The pitching moment becomes nonlinear above stall rather than extending the attached-flow straight line indefinitely. Additional separated-flow pitch damping (−40) reduces pitching excursions. CG dependence comes from physical force lever arms already in JSBSim; there is no CG-indexed forced spin mode.

These increments and table shapes are engineering estimates fitted to qualitative behavior. They are not identified Arcus or ASK 21 derivatives. Inverted spins, deep post-stall aerodynamics, structural limits and high-rate aerodynamics remain unvalidated.

`node scripts/arcus-spin-suite.mjs` reproduces the 12-case report at 610 kg: forward/middle/aft assigned CG (50/170/290 mm), left/right rudder, and neutral/+2 flaps. Entry holds full aft elevator and full rudder for 12 seconds from a 58 kt trimmed launch. The scripted recovery pilot neutralizes aileron, moves elevator to neutral, and counters the original rotation, releasing counter-rudder when the original yaw is arrested. These controls exist in the test harness only.

| Assigned CG | Entry outcome | Time to arrest after recovery command | Additional vertical-axis rotation |
| --- | --- | --- | --- |
| 50 mm | Neutral flap resists stall; +2 permits transient stalled rotation, then exits unaided | Already exited; 0.50–0.52 s confirmation window | <0.01 turn |
| 170 mm | Persistent oscillating rotating stall | 3.67–3.93 s | 0.31–0.37 turn |
| 290 mm | Persistent oscillating rotating stall | 3.93–4.01 s | 0.36–0.37 turn |

Recovery means absolute alpha below 12° and body yaw rate below 0.15 rad/s for 0.5 seconds. Turns integrate absolute inertial vertical rotation rate, avoiding heading-wrap and Euler-heading singularities. The maximum height loss to this arrest condition is approximately 120 m. This does **not** include pullout to level flight, so it cannot be compared directly with the manual's complete recovery height. Nor do these 0.31–0.37 turns reproduce the manual's 0.5–0.75-turn outcome. The estimates establish qualitative behavior only.

Middle/aft entry remains strongly oscillatory, with transient alpha excursions around 77–84° and peak body yaw rates around 70–75°/s. These excursions are a material model limitation, not validated steady-spin attitudes. Left/right outcomes are near-symmetric. Cases pass bounded-rate, entry-persistence and recovery checks. Existing attached-flow CG sweep, glide polar, control, stall-envelope, reversal and aircraft regressions pass; production build passes with the existing bundle-size warning. Full numerical results are in `reports/arcus-spin-handling.json`.
