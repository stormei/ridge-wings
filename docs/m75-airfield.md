# M75 · Bjorli in flight

[Start the AS 33 Me](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1&field75=1) or [inspect the airfield](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&atmosphere=cinematic&cockpitinspect=1&meacceptance=midday&airfieldinspect=1&field74=1&field75=1). Reload with `field75=0` for M74. The new detail defaults on for Bjorli when M74 is enabled outside the water and vegetation editors.

## Changes and assumptions

1. Ground beyond the apron retains more of the existing aerial colours, especially access tracks and exposed soil. A rotated gravel scan adds close detail. This does not increase the resolution of the imagery.
2. A patch field softens the long mowing bands visible in the source photo. Verge tufts now vary in height across the strip and spread farther along the apron margins. The short grass practice track remains visible.
3. Existing forest slots within 84 m of the clearance boundary get clustered shade variation and shorter unmeasured trees. Explicit placements and measured heights retain their prior values. The tree count and runway exclusions stay unchanged.
4. The hangar and clubhouse use stronger timber occlusion and revised roof and window finishes. The panes approximate a view-dependent ridge and sky reflection. They do not reflect nearby moving objects.
5. Three static figures and a noticeboard share one mesh near the check-in shelter. A second mesh follows terrain along an inferred boundary behind the hangar. The reference was the existing Map alignment photograph. The rail design, people and event are illustrative and have no collision model. The group hides beyond 310 m from the club origin. No external assets were imported.
6. Under sustained pressure the AS 33 Me scenery scale can drop to 0.76 per axis. The aircraft composite retains native resolution. The lower limit trades landscape sharpness for fewer shaded pixels. The fixed inspection and full-flight benchmark modes retain their previous scale policy. The flight model and weather are unchanged.

## Checks

Use Node 22 and start Vite on port 4175. Run each flight separately.

```sh
npm run dev -- --port 4175
node scripts/m73-check.mjs --m74
node scripts/m73-check.mjs --m75
node scripts/m73-check.mjs --m75 --live
node --test tests/{m75-airfield,m74-airfield,render-scale,bjorli-airfield,bjorli-building-contact,bjorli-ground-changes,bjorli-ground-material,bjorli-pavement,bjorli-photo-pass,bjorli-verge,bjorli-vegetation-budget,babylon-materials,babylon-scenery-shadows,m11-verge,m12-ground,m11-vegetation,vegetation-lod,vegetation-species,as33-flight,as33me-flight}.test.mjs
npm run build
```

The first two flight commands time the same M66 cloud setup and cold start through climb, then reset to an assisted dry runway 30 landing with a 10 kt right crosswind. The camera switches to chase after 2.2 seconds on final. The live command leaves control with the pilot at preflight.

The browser inspection used cinematic midday at 1360 × 800. Views included Club parking, Drop zone, Overview, Approach, Forest edge and Hangar. All five facility assets reported loaded and grounded. The comparison uses the existing simulator and source imagery. No third-party simulator was measured.

## Flight results

Apple M5, Chrome 159 headless WebGPU, 1440 × 900 output, Vite development server. One run per version. Each cell gives mean FPS and p95 animation-frame interval in milliseconds. M74 ran before the edits. M75 reported landscape scale 0.76 at climb and after rollout. The compared flights use adaptive settings and are not equal internal resolution benchmarks. Both reported the lowest adaptive verge quality at the phase checks. GPU timestamps were unavailable.

| Phase | M74 FPS / p95 ms | M75 FPS / p95 ms |
| --- | ---: | ---: |
| Takeoff roll | 18.1 / 83.4 | 18.6 / 83.3 |
| Final | 12.7 / 149.9 | 14.7 / 116.6 |
| Flare | 17.2 / 83.2 | 17.2 / 83.3 |
| Rollout | 19.8 / 66.7 | 17.5 / 83.3 |

Both runs reached climb and landed at 56.9 kt IAS, 1.0 m/s down, 113 m along the runway. Both stopped in 246 m with zero bounces. Final approach improved in this pair but remains slow. Rollout regressed. These measurements include host load and streaming variation. A single pair cannot establish the size or cause of the differences.

All 89 focused tests and the production build passed on Node 22.23.5. The final inspection reported five of five assets loaded, zero asset errors, 20 authored vegetation placements and two 1024 shadow maps.

## Open apron follow-up

Removed both static Discus gliders, their contact shadows, chocks and local wear decals. The earlier five-asset measurements above predate this change. The Bjorli facility loader now requests only the hangar, clubhouse and community models. The flyable aircraft and airborne companions are unchanged.

The Chrome Drop zone and Overview inspections showed the open apron and three grounded assets with no loading errors. All 29 focused checks and the production build passed.

```sh
node --test tests/{bjorli-airfield,bjorli-building-contact,bjorli-ground-changes,bjorli-photo-pass,bjorli-pavement,m74-airfield,m75-airfield}.test.mjs
npm run build
```
