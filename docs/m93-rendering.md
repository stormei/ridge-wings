# M93 native airfield surfaces and ground detail

The local annotated tag `m92-baseline` freezes [M92 c588b57](https://github.com/stormei/ridge-wings/commit/c588b57df586a2f97b1c843f3a4c1cebd98a4648). The comparison used the same local assets and separate production outputs. No aircraft assets, flight parameters, airport locations or contact heights changed.

## Scope and ownership

- [Runway construction](../src/flight/site-runway.js) is shared by departure and regional arrival sites. Pavement, markings, shoulders, grass, flowers, apron, lettering, drainage banks and rock instances use [typed CPU streams and Babylon transforms](../src/scenery/airfield/ground.js). Positions remain in metres east, up and south. Runways keep their original heading, offset, 5 cm pavement, 5.5 cm paint and 6.5 cm contact reference. Grass strips still suppress asphalt and paint.
- The [airfield layer](../src/rendering/babylon/airfield.js) submits Babylon meshes directly. It shares topology between verge sections, binds PBR and WGSL through the existing material library and uploads the active prefix of the rock thin-instance buffer. Ground corrections update positions and normals in place. Regional preparation uses the same resources as visible draws. An external owner supplies the site transform and visibility. Removing the site releases its meshes.
- Bjorli retains the wear data, grass cutouts, wind shear and quality controls. Molde's M92 paint and rubber shader hook was GLSL and did not run on the WebGPU path. The WGSL pavement plugin now samples the original paint layout in runway UVs, independently of repeating asphalt. Both thresholds, designators and centreline are intentionally visible.
- The [dependency test](../tests/m93-airfield.test.mjs) follows local imports from the shared strip, Bjorli apron and edge, rock field, airfield submission and arrival preparation. None import Three.js. The count of modules directly importing Three.js reachable from `src/app/game.js` fell from 190 to 177, including literal optional imports and worker URLs. Across tracked source and aircraft modules plus the new modules it fell from 261 to 248.
- The wider scene graph, club buildings, vehicles, equipment, windsocks and some standalone tools still use Three.js. The separate showcase dressing is outside the flight path.

## Verification

Node 22.23.5 passed 177 focused checks with zero skipped. Vite completed the production build with a chunk-size warning. Commands use shell brace expansion.

```sh
node --test tests/{*airfield*,bjorli-ground*,bjorli-pavement,bjorli-verge,runway-surface,m11-verge,m12-ground,m41-rocks,m71-*,m80-rendering,m83-streaming,m84-arrival,m85-rendering,m86-rendering,m91-terrain,m92-forest,m93-ground,scenery-surfaces,babylon-geometry,babylon-materials,babylon-scenery-shadows,babylon-cinematic-land,scenery-regions,viewer-vegetation}.test.mjs
npm run build -- --outDir tmp/m93/production
git diff --check
```

[Geometry regression](../tests/m93-ground.test.mjs) compares 14 M92 samples across pavement, paint, shoulders, banks, apron edge, verge, flora, grass and rocks. The combined checksum covers positions, available UVs and colours, nontrivial index lists and lit bank and rock normals. New tests cover attachment to a translated site, masking, hidden preparation, grass strips, shared geometry lifetime and instance updates.

## Visual checks

Chrome 159.0.8154.113 on Apple Metal 3, WebGPU, 1280 × 800 and DPR 1. Compare M92 and M93 production builds at `/?location=bjorli&aircraft=as33me&airfieldinspect=1&meacceptance=midday&atmosphere=cinematic&cockpitinspect=1&foundation=1`. Wait for seven imagery levels, select High trees and hide the inspection overlay for capture. Runway, Field edge, On the apron, Apron paint and Approach showed no obvious loss of surface detail, vegetation, placement or paint coverage.

The standalone vegetation viewer also rendered its runway and apron at the 300 m view without page errors.

A local Vite camera override based on [the regional arrival check](../scripts/check-scenery-arrival.mjs) started the AS 33 Me at Molde. The departure pose was (-1150, 32, 400) relative to Molde and the arrival pose was (-330, 6, -211) relative to Bjorli, each aimed at the field origin. Runway 07 gained its missing markings. The [Molde preview](../tests/molde-runway-preview.html) also displayed 25 from the opposite end. At Bjorli all three facility assets loaded and grounded with zero reported errors. The field-centre terrain offset was +0.040 m to three decimals in both builds. Vite logged public-directory JSON import advisories. The final checks reported no page or shader errors.

These checks used fixed viewpoints with live imagery and changing clouds. They did not measure performance, fly a continuous route or verify every airport and weather combination.
