# AS 33 Me empty airframe study

The assembled aircraft scene in AS33-Me-electric.blend now uses the revised D-KLME exterior with the cockpit cleared. The archive scenes are retained for recovery. The running simulator uses the revised powerplant with its original cockpit. Avoid mixing the original interior source exports with the new assembly. The review model is a separate export for inspection. Frames 1, 19 and 81 give closed, unlocked and open poses. The slide property on the port sliding acrylic controls the vent.

## Measurements

| Check | Before | Revised | Published |
|---|---:|---:|---:|
| Span across the extremities | 18.00131 m | 17.99999 m | 18.0 m |
| Nose fitting to rudder extremity | 6.58701 m | 6.50000 m | 6.5 m |
| Estimated projected planform | about 10 m² | 9.995 m² | 10.0 m² |

[EASA.A.656, section B.III.4](https://www.easa.europa.eu/en/downloads/119201/en#page=11) gives nominal dimensions. [Schleicher's three-view](https://www.alexander-schleicher.de/wp-content/uploads/2019/01/33-3SA-blau.jpg) and [product gallery](https://www.alexander-schleicher.de/en/flugzeuge/as-33/) provide the planform and outline reference. The drawing is a family illustration. Published precision does not establish millimetre-scale accuracy. The boom correction blends from station 3.72 to 5.31 m behind the nose, translating the tail, hinge axes, vent, discharge outlet and wheel together. The allocation of the correction and inclusion of the nose fitting are modelling choices. The cockpit opening and main wing sections retain their existing locations.

Plan area uses a 10 mm midpoint chord integration of the two wing meshes, including control surfaces and projected tips, with the 0.455 m station carried across the centre to exclude the root fillets. It is sensitive to that convention. The longitudinal axis is Blender +Y aft, +X port and +Z up. Coordinates are metres.

## Reference decisions and uncertainty

- [Nordic Gliding's 2023 D-KLME test](https://nordicgliding.com/test-as-33-me-dreamglider/) provides the [port forebody](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0520.jpg), [hangar profile](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0505.jpg), [opposite side and wing wheel](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0412.jpg), [open rim](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0250.jpg) and [tailwheel](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0247.jpg). Original procedural paint textures reproduce the visible registration, flag, number, green and charcoal trim, white tips and approximate lettering. The decal positions, tint, finish, and colours are estimates.
- The [Schleicher latch photograph](https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-007-Detail-Haubengriffe-WEB.jpg) shows the handles along the canopy rail. The model reuses the two paddle graphics on each side. The white handle moves with the original animation. Bracket and rail dimensions, hidden hinge webs, arm routing and opening clearance are visual reconstructions. The original animation sets 68° of travel. The front bead relief peaks at 0.85 mm. The vent has a cut aperture, a separate clear panel, rails, fasteners and a scoop. Its estimated 160 mm travel uses four intermediate surface fits to stay on the curved guides. The scoop is fixed. This is a visual model, without mechanical load or tolerance analysis.
- [Schleicher technical note 336 TM 05](https://www.alexander-schleicher.de/wp-content/uploads/2023/03/336_TM05_D.pdf) identifies the Me wing wheels in an Es retrofit note. The roller diameter of 52 mm, housing and position are estimates. [Maintenance Instruction A, issue 2](https://www.alexander-schleicher.de/wp-content/uploads/2021/09/330_WA_A_II_E.pdf) informs the lower wing tape offsets and 10/5 mm pitch. The aft edge of the fixed wing approximates the tape bed. The transition and end runs are estimated and the dimples are visual surface details. [Me-specific documentation](https://www.alexander-schleicher.de/tm-lta-wa/tm-flugzeuge/as-33-me-technische-mitteilungen/) distinguishes optional configurations.
- Public evidence does not establish the precise airfoils, hidden construction, complete component tolerances or a serial-number-specific CAD match. Existing wing, tail, engine, gear and fuselage shapes remain reconstructions. The empty cockpit intentionally exposes the reverse face of the shell and the forward motor-bay bulkhead.

## Validation
The exported GLB includes 637 mesh nodes and 240,132 triangles. Empty parent meshes remain as transforms. The opening sweep used all 81 frames plus 49 extra samples at the start of lift. It tested canopy descendants against the shell, mating ledge, two mounting webs and feet and rubber seal. Only the compressible seal overlaps the frame near closure. No seal deformation is simulated. This test excludes clearances to a future interior and unrelated control animations.

## Electric installation revision · 12 December 2026

The assembly and electric export source share the revised powerplant collection. The clean study retains the empty cockpit and D-KLME exterior. The simulator uses its existing cockpit, livery and flight dynamics with the updated powerplant. Explore the [animated inspection](http://127.0.0.1:4186/motor.html) or the [simulator model](http://127.0.0.1:4174/aircraft/as33-me/view.html).

| Blender frame | Pose |
|---|---|
| 1 / 81 / 164 | Canopy closed / open / closed |
| 180 / 228 | Stowed / doors open |
| 348 / 468 | Midway / mast raised |
| 612 / 900 | Indexed / fully stowed |

The [D-KLME bay](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0239.jpg), [motor head](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0245.jpg) and [side view](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0412.jpg) guided the fork, actuator, tray, inverter, cable runs and moving hatch supports. All added geometry and materials are original. The casing follows the [generic EMRAX 228 envelope](https://emrax.com/e-motors/emrax-228/). The 1,200 mm propeller, 960 mm nominal pitch at 75% radius and 75 mm bolt circle are preserved. See [EASA.A.656](https://www.easa.europa.eu/en/downloads/119201/en#page=12) and [EASA.P.004](https://www.easa.europa.eu/en/downloads/7901/en#page=8).

The mast extension of 8 mm is a visual estimate. The raised hub is at Y 2,021 mm and Z 1,596 mm in model coordinates. The stowed hub is at Y 3,030 mm and Z 674 mm. Exact installation dimensions and door kinematics remain unverified. The modeled hinges and crossed links use telescoping visual approximations. Door edge binding is simplified. The previously floating centre vent and red marking were omitted pending a confirmed mounting location.

**Verification.** Both saved Blender files were reopened at six timeline positions. The inspection cycle uses 24 fps with a 12-second deployment. Mesh tests sampled 289 frames each way and a 180° rotation sweep at 1° intervals. The rotating blades cleared the tested shell, canopy, doors and bulkhead. The smallest sampled tip-to-shell distance increased from about 2.5 mm to 10.5 mm. Pin joints, link feet and mating cable ends have intentional overlaps. These visual checks cannot establish real aircraft clearances.

Before the exterior detail pass, the simulator mesh had 324,948 triangles before runtime additions. The production GLB matched the source GLB byte for byte. The simulation viewer was checked stowed, midway and raised. An Oppdal free flight showed the motor extending and reaching its raised state. This check used zero throttle. No flight dynamics changed.

`node --test tests/as33-triangle-budget.test.mjs tests/as33-cockpit-motion.test.mjs tests/as33me-control-travel.test.mjs tests/as33me-flight.test.mjs` passed all 20 checks. `npm run build` completed.

## Exterior detail pass · 12 December 2026

[Open the exterior study](http://127.0.0.1:4186/exterior.html) to inspect the two tow fittings, cockpit air exits, fin light, ballast fittings, root cuffs, flexible seals and retracting wheels. The canopy and drive pages use the same updated exterior. The study cockpit remains empty. The Flightline aircraft retains its working cockpit, existing paint scheme and flight dynamics.

| Blender frame | Pose |
| --- | --- |
| 920 | Airbrakes closed after the motor cycle |
| 968 | Four stages raised |
| 1040 | Wheels down |
| 1094 | Wheels stowed |
| 1162 | Wheels down again |

The [EASA type certificate, page 11](https://www.easa.europa.eu/en/downloads/119201/en#page=11) specifies four upper-wing brake panels. The [D-KLME landing photograph](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0436-cropped.jpg) shows the lit fin, red top panels, pale lower stages, bright cleats and dark diagonal levers. The [manufacturer’s equipment list](https://www.alexander-schleicher.de/en/flugzeuge/as-33/) identifies the nose and centre-of-gravity releases. The [factory vent photograph](https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-009-Detail-Cockpitentl%C3%BCftung-WEB.jpg) and [D-KLME wing junction](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0256.jpg) informed the smaller fairings.

The release mouths, service caps and water outlets use surface-mounted relief. The paired vent locations, water fittings, service marks, hidden linkage, wheel housing, brake hose, light timing and airbrake travel are visual estimates. The animated parts illustrate appearance and motion. They are unsuitable as engineering or maintenance references.

The revised simulator asset has 342,869 triangles before runtime additions. Both saved Blender files were reopened. Wheel checks sampled all 55 gear frames against the covers and wheel tub. The main tyre, fork and brake line were checked against the shell and motor bay. The motor check sampled the wheel tub against selected moving components at six-frame intervals from 180 through 900. These are sampled mesh checks. The model has no engineering clearance certification.

### Main wheel inspection

[Brake side](http://127.0.0.1:4186/exterior.html#brake-side) and [hub side](http://127.0.0.1:4186/exterior.html#hub) isolate the mechanism. Use **Wheel** to turn the rim independently of the fork. The [side view](http://127.0.0.1:4186/exterior.html#side) approximates the parked attitude in the [D-KLME photograph](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0520.jpg).

The prior check missed the stationary trunnion pin crossing the tyre on 10 frames. The pin now follows the fork. The wheel keeps its original five fasteners, diameter of 348 mm and width of 116 mm. [Schleicher TM 02](https://www.alexander-schleicher.de/wp-content/uploads/2023/08/335_TM02_D_HB.pdf#page=1) specifies 5.00-5 tyres and alternative wheels. The model dimensions, guide cheeks, mountings and brake hardware are visual approximations.

In both Blender scenes the updated wheel was checked at 55 gear positions against surrounding geometry and at 120 spin angles against the stationary fork, brake and door parts. The simulator asset now has 344,389 triangles before runtime additions.

### Canopy surround revision

[Compare the renders](http://127.0.0.1:4186/rim.html) or [inspect the working canopy](http://127.0.0.1:4186/#photo). The opaque surround now meets the clear acrylic at a shared cut edge. Its estimated surface width is about 32 mm over the nose, 39 mm at the sides and 47 mm at the rear. The fine outer line is about 1.65 mm wide. The supplied three-quarter photograph and [D-KLME side view](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0520.jpg) informed the estimates. [Schleicher’s frame detail](https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-007-Detail-Haubengriffe-WEB.jpg) shows the separate inner rail and handle recesses.

The outer rim and inner return follow the canopy hinge. The fixed ledge and fasteners sit inside the fuselage. In 130 sampled opening poses the moving surround contacted the compressible gasket near closure and cleared the tested rigid surfaces. The simulator GLB has 345,607 triangles before runtime additions.

The historical dashboard report records a 4.96 mm maximum edge distance for the earlier instrument cover. Run `node --test tests/as33me-interior-refinement.test.mjs` to check the replacement in `AS33-Me-cockpit-fit.glb`. The test measures each of 80 forward edge vertices against the triangles of the bonded canopy surround in the closed pose. The largest gap measured 0.703 mm against a 2 mm limit. This checks the cockpit-fit overlay. The simulator's R2 flight deck uses a separate export.

### Exterior fittings and paint

[Inspect the tailwheel](http://127.0.0.1:4186/exterior.html#tailwheel) with the Gear up slider. The fork now carries a white dished hub between black blades. Two thin leaves fold inside the fixed cheek fairings. The rig clears the wheel before closing the leaves. The [manufacturer’s AS 33 description](https://www.alexander-schleicher.de/en/flugzeuge/as-33/) and [tailwheel photograph](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0247.jpg) informed the design. Frame 1040 shows the extended wheel, 1094 shows the closed doors and 1162 returns to the extended position.

The [nose inlet](http://127.0.0.1:4186/#intake) has a rolled lip and a recessed dark throat estimated from the supplied photograph. The [grip surrounds](http://127.0.0.1:4186/#latches) follow the [factory close-up](https://www.alexander-schleicher.de/wp-content/uploads/2020/05/AS-33-007-Detail-Haubengriffe-WEB.jpg). Both levers sit along the rail. The simulator uses a 14 mm inboard offset to clear its existing cockpit trim. The [badge](http://127.0.0.1:4186/#badge), root trim and registration use higher resolution graphics based on the [D-KLME side view](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0520.jpg). Flightline retains its own livery. Profiles, graphics, dimensions and animation timing are visual estimates.

The Blender sweep sampled 55 positions in each scene. The tyre, fork and axle hardware cleared the leaves, bay returns, fuselage and fin. Paddle checks sampled 21 study poses and 31 simulator source poses with no contact against the tested supports. The simulator aircraft has 344,864 triangles before runtime additions. The targeted motion, flight and triangle budget tests passed. The production build includes both the updated aircraft and the matching interior overlay.

### Surface and shape review · 18 m

[Compare the previous and revised aircraft at eight matched angles](http://127.0.0.1:4186/compare/) or [orbit the current model](http://127.0.0.1:4186/#photo). The comparison includes the new daylight environment. The study retains the empty cockpit. The Flightline model keeps its cockpit, livery, lighting and existing runtime shader treatment. Its geometry includes the updated winglets, tip wheels, nose, root transitions, panel and hatch seams, and tailwheel fairings.

The [EASA type certificate, section B.III.4](https://www.easa.europa.eu/en/downloads/119201/en#page=11) and [Schleicher specifications](https://www.alexander-schleicher.de/en/flugzeuge/as-33/) give the overall dimensions. The assembled study measures 17.99999 m across and 6.50000 m long at the restored inlet datum. The same midpoint method as above gives 9.9954 m² projected area. These are checks on the assembled model. The simulator retains its original longitudinal coordinates so the existing rig and cockpit stay aligned.

The [D-KLME photograph](https://nordicgliding.com/wp-content/uploads/2023/04/IMG_0412.jpg) shows a rounded winglet and a partially enclosed amber wheel. The model now has a 52 mm roller between two cheeks with an exposed axle end. Its size and the recess depth are estimated. The winglet upper leading edge has three extra stations in the final swept section. The stationary trailing-edge fillets follow tangents sampled on the fuselage and wing root. The tailwheel returns taper into the fin. The shell and trim still approximate the production profiles.

The Blender study includes a packed outdoor environment, polished gelcoat with spatial roughness variation and transmissive acrylic. The study viewer uses the project's outdoor environment, a 1.49 refractive index, 3.4 mm effective optical thickness and simulated cloud reflections. The optical thickness, tint, surface polish, tape edges and installed clearances are visual estimates.

Reopening the master and clean study confirmed the dimensions and packed environment. The wing wheels cleared the housing and wing surface. At 55 gear positions in both rigs there was no detected collision with the new fairings. The canopy met its compressible gasket but cleared the rigid body during the opening sweep. In 181 sampled mast poses the moving hatch edges cleared the tested blades, motor and pylon. The packaged aircraft has 348,476 triangles before the runtime yaw string and propeller disc. All 20 targeted motion, flight and triangle tests passed. The built aircraft matched the installed file byte for byte.
