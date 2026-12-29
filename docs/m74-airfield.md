# M74 · Bjorli airfield

Open [Bjorli self-launch](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1). The scenery defaults on for Bjorli outside the water and vegetation editors. Reload with `field74=0` for the earlier scenery. The flight model, contact elevation and weather simulation are unchanged.

## Visual changes

- The grass and apron margins mix existing grass, soil and gravel scans at rotated scales. Three extra texture samples fade out with distance and pixel footprint by 430 m. The relief is visual only.
- Clear daylight shifts some diffuse light into the direct beam while preserving irradiance on level ground. Ground colour approximates reflected light. Near shadow receivers use a slope-dependent bias with the existing two shadow maps.
- Fifteen individual trees and five shrubs break up the clubhouse boundary. Only those placements may override coarse built-up and bare land-cover cells. Water, slope, runway and obstruction checks still apply.
- The parked cars have graded glass, trim and wheel detailing. Three trailers gain seals, catches, lamps, wheel hardware and hitches in a shared batch with the bench fittings.
- Warmer sunlit slopes, cooler shaded slopes and altitude-dependent haze separate the valley ridges. The tint fades away by 32 km.

Tree positions, species, heights and equipment fittings are visual estimates based on the [previous Bjorli review](bjorli-photo-review.md). The lighting is an approximation. No new external assets were imported.

## Reproduction

Start Vite with `npm run dev -- --port 4175`. In another shell run the following commands separately.

```sh
node scripts/m73-check.mjs
node scripts/m73-check.mjs --m74
node scripts/m73-check.mjs --m74 --live
```

The first two runs log per-phase browser frame intervals and save parked views in ignored temporary directories. The last leaves Chrome at preflight for manual control. The [inspection viewer](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&atmosphere=cinematic&cockpitinspect=1&meacceptance=midday&airfieldinspect=1&field74=1) includes a Trailer row viewpoint.

```sh
node --test tests/{m74-airfield,bjorli-airfield,bjorli-building-contact,bjorli-ground-changes,bjorli-ground-material,bjorli-pavement,bjorli-photo-pass,bjorli-verge,babylon-aerial-perspective,babylon-cinematic-daylight,babylon-materials,babylon-scenery-shadows,m11-verge,m12-ground,m37-daylight,m43-mountain-daylight,m44-valley-air,m47-daylight,as33-flight,as33me-flight}.test.mjs tests/{bjorli-vegetation-budget,m11-vegetation,vegetation-lod,vegetation-species,molde-vegetation}.test.mjs
npm run build
```

## Flight measurements

Apple M5, Chrome 159 headless WebGPU, 1440 × 900, M66 clouds and M73 vegetation. Two runs per version, using the AS 33 Me cockpit from cold start to climb. After a reset, the automated dry runway 30 landing uses a 10 kt right crosswind and switches to chase view after 2.2 seconds. The two exercises are separate. FPS is the reciprocal of mean animation frame time. P95 is the 95th percentile interval in milliseconds. These are browser timings without GPU timestamps or isolated host load.

Each cell gives FPS / p95 ms. The first pair was separated by implementation work. The repeat pair ran back to back, baseline first.

| Phase | Before | M74 | Repeat before | Repeat M74 |
| --- | ---: | ---: | ---: | ---: |
| Takeoff roll | 21.8 / 66.8 | 15.2 / 100.0 | 20.2 / 66.7 | 19.0 / 66.8 |
| Final approach | 16.8 / 100.0 | 10.6 / 166.6 | 16.4 / 99.9 | 15.0 / 100.0 |
| Flare | 20.2 / 66.7 | 13.1 / 116.6 | 18.9 / 66.7 | 17.9 / 83.3 |
| Rollout | 22.7 / 66.6 | 16.4 / 83.4 | 20.0 / 66.7 | 19.7 / 66.7 |

Host load was unusually high in the first M74 run. Both comparisons showed lower FPS with M74. The repeat lost roughly 6% on takeoff and 9% on final. The adaptive verge quality indicator reached 0 in all four runs. Final approach remains the slowest phase. This sample cannot isolate individual rendering costs.

All four flights reached climb. All four landings touched down 113 m along the runway at 56.9 kt IAS, 1.0 m/s down and a signed lateral offset of −2.2 m. Each recorded zero bounces and a 246 m roll to rest.

The separate 1360 × 800 cinematic midday inspection covered Drop zone, Trailer row, Overview, Club parking and Approach. All five airfield assets loaded and reported grounded, with 20 accepted placements and two 1024 shadow maps. All 104 focused tests and the production build passed on Node 22.23.5.

## Club apron follow-up

The [X-Plane ENLB listing](https://forums.x-plane.org/files/file/100203-enlb-bjorli-flyplass-v10/) prompted a closer look at activity around the buildings. Only the indexed description was accessible. The forum gallery could not be verified. No assets were taken from the package.

The portable Lesja Fallskjermklubb check-in shelter is an illustrative event-day arrangement, with a folding table, cases and mats. Its location and graphics are invented. The shelter adds one indexed mesh with 1,604 triangles and a small canvas atlas. Parking tracks and diffuse contact shading are generated into the existing apron wear channel. They assume the static parking arrangement. These details follow the M74 switch and have no collision or flight effects.

The Chrome inspection at 1360 × 800 covered Club parking, Trailer row, Drop zone, Overview and Approach. All five assets reported grounded with no loading errors. The overview still shows repetitive turf bands and low ground resolution around the access road. The flight measurements above predate the shelter. No comparative performance claim is made for this addition.

```sh
node --test tests/{m74-airfield,bjorli-airfield,bjorli-pavement,bjorli-photo-pass,bjorli-ground-changes,bjorli-building-contact}.test.mjs
npm run build
```
