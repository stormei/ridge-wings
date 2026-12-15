# Molde long-flight coastline

© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
Source: Geofabrik Vestlandet 2026-09-20, downloaded 2026-09-21.
https://download.geofabrik.de/europe/norway/vestlandet-260920.osm.pbf

Bounds: 5.11–8.79 E, 61.55–62.99 N (approximately 188 × 160 km).
414 active tiles, 2048² interior pixels with one-pixel gutters, approximately
4.0 × 4.35 metres per pixel near Molde. White=sea; black=land.
Includes Ålesund, Nordfjord and Geiranger within these bounds.
The incomplete northeastern extract edge is excluded from active coverage.
Inland lakes are not represented by this coastline dataset.

Gameplay streams nine nearby detail tiles and a 2560 × 2048 distant overview.
GPU mask storage remains approximately 55 MiB; detail does not decrease with
distance from the departure airport while inside this coverage. The distant
overview is intentionally coarser until approached. Outside these bounds the
existing terrain-based shoreline fallback applies. This does not upgrade
terrain elevations or aerial imagery, and pixel spacing is not survey accuracy.

Derived geometry is supplied in coastline.json under ODbL. Rebuild with
scripts/build-regional-coast.py (osmium, numpy, Pillow); validate using
scripts/validate-regional-coast.py. The builder processes bounded strips to
avoid allocating a multi-gigabyte raster. Original showcase data is unchanged.
