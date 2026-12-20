# M14 · ENLB hydrography pack

Source © NVE, derived from Kartverket N50. [NVE distribution and NLOD](https://kartkatalog.nve.no/om). The two inputs are the [lake inventory](https://www.nve.no/kart/kartdata/vassdragsdata/innsjoedatabase/) ([polygon layer](https://kart.nve.no/enterprise/rest/services/Innsjodatabase2/MapServer/5)) and [ELVIS](https://www.nve.no/kart/kartdata/vassdragsdata/elvenettverk-elvis/) ([line layer](https://kart.nve.no/enterprise/rest/services/Elvenett1/MapServer/2)). Estimates also use the M14 Terrarium z10 pack. See [attribution](../ATTRIBUTION.md).

## Rebuild

With the Bjorli regional terrain pack installed, use Python 3.9+, Pillow, Shapely 2 and curl. The project terrain environment has these dependencies.

```sh
.venv-terrain/bin/python scripts/m14-hydro.py
node --test tests/m14-hydro-data.test.mjs
```

The script reuses ignored GeoJSON responses under `tmp/m14hydro` and overwrites the derived files under `public/scenery/m14`. Use a fresh cache directory for source updates. The ordered ArcGIS queries request up to 2,000 objects per page with four concurrent jobs. The live sources may change between runs. The simulator reads local gzip tiles without depending on NVE service availability.

## Geographic scope and interpretation

The manifest covers a 24 × 24 square of 20 km tiles in the simulator's east/south frame centred on ENLB. Its nominal half-width is 240 km. Geographic scale distortion increases away from ENLB because the simulator uses fixed longitude scale at departure latitude. Coverage describes requested geographic extents. It does not establish feature completeness, including abroad or offshore. Empty tiles are explicit.

- Source polygons are requested without an area cutoff. NVE describes its numbering threshold as above 2,500 m². The pack omits lake 119, Lesjaskogsvatnet, to preserve the detailed existing lake. Islands remain interior rings. Polygon simplification uses a 3 m tolerance and river simplification 5 m in this frame, followed by decimetre rounding. These values do not indicate survey accuracy.
- Parts retain stable identifiers within the pack. A shared feature is emitted in full in every intersected tile. Counts refer to unique geometric parts, so a multipart inventory record may contribute more than once. Identifiers include the NVE record identifier, service object ID and part index.
- Lake levels preserve the NVE height including zero. For a missing value, the importer takes a median of sampled shoreline heights from regional terrain and marks the part `estimated`. This can be inaccurate along steep banks and does not track reservoir changes. The data does not include lakebed depth.
- River lines retain ELVIS direction. Only ElvBekk and ElvBekkMidtlinje are selected. Synthetic connections and lake axes are excluded. Render widths are inferred from Strahler order with a wider minimum for mapped midlines. They are neither surveyed bank outlines nor measurements of water discharge.

## Import check

The 2026-12-20 import processed 344 response pages and generated 576 tile files. The resulting inventory has 85,374 lake parts, including 74,326 from records below 0.05 km², and 428,921 river parts. Of the lake parts, 13,506 use estimated elevation and none have missing elevation. All three import tests passed. These are offline inventory measurements. They do not measure in-flight availability, visible draw counts or vertical accuracy.
