# M77 · Bjorli scenery comparison

Open [M77](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1&field75=1&field76=1&field77=1) or [M76](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1&field75=1&field76=1&field77=0) on the test server. The opt-in requires Bjorli with the M74–76 scenery enabled. Other locations and the water and vegetation editors are excluded.

**Compare M76 / Compare M77** appears at setup and beside Windsock while parked. It reloads the page to replace the complete shader set. Select self-launch again. The URL retains the aircraft and query options. Flight state, changes made during a flight and the exact cloud positions are not synchronized. In the airfield inspector, include `field77=1` or `field77=0` to compare from the same named view.

## Rendering changes

1. Nearby tree meshes have asymmetric branches. Transmitted light favours broadleaf tips over needles and follows sun visibility.
2. The moving cloud atlas produces darker partial shadows while retaining clear sunlight.
3. Low valley paths scatter more blue light across distant ridges. Sun-facing haze warms at low sun angles.
4. Exposed rock joints darken and loose stone takes on a warmer mineral tint. Cinematic mode also modifies relief normals using existing strata and rubble.
5. Cockpit brightness responds quickly to direct glare and more gradually to shaded instruments.
6. Rounded contact masks ground the buildings. Local shelter darkens lower crowns and terrain cavities without an extra screen-space pass.
7. Grass and near vegetation use the mast wind within 1.2 km when available, then filtered flight wind farther away. A smoothed world-space gust moves upper branches, shrubs and blades. Mesh motion fades by 310 m. This is visual motion only.
8. The photographic terrain uses bounded local contrast, a slight colour correction and a less regular close texture repeat. Source imagery resolution is unchanged.
9. Lake shallows have a mineral tint. Shore distance and cove variation affect wind roughness and the width of reflected sunlight. This approximation uses existing water data.
10. Two consecutive FPS samples below 37 increase pressure one step at a time. Cloud resolution is capped and automatic vegetation range decreases by 8% per step. At the second step landscape scale may fall another 0.06 with a 0.61 lower limit. Nine samples over 48 FPS restore one step. This trades sharpness for frame time. The controller leaves manual tree modes alone.

No aircraft assets, JSBSim parameters, air mass, contact heights or simulation timestep were changed for M77.

## Verification

Run Vite on port 4175 and run these commands separately. The timing script samples animation frames by coach phase, launches through liftoff, resets and starts a separate assisted right-crosswind final. The brief climb sample cannot establish sustained climb performance.

```sh
node scripts/m73-check.mjs --m76 --retina
node scripts/m73-check.mjs --m77 --retina
node scripts/m73-check.mjs --m77 --compare
node scripts/m73-check.mjs --m77 --live
node --test tests/m77-airfield.test.mjs tests/m76-airfield.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run typecheck:water
npm run test:water
npm run build
```

## Measured results

One consecutive pair on Apple M5, headless Chrome 159 WebGPU (Metal), 1710 × 913 CSS at DPR 2 with 1710 × 913 composite, standard atmosphere, m66 clouds and adaptive scaling. Timing excludes inspection and build work. The launch and landing are separate exercises. Frame intervals are browser animation callbacks. GPU timestamps were unavailable.

| Phase | M76 FPS | M77 FPS | M76 p95 ms | M77 p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Takeoff roll | 59.8 | 59.6 | 16.8 | 16.8 |
| Final | 53.8 | 51.0 | 33.3 | 33.4 |
| Flare | 57.4 | 56.9 | 16.8 | 33.2 |
| Rollout | 59.1 | 58.3 | 16.8 | 16.8 |

Both runs sampled 1.00 landscape scale at climb. At the end of the landing M76 sampled 0.90 and M77 sampled 0.80. The script records these endpoints only. Each phase averaged over 30 FPS with some slower frames, especially on final. Cache, streaming, power and foreground workloads can change the results. The measurements do not establish a minimum FPS, native Retina performance or a cinematic flight rate.

Both landings recorded 56.9 kt IAS, 1.0 m/s descent, zero bounces, 246 m rollout, 39 mm compression and 4.5 m maximum offset. The focused suite passed 161 tests including AS 33 Es and Me, with another 42 water checks passing. Type checking for water and the production build passed.

The parked comparison button completed M77 → M76 → M77 at 1440 × 900. Separate cinematic midday inspection covered Drop zone, Access road, Overview, Approach, Club parking and Forest edge. All three facility assets reported loaded and grounded. Inspection counts showed 20 authored trees and two 1024 shadow maps.
