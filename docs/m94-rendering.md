# M94 buildings and settlements

The local annotated tag `m93-baseline` points to [M93 4cb4469](https://github.com/stormei/ridge-wings/commit/4cb446912b1ede208599770e485ecbc6d96d0777). The reference used an isolated archive of that revision with the same local scenery, aircraft and dependencies.

## Rendering and ownership

- [Building batches](../src/scenery/buildings.js) collect triangles, linear colours, UVs, roof and façade coordinates before creating one indexed surface per cell. Babylon vectors and the existing earcut dependency preserve irregular footprints and ridge cuts. A building elevation change translates its vertex range and updates the cell bounds. The GPU position stream is refreshed once per changed batch. Normals, indices and finish streams remain in place.
- [Molde](../src/scenery/molde/molde-urban.js) and [Åndalsnes](../src/scenery/andalsnes/andalsnes-buildings.js) retain 350 m cells, 7 km visibility, 8 km eviction and a 20 second terrain recheck. Missing terrain defers placement. A change in cell membership rebuilds the batch. [Regional tiles](../src/scenery/regional-buildings.js) still stage at most 24 houses per update and share residency, vegetation exclusion and terrain revisions with roads.
- [Local buildings](../src/scenery/bjorli/mapped-buildings.js) use Babylon thin instances for walls and gables, including individual colours and suppression under replacement models. Bjorli joinery, eaves, contact masks and Schänis building coverage use the same [native submission layer](../src/rendering/babylon/airfield.js). Regional identity-transform shadow proxies share Babylon geometry. Eviction releases a cell's mesh without disposing the other cells' material.
- [WebGPU finishes](../src/rendering/babylon/urban-buildings.js) implement filtered windows, boarding, foundation and eave shading, slate, sheet seams, roughness and the two optional roof imagery layers. Explicitly painted roofs bypass imagery. M93's generic urban and instanced wall shader callbacks targeted GLSL and were inactive on WebGPU. Close views can now show more detail. The existing Norwegian WGSL finish remains active for regional houses. Inferred heights and finishes remain estimates. The paint parser covers six-digit hex and the valid named paints in the current data packs.
- The [dependency test](../tests/m94-buildings.test.mjs) follows local imports through building generators, materials and surface submission. Direct Three.js importers reachable from `src/app/game.js` fell from 177 to 164. Across `src` and `aircraft` they fell from 248 to 235. This uses the M93 static module audit including literal dynamic imports and worker URLs. Counts describe modules, not transfer sizes.
- Mixed scenery coordinators still use the existing scene graph for placement, visibility, roads and traffic. Hand-authored landmarks, airport models and equipment still contain Three.js code. No changes to aircraft assets, dynamics, weather or terrain resolution.

## Verification

Node 22.23.5, macOS arm64, Chrome 159.0.8154.113 and WebGPU. Run from the repository root with shell brace expansion.

```sh
node --test tests/{m94-buildings,bjorli-secondary,bjorli-refinement,m12-settlement,m13-depth,m23-settlement,m24-architecture,m25-roads,bjorli-building-contact,bjorli-village,building-finish,molde-urban,urban-slate,babylon-scenery-shadows,m93-airfield,m93-ground,molde-city,molde-airport,molde-landmarks,bjorli-airfield,molde-material-register}.test.mjs
node --test tests/m15-mirror.test.mjs tests/m92-forest.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m94/production
```

All 81 focused checks, 7 reflection and forest checks, and 653 tests in the foundation command passed with no skips. These groups overlap. The water type check passed and Vite built the production bundle with a chunk-size warning.

Two older assertions failed on the frozen M93 code as well. The mirror fixture now checks clipped terrain and excludes generic buildings from the general filter. The M92 test checks direct forest submission. The AS 33 Me contact test now compares the serialized high-precision CPU matrix with the original travel value before GPU rounding. Both corrections are confined to tests.

The local comparison evaluated 10,526 Molde records with the urban generator, then the Åndalsnes records and surveyed Bjorli local homes with the Norwegian generator at a fixed 12 m height. Across 14,982 records and 3,637,905 vertices the position, normal, UV, roof and façade arrays matched exactly. Maximum absolute linear colour difference was 2.98 × 10⁻⁸. A separate flat-ground Bjorli comparison found identical wall and gable instance matrices.

For visual inspection, use the AS 33 Me with the Vite game page at 1280 × 800 and DPR 1. The matched camera checks used a temporary local override, hidden aircraft and UI, 55° vertical field of view and a 12.5 second settling interval. Coordinates below are east, up and south in metres relative to each origin.

| Start | Origin | Eye | Target |
| --- | --- | --- | --- |
| Molde | ENML | −4850, 240, 1650 | −5450, 25, 850 |
| Molde | Åndalsnes 62.566 N, 7.69 E, 3 m MSL | −700, 220, −600 | 0, 15, 0 |
| Molde | ENLB | −600, 200, 420 | 0, 10, 0 |
| Bjorli | ENLB | −1420, 125, −2100 | −1650, 10, −2670 |
| Bjorli | ENLB | −1490, 62, −2430 | −1600, 0, −2600 |

The town, harbour, village roofs, wooded slopes and airfield remained visible in the matched views. The remote airfield reported all three assets loaded and grounded. The final runs reported no page or WebGPU shader errors. The standalone WebGPU pages at `/tests/building-preview.html`, `/tests/molde-urban-preview.html` and `/tests/urban-slate-preview.html` also rendered. Scenery streaming and clouds vary between captures. These were short visual inspections, with no endurance run or performance profiling. Schänis and the translated Vågå fixture received headless coverage only.
