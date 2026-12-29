# M76 · Bjorli terrain and lighting

[Fly the AS 33 Me](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1&field75=1&field76=1) or [inspect the scenery](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&atmosphere=cinematic&cockpitinspect=1&meacceptance=midday&airfieldinspect=1&field76=1). The new detail defaults on at Bjorli with M75 active outside the water and vegetation editors. Set `field76=0` and reload for comparison.

## What changed

1. The 3.2 km land-cover texture is 2048 square instead of 1024, giving 1.56 m mask cells. The apron wear texture is 1024 square instead of 512. Together these changes cost about 20 MiB of extra RGBA8 storage with mipmaps. A finer rotated scan gives nearby grass more texture. The aerial imagery resolution is unchanged.
2. At the apron, individual tapered blades replace grass cards on thinning margins. The denser core keeps overlapping cutouts. The runway grass texture uses more of its width.
3. Near the clearing, spread varies by species, stand density and patch. Tree meshes and distant billboards share the new diameter. Cinematic foliage has cooler needles and less yellow birch highlights. Tree locations and planting exclusions are retained.
4. Denser contact shading grounds the buildings, shelter feet, bench supports and trailer jacks. These contact terms work alongside the existing dynamic shadows.
5. Clear skies shift a larger share of diffuse light into the direct beam while holding level irradiance constant. Low sun warms reflected ground light. This is a lighting approximation.
6. Seven access track segments follow the existing mapped road lines behind the club. The surface blends gravel, wheel paths and irregular edges into the terrain. These are visual estimates and do not alter wheel contact.
7. Small stones, brown debris and low bushes share the gravel geometry on the graded banks. There are no additional shadow maps or collision objects.
8. Filtered rock bedding, drainage and the existing rubble scan modulate the relief and colour of exposed mountain faces. The changes are visual only.
9. More haze is concentrated near the valley floor, with a smaller aerosol contribution near upper slopes. Visibility settings, lift and wind are unchanged.
10. The automatic tree mode uses shorter detail radii in live Me flight. The CPU and shader use the same transition distances. On high-density displays, the initial scenery scale caps supersampling near 1.5 million pixels with a floor of one output pixel per CSS pixel before adaptive scaling. The landscape minimum is 76% at 1440 × 900, about 69% at 1710 × 913 and no lower than 65% on larger windows. In live AS 33 Me flight this ceiling also limits the 3D composite on Retina screens. The cockpit can look softer. The HTML interface is unaffected. Add `&nativeOutput=1` to request the original aircraft pixel ratio. The fixed benchmark and inspection modes retain their original budgets. Dry ground samples are skipped on fully grass-covered patches.

All added detail uses existing project imagery, scans and original procedural geometry. No external assets were imported. The AS 33 model, flight dynamics, JSBSim timestep and controls were left unchanged.

## Reproduce

Use Node 22.12 or newer on the Node 22 line. Start Vite with `npm run dev -- --port 4175` and run each browser check separately.

```sh
node scripts/m73-check.mjs --m75
node scripts/m73-check.mjs --m76
node scripts/m73-check.mjs --m76 --retina --native
node scripts/m73-check.mjs --m76 --retina
node scripts/m73-check.mjs --m76 --live
node --test tests/{m75-airfield,m74-airfield,render-scale,bjorli-airfield,bjorli-building-contact,bjorli-ground-changes,bjorli-ground-material,bjorli-pavement,bjorli-photo-pass,bjorli-verge,bjorli-vegetation-budget,babylon-materials,babylon-scenery-shadows,m11-verge,m12-ground,m11-vegetation,vegetation-lod,vegetation-species,as33-flight,as33me-flight}.test.mjs tests/{m76-airfield,babylon-aerial-perspective,babylon-cinematic-daylight,m37-daylight,m41-rocks,m43-mountain-daylight,m44-valley-air,m47-daylight,m53-rock-plants}.test.mjs tests/babylon-as33-performance.test.mjs
npm run build
```

The automated checks use the same cold-start cockpit sequence through climb. A reset separates this from an assisted dry runway 30 landing in a 10 kt right crosswind. The view switches to chase 2.2 seconds into the landing exercise. The live option leaves control with the pilot at preflight.

## Measurements

Apple M5, Chrome 159 headless WebGPU, 1440 × 900 output, M66 clouds, Vite development server. One flight pair with adaptive scenery enabled. Local copies of the flight harness also sampled the canvas counters every five seconds. Mean FPS is the reciprocal of mean animation-frame interval. P95 is the 95th percentile interval in milliseconds. These are browser timings without hardware GPU timestamps. The 30 FPS target is evaluated on phase averages. The figures do not guarantee a frame-time floor or the same performance at full display resolution.

| Phase | M75 FPS | M76 FPS | M75 p95 ms | M76 p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Takeoff roll | 59.5 | 59.1 | 16.8 | 16.8 |
| Final | 46.8 | 42.4 | 33.4 | 33.4 |
| Flare | 49.4 | 49.1 | 33.4 | 33.4 |
| Rollout | 49.6 | 48.4 | 33.4 | 33.4 |

Both versions exceeded 30 FPS in each phase. M76 was slower, most visibly on final. Both used scale 1.00 through takeoff and reached 0.76 during landing. Sampled cloud quality stayed cinematic on the reference flight and stepped down to high during the M76 landing. The M75 takeoff samples ranged from 885k to 1.60M vegetation triangles and M76 from 632k to 1.31M. This is a reduction in sampled geometry, not evidence of a frame-rate improvement. These runs were much faster than the previous M75 session, so only the same-session reference is used here.

Both landed at 56.9 kt IAS, 113 m down the runway with a 1.0 m/s sink rate, zero bounces and a 246 m rollout.

## High-DPI check

The additional headless exercise used a 1710 × 913 CSS viewport at device scale factor 2. The original native composite produced 3420 × 1826. It averaged 29.0 FPS on takeoff and 29.5 on final. An intermediate 1983 × 1059 cap gave 45.7 and 29.4 FPS respectively. Those runs used the original 0.76 minimum landscape scale. The final pass also scales that minimum with viewport area. The native switch restores the composite resolution only. It does not disable the landscape controller.

| Phase | Native FPS | Intermediate FPS | Final M76 FPS | Final M76 p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Takeoff roll | 29.0 | 45.7 | 49.3 | 33.4 |
| Final approach | 29.5 | 29.4 | 36.8 | 33.5 |
| Flare | 31.3 | 35.4 | 43.8 | 33.4 |
| Rollout | 37.7 | 40.0 | 44.7 | 33.4 |

The final high-DPI check used 1710 × 913 output. The scenery scale was 0.70 at climb and 0.69 at the end of rollout. It met the average target in each phase at the cost of reduced sharpness. All three landings recorded zero bounces and 246 m rolls. The 1440 × 900 run above preceded the high-DPI budget adjustments. Those changes leave the 1440 × 900 scale limits at 1.00 maximum and 0.76 minimum.

The focused Node suite passed 153 tests including the AS 33 Es and Me WASM checks. Neither the aircraft assets nor the dynamics were edited.

The production build passed. Chrome inspection at cinematic midday covered Drop zone, Access road, Overview, Approach, Club parking and Forest edge. The three facility assets loaded and were grounded, with 20 authored plants and two 1024 shadow maps. After flight timing, a colour-only adjustment darkened the outer apron blades to match the adjoining grass. The Drop zone view, tests and build were repeated after this adjustment. Timing was not repeated for the colour change.
