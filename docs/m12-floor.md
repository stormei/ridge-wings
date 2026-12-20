# M12 · Bjorli woodland floor

Streamed Bjorli with standard tree assets and forest realism enabled now draws low dwarf shrubs in irregular groups among the existing grass. The three heather variants carry twelve arched leaf sprays each, radiating from a shared buried base. The new template applies to all near heather of that type. Each uses 48 triangles, compared with 104 previously. The existing near-ground fade runs from 42 to 77 m. Set `&scenery12=0` for M11. The older `&forestRealism=0` also disables this layer. Cinematic trees retain their own floor, litter and meadow treatments.

Automatic ground samples keep their positions, acceptance, ranks, tree-independent seeds and 64 m tile budget. A continuous 9 m noise field modulates grass and brush selection with more shrubs in open woodland. Canopy shelter also changes brightness and plant height. Harvest cells keep short grass and the runway clearance has a gradual transition from short grass to surrounding vegetation. Nominal heights before growth settings are capped at 1.05 m for dwarf shrubs and 0.52 m for grass. These represent an inferred summer understory. The inventory does not survey individual shrubs.

The same existing [sources and licences](../ATTRIBUTION.md) apply. ESA WorldCover and mapped exclusions still gate eligible sites. The code samples NIBIO SR16R canopy and harvest in native 16 m EPSG:25833 cells via the existing local east/south conversion. Missing inventory falls back to existing stand abundance. The unchanged contact sampler supplies elevation, including Kartverket DTM1 and DTM10 coverage where available. No changes to projection, terrain streaming, atmospheric relief, aircraft or physics.

## Checks

```sh
node --test tests/m12-floor.test.mjs tests/*vegetation*.test.mjs tests/terrain-grid.test.mjs tests/terrain-stream.test.mjs tests/terrain-tile-loader.test.mjs
```

98 checks passed, including missing elevation, cancellation, tile limits, eviction and disposal. On twelve adjacent 64 m tiles west of the runway with real cover and inventory, mapped exclusions and a level height fixture, all 17,979 admitted ground positions and ranks matched M11. Heather rose from 2,011 to 5,175 samples, with the remainder grass. Incremental and single-pass buffers matched. This fixture measures candidate counts. It does not measure frame time, final visible density or mature woodland accuracy. Use the M11 review viewer near the forest floor for visual checks.
