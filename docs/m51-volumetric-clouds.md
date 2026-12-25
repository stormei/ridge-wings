# M51 · RidgeWings volumetric cumulus

Select **Soaring weather** at Bjorli in flight or Explorer. M51 is now the default. Use `&scenery51=0` to compare the M50 renderer and `&scenery51=1` for M51. Select **Takram Vanilla** under Cloud Mode to compare the weather-only shader. It uses the project's Babylon adaptation of Takram. The weather-only comparison does not position clouds according to thermal activity.

## Renderer

The new WGSL in `src/rendering/babylon/ridge-clouds.js` shares the existing Takram texture assets, weather layers, atmosphere, light integration and temporal history. The parcel guide stays read-only. The incoming supply, condensate, advection and ceiling come from the same simulation as before. No new assets or dependencies are required.

M50 added a second minimum density after shape erosion. M51 evaluates condensation using height inside the sheared local column, two scales of moving noise where supported and a supply-dependent lower boundary. A smooth union with the regional density precedes fine erosion. Camera, shadow and reflection rays use this same medium. The existing convergence of the fine erosion with distance still applies. The new density is an artistic approximation of mixing and entrainment. It cannot predict actual water content or guarantee lift.

The main view advances the depth sampling phase by the fractional golden ratio each step, seeded by the existing blue noise. The maximum displacement is 0.405 strides, smaller than the minimum initial entry fraction of 0.435. This aims to break up coherent sampling rings without increasing the step count. Reflected rays retain their old sample positions. The main daylight pass uses the existing solar transmission to approximate diffuse light returning to shaded cores. No additional volume textures, history buffers, passes or shadow rays are allocated.

## Verification

Run `node --test tests/m51-ridge-clouds.test.mjs tests/m50-thermal-crowns.test.mjs tests/m49-cloud-optics.test.mjs tests/m48-parcel-clouds.test.mjs tests/thermal-*.test.mjs` and `npm run build -- --outDir tmp/m51/build`. The wider suite of 203 focused checks and the production build passed. Hashes of the atmosphere modules, thermal guide and frozen M27 and M35 benchmarks matched their pre-edit values. Static shader checks compare sampling calls across all four tiers. GPU time also depends on occupied volume and early exits.

## Initial results

Chrome 159 WebGPU on Apple M5, 1440 × 900, standard atmosphere and cinematic clouds at 720 × 450. The first single-window comparison varied with refresh cadence. The table uses the reverse order run, M51 first then M50. Each entry reports M50 → M51. The times are medians of three 126-frame window statistics, in milliseconds.

| View | Median | p95 | Cumulus motion GPU | Intervals over 25 ms out of 378 |
| --- | --- | --- | --- | --- |
| Cockpit valley | 33.3 → 33.2 | 50.0 → 33.4 | 0.98 → 2.16 | 289 → 187 |
| Cockpit near | 33.3 → 33.3 | 50.0 → 33.4 | 1.44 → 3.15 | 295 → 227 |
| Explorer valley | 16.7 → 16.7 | 33.4 → 33.4 | 2.56 → 2.82 | 119 → 133 |
| Explorer near | 16.7 → 16.7 | 33.4 → 33.4 | 2.88 → 3.15 | 120 → 148 |

GPU and presentation timing moved in opposite directions in the cockpit. Explorer shows a small GPU cost increase and more long intervals. Performance parity is unverified. The initial prototype therefore remained opt-in. The close crown has a visible opening and a persistent dark underside. These fixed views do not reproduce the exact supplied screenshot, prove that all banding is gone, or test continuous flight. The shader comparison was captured before changing the page-load switch to opt-in. The M51 shader code is identical.

## Finishing pass

The secondary noise octave now contributes more to the outer lobes than to the core of a well-fed plume. The available moisture limits the strength of erosion in the centre. A longer taper below the parcel ceiling softens the shoulder. The lower boundary uses a supply-dependent ramp and the same moving noise as the crown. More indirect daylight reaches the darkest part of the base. These are approximations for the rendered density and light. The simulation supplies exactly the same parcels as before.

For a cap at or above 0.22, the regional low cloud already has zero weight. The renderer now tests for that case before reading regional weather and skips the street calculation where it cannot contribute. An overlapping upper layer still receives its weather. There is no change to render resolution, texture sizes or ray budgets.

### Route

Run `node scripts/m48-visual-flight.mjs --m51 --shaded-base` for the strict shaded-base pilot. The AS 33 Me started airborne at 2,280 m MSL with strong convection, 48% cloud cover, a nominal 2,333 m MSL base and 4 m/s wind from 140°. Fixed waypoints guide navigation. The pilot projects a candidate from sampled 800 × 500 WebGPU images with the configured base, wind and aircraft altitude. JSBSim runs accelerated at 120 Hz. This is an airborne arrival within 500 m of Molde, without a landing or continuous browser timing.

The strict pilot covered 82.6 km in 37 min 16 s, arriving at 1,007 m MSL with 812 m minimum recorded clearance. It chose one target and stopped after losing 22 m. Arrival does not demonstrate reliable visual identification of lift. The strict filter depends on pixel brightness and contrast, so changes in appearance can affect its choices even with identical thermal physics.

The original pilot (`node scripts/m48-visual-flight.mjs --m51`) covered 85.8 km in 39 min 32 s and arrived at 446 m MSL. The four attempts lost 22, 22, 4 and 22 m. The third averaged 1.07 m/s of thermal lift over two circles. Neither pilot gained altitude in a selected turn. The unchanged weather and thermal guide hashes establish model continuity. They do not imply identical flight paths or equally useful cues.

### Matched timing

Chrome 159, WebGPU on Apple M5, standard atmosphere, cinematic 720 × 450 clouds, 1440 × 900 viewport and 1.00 render scale. Each view uses three consecutive 126-interval windows after warmup. Times are the median of the window statistics, M50 → revised M51 in ms.

| Fixed camera | Median | p95 | Intervals over 25 ms out of 378 |
| --- | --- | --- | --- |
| Cockpit valley | 33.3 → 33.3 | 50.0 → 50.0 | 214 → 298 |
| Cockpit near | 33.3 → 33.2 | 50.0 → 33.4 | 266 → 196 |
| Explorer valley | 33.4 → 16.7 | 50.1 → 33.4 | 312 → 97 |
| Explorer near | 33.4 → 16.7 | 66.7 → 33.4 | 371 → 115 |

The separate sessions have variable frame pacing. The increase in long cockpit valley frames warrants monitoring. These results do not demonstrate a sustained speedup. Inspect the close crown for the previous opening and the low view for base softness. The sky captures use a pinned cloud clock, so they do not test temporal stability while circling.

In a separate diagnostic, both colour passes rendered the same cockpit view and reused the same guide and shadow atlas within each frame. With M51 first, valley GPU medians were 1.70 ms for M51 and 1.61 for M50. Near cloud they were 2.49 and 2.36. Reversing order gave 1.77 and 1.64 in the valley, 2.49 and 2.36 near cloud. This isolates the colour pass only. M51 stayed opt-in at that stage because the small cost persisted. The captures and flights used M51 as the temporary default. The final switch and flight script flag select identical shader code explicitly. The comparison crown lost the conspicuous opening seen during initial development, though the lower boundary can still look too level.

## Final rendering pass

The fourth of five trials is the shipping candidate. A fifth trial added smaller, sharper folds but the same visual pilot lost height on all three attempts. The fourth preserves more coherent shadows underneath active cells. The base rises unevenly around thinning and weakening edges. Scattered low clouds near the viewer fade toward the existing parcel field when all sources supply physical cloud data. The fade uses the inner 23–34% of the guide width on each side and relaxes as deck cover rises from 34% to 58%. Higher layers can still overlap. This reduces unrelated nearby targets while leaving regional weather visible farther away. Clouds can persist after useful lift has faded.

The renderer skips weather reads where the guide fully owns the low layer. It approximates the local weather projection on the positive Y cube face, tested analytically through 150 km. Empty samples can advance up to 2.5 nominal steps capped at 90 m when that exceeds the existing stride. Very narrow isolated wisps may disappear between samples. Primary occupied samples retain their detail. Sun rays use coarser density and reuse the origin for short first intervals, with a gradient correction from the next sample. This trades fine shadow detail for less GPU work.

### Visual navigation

Run `node scripts/m48-visual-flight.mjs --shaded-base` for the new default or add `--m50` for the old renderer. The same accelerated scenario above covered 85.17 km in 38 min 26 s, arriving airborne at 815 m MSL. The pilot used rendered sky images to choose lift targets. Preset wind and base, instruments and fixed waypoints supported projection and navigation. No hidden thermal strength entered target selection. The first attempt gained 65.8 m in two turns with 2.03 m/s mean thermal lift measured afterwards. The second lost 22.0 m before the pilot broke off. The previous strict run had no successful climb. One successful choice out of two in a repeatedly tuned scenario cannot establish a general hit rate.

### GPU comparison

Same hardware and settings as the matched timing above. The local Vite diagnostic ran two colour passes with the same camera, guide and shadow atlas per frame. Each value is a median of three window medians from GPU timestamps. Reverse order checks guard against a second-pass cache advantage. These numbers isolate the cloud colour pass.

| View and first draw | Valley M50 → M51 (ms) | Near M50 → M51 (ms) |
| --- | --- | --- |
| Cockpit, M51 first | 2.03 → 1.97 | 2.95 → 2.82 |
| Cockpit, M50 first | 1.41 → 1.38 | 2.95 → 2.88 |
| Explorer, M51 first | 1.90 → 1.80 | 2.29 → 2.23 |

The previous colour-pass penalty was absent in these views. Small differences are sensitive to clock speed, weather and occupancy. The duplicate pass shares one shadow atlas, so this comparison cannot establish whole-frame performance. Local diagnostics used `node tmp/m51loop/repeat.mjs fourth --paired --crowns`, the same command with label `beforefourth` and `node tmp/m51loop/explorer.mjs final --paired --crowns`. The diagnostic harness and captures are local, outside version control.

The single-renderer run (`node tmp/m51loop/repeat.mjs tuned --crowns`) used the same four fixed timing views with pass profiling. Median frame interval was 16.7 ms and p95 was 33.4 ms in each. Of 378 intervals per view, 112 and 111 exceeded 25 ms in cockpit valley and near, 78 and 136 in Explorer valley and near. Separate sessions varied considerably. For example the cockpit valley cloud GPU median was 1.57 ms versus an earlier M50 session at 0.98 ms, even though frame intervals were shorter. Use paired timings for shader comparisons. Neither run measures sustained frame pacing on the accelerated flight. Eight matched views were checked in the local comparison viewer. Some isolated crowns still look pointed and some bases too even.

Final verification on Node 22.23.5 passed all 205 focused checks and `npm run build -- --outDir tmp/m51loop/build2`. The 25 starting hashes for the atmosphere, thermal guide and frozen benchmarks matched.

## Continuous cockpit flight and cloud base refinement

The M51 parcel shader now gives the intermediate noise octave more influence over crown shape. Erosion increases toward the top. A replenished column keeps a fuller upper shoulder and a coherent condensation shelf. Thinning margins lift and break apart more quickly as supply drops. This changes the visible response to the existing supply signal in the shared view, reflection and shadow medium. The thermal field, atmospheric time step, guide, texture reads, march budgets and M27 and M35 benchmarks are unchanged.

As an illustrative calculation, hold cap at 0.6, average 100 height midpoints and independently vary both shape and secondary lobe from 0.636 to 0.956 in increments of 0.04. In the bottom quarter, mean plume before fine erosion goes from 0.024 to 0.008 with zero feed, and 0.425 to 0.441 at full feed. The top quarter at full feed goes from 0.149 to 0.186. These dimensionless shader estimates measure separation of active and fading columns. They cannot establish pilot success rates.

Run `node scripts/bjorli-molde-realtime.mjs --visual` with Chrome WebGPU and a single rendering window. Keep the laptop open. Results go to a new ignored `tmp/bjorli-molde-*` directory. The test starts the AS 33 Me airborne at 2,280 m MSL with a 68 kt target, June 21 at 14:00, strong cumulus, 48% cover, 8 kt from 140° and a nominal 2,333 m MSL base. It runs the browser's fixed-step flight model at 1×. Lift guide off. Navigation follows fixed waypoints. The pilot looks upward along the route through the canopy and selects only from visible RGB. It uses the preset base, wind and camera geometry to estimate an intercept and ordinary instruments to control the aircraft. Terrain may veto a diversion. The clearance check is a coarse simulation test and cannot guarantee the flight path. Scans are spaced at least 30 seconds apart and limited to 130–550 m below base. Outside that range the flight continues on course. Cloud or lift coordinates, the vario, atmospheric samples and lift overlays never select targets.

Two earlier flights stopped around 20 minutes when the page lost the flight state. Mac sleep was logged during testing. Their results are excluded. One early diversion passed within 44 m of terrain before the terrain check and scan limits were added.

The uninterrupted run flew 86.74 km in 2,075.98 simulated seconds and 2,075.89 elapsed seconds. Arrival was airborne 500 m from Molde at 525 m MSL with 524 m minimum clearance. Nine scans gave three attempts, all in the initial part of the route. The first gained 29.7 m over two turns (46.0 m energy height). The other two broke off after losses of 22.0 m each (13.0 and 18.2 m energy height lost). The shader makes feed more distinct, but one climb in three is insufficient evidence of improved target reliability. The projection cannot resolve overlapping bases or guarantee that lift remains at the projected location.

Chrome 159.0.8154.113, Apple M5, 1440 × 900, cinematic clouds. Across 100,457 intervals including screenshot overhead, median was 16.7 ms, p95 33.4 ms, p99 50.1 ms and maximum 250 ms. 101 intervals exceeded 75 ms. No hidden frames, terrain fetch failures or reported browser errors. This run has no matching full-flight control.

Separate paired colour-pass comparisons against the previous M51 using the same local protocol gave 1.64 → 1.64 ms in the cockpit valley and 2.23 → 2.29 ms near clouds. With draw order reversed these were 1.57 → 1.57 and 2.29 → 2.29 ms. Explorer gave 1.77 → 1.77 and 2.23 → 2.23 ms. No repeatable penalty was observed. The measurements do not exclude smaller costs.

Run `node --test tests/m51-*.test.mjs tests/m50-*.test.mjs tests/thermal-*.test.mjs` and `npm run build -- --outDir tmp/m51next/build`. The broader 208 focused checks passed on Node 22.23.5, production bundling succeeded and all 25 starting hashes matched.
