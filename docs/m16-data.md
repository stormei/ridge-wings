# M16 · Rauma bank polygons

[The importer](../scripts/m16-banks.py) uses Kartverket N50 Kartdata from [Lesja](https://nedlasting.geonorge.no/geonorge/Basisdata/N50Kartdata/GML/Basisdata_3432_Lesja_25833_N50Kartdata_GML.zip) and [Rauma](https://nedlasting.geonorge.no/geonorge/Basisdata/N50Kartdata/GML/Basisdata_1539_Rauma_25833_N50Kartdata_GML.zip). The two municipal GML archives total 42,391,389 bytes. Both carry 18 December 2026 archive dates. Individual feature vintages vary. See [licences and attribution](../ATTRIBUTION.md).

The importer reads Elv polygon patches from N50Arealdekke and transforms EPSG:25833 to longitude/latitude, then into the simulator's Bjorli east/south metre frame. It intersects the surfaces with the ±8 km square and unites 27 intersecting parts. The connected component containing the ELVIS point (−28.8, −204.6) is retained with all tributaries and split channels. Nine disconnected components are omitted. Coordinates are rounded to centimetres for storage. This precision does not imply centimetre map accuracy. The [export](../src/scenery/bjorli/m16-banks.js) has 6,864 outer points and 957 interior points in 38 island rings. Its projected area is approximately 1.113 km². No water level, seasonal state or channel depth is supplied by these polygons.

## Alignment checks

A Shapely intersection with the M16 ELVIS chain placed 93.49% of the 5.810 km inside the ±1.6 km square within the N50 water area. Over the ±8 km extract this was 90.78% of 22.337 km. Sampling every two metres gave a maximum displacement outside the N50 area of 12.32 m. The entire connected N50 surface in the smaller square lay within a 96 m buffer around the chain. About 0.388 km² of the full extract lies outside this buffer, including tributaries. The nearest N50 water was about 85 m from the six-metre buffer of the mapped runway endpoint segment. These comparisons use local projected distances. Disagreement between the maps can affect channel placement at bends and islands.

## Reproduction

Run from the repository root with Python 3.9+, pyproj and Shapely 2. The importer reuses archive copies under ignored tmp/m16-bank. The pinned SHA-256 checks stop the import when Geonorge updates an archive. Review updated boundaries before replacing those digests.

```sh
.venv-terrain/bin/python scripts/m16-banks.py
node --test tests/m16-banks.test.mjs
```

The tests check ring area and bounds and verify that a one-metre sampling of ELVIS reach R103004001 beside the airport stays inside the N50 polygon.
