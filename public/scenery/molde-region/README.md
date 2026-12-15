# Regional Molde coastline

Historical 80-tile dataset. Gameplay now uses ../molde-longflight; the current
build and validation scripts target that expanded dataset.

© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
Source: Geofabrik Vestlandet 2026-09-20, downloaded 2026-09-21.
https://download.geofabrik.de/europe/norway/vestlandet-260920.osm.pbf

Bounds: 6.55–8.15 E, 62.35–62.99 N (approximately 82 × 71 km).
80 tiles, each 2048² interior pixels plus one-pixel gutters. Approximate
spacing near Molde: 4.0 × 4.35 metres. Overview: 2560 × 2048.
White=sea, black=land. Inland lakes are not part of this coastline dataset.
Includes Moldefjord and surrounding portions of Romsdalsfjord, Langfjord,
Fannefjord and the coast to the northwest; this is not all of Vestlandet.

Derived source geometry is in coastline.json (ODbL); retained latitude context
extends outside the raster bounds so scanline land/sea classification works.
Rebuild using scripts/build-regional-coast.py with osmium, numpy and Pillow.
Validate with scripts/validate-regional-coast.py.

Gameplay streams a 3×3 neighbourhood of detailed tiles, falling back to the
overview beyond it. Therefore four-metre detail is local, not simultaneously
resident across the region. Approximate GPU mask storage with mipmaps: 55 MiB.
Resolution is not positional survey accuracy. Terrain/imagery dates can differ.
The original showcase mask remains unchanged.
