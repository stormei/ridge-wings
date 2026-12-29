# M95 roads, bridges and traffic

The local annotated tag `m94-baseline` freezes [M94 8cc25e1](https://github.com/stormei/ridge-wings/commit/8cc25e1465e26509a4f94f0e8946d747d4138d7d). The comparison used an isolated archive of the tagged source with the same local assets and dependencies.

## Ownership and rendering

- The [transport helpers](../src/scenery/transport.js) attach native surface groups to the current site's frame. The [Babylon surface layer](../src/rendering/babylon/airfield.js) applies the owner transform once, including translated arrivals. Building shadows follow the new parent. The legacy Bjorli river retains its own visibility group.
- [Regional roads](../src/scenery/regional-roads.js) share residency and terrain revisions with houses. [The road network](../src/scenery/norwegian-roads.js) retains both shoulder samples, centre heights, joint mitres, apron exclusions, bridge clearance and pier locations. Initial normals and bounds are computed after draping. Height corrections update existing position and normal buffers. Tile eviction releases each draw while other tiles retain their shared road materials.
- [Regional traffic](../src/scenery/road-traffic.js), [mapped Bjorli and Vågå scenery](../src/scenery/bjorli/mapped-scenery.js) and [Molde traffic](../src/scenery/molde/molde-traffic.js) use persistent Babylon thin instances. Only active matrix and dynamic colour ranges are uploaded on a revision. Position comes from elapsed time, route speed and station. M94 caps of 192, 96 and 120 cars and update limits of 30, 30 and 10 Hz respectively remain unchanged.
- [Bolsøy Bridge](../src/scenery/molde/molde-bridge.js) uses centripetal interpolation with Babylon Hermite curves and the original 200-interval distance table. Its four batches retain eleven spans and the estimated M94 heights and rail details. [Åndalsnes](../src/scenery/andalsnes/andalsnes-transport.js) uses thin instances for spans, rails, supports and cables. Two cabins share geometry and retain their original sag, lane offsets and motion.
- The [dependency check](../tests/m95-transport.test.mjs) follows local imports through the transport generators and regional settlement coordinator. Direct Three.js importers reachable from `src/app/game.js` fell from 164 to 155 and the total under `src` and `aircraft` fell from 235 to 226. Counts include optional literal imports and worker URLs. They measure source dependencies only. Hand-authored landmark embellishments, static ferry deck cars, vessel rendering, airfield equipment and the application scene graph remain separate Three.js users.

## Verification

Node 22.23.5 on macOS arm64. Run from the repository root with shell brace expansion.

```sh
node --test tests/{m95-transport,molde-bridge,molde-traffic,scenery-surfaces,m12-settlement,m13-depth,m23-settlement,m24-architecture,m25-roads,bjorli-secondary,m94-buildings,m93-airfield,m93-ground,babylon-scenery-shadows,babylon-materials}.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m95/production
```

The focused command passed 69 tests. The foundation command passed 653 tests and the water type check. The groups overlap. No tests were skipped. Vite reported a large-chunk warning.

The permanent reference check hashes positions, normals and indices from the M94 bridge and a synthetic regional road and deck. For the broader local comparison, both revisions used the same ground function in metres, `8 + 1.2 * sin(x * .01) + cos(z * .015)`. The 13 available M25 tiles with both tile coordinates between −2 and 2, Bjorli village roads and Bolsøy Bridge had identical position, normal and index arrays. The sampled road UVs also matched. The computed bridge length was 554.598 m.

There were 4,226 instance matrix comparisons including repeated vehicle parts. Vehicle matrices matched exactly at the sampled times. Maximum absolute component difference for Åndalsnes structural transforms was below 2 × 10⁻¹⁵. Regional linear vehicle colours differed by less than 4 × 10⁻⁹. Cabin positions matched at 0, 100, 365, 640 and 845 seconds. Separate checks cover partial uploads, empty traffic, return after culling, deferred placement, bank revisions and tile disposal.

### Visual inspection

Chrome 159.0.8154.113, WebGPU, 1280 × 800, DPR 1. Use the Vite flight page with the AS 33 Me. Matched M94 and M95 cameras used a local development override, hidden aircraft and UI, 55° vertical field of view and a 12.5 second settling interval. Positions are east, up and south in metres relative to each origin.

| Departure | Origin | Eye | Target |
| --- | --- | --- | --- |
| Molde | ENML | 4570, 94, 1880 | 4550, 10, 1660 |
| Molde | ENML | −4800, 98, 1380 | −5050, 10, 995 |
| Molde | Åndalsnes 62.566 N, 7.69 E, 3 m MSL | −125, 151, −274 | 290, 110, −85 |
| Molde | ENLB | −1100, 119, −1910 | −1570, 10, −2460 |

The four views retained the bridge deck, supports, waterfront, cableway and village road layout. The remote Bjorli airfield reported three assets loaded and grounded. An additional M95 Bjorli start showed 22 resident tiles ready, 10,212 road records, 28 bridge segments and zero load failures. Both car batches showed 119 visible instances at the close road view. Chrome also rendered the native previews at `/tests/molde-bridge-preview.html` and `/tests/scenery-surfaces-preview.html`. No page or WebGPU validation errors were observed. Vågå was checked headlessly. Clouds, traffic time and streaming vary between captures. No endurance or performance measurements were taken.
