# Schänis (LSZX)

Coordinates 47.1717 N, 9.03944 E; field elevation 416 m; runway 16/34,
520 × 15 m. Sources: https://flugplatz-schaenis.ch/en/ and
https://ourairports.com/airports/lszx/runways.html . Circuit is a fictional
simulator task, not an operational flight plan.

Imagery: © Data: swisstopo, SWISSIMAGE, current Web Mercator XYZ service.
https://docs.geo.admin.ch/visualize-data/xyz.html
Native imagery is 10 cm in plains/main valleys and 25 cm in the Alps.
Runtime imagery uses distance/altitude-dependent zooms 12–20; z20 at Schänis
is approximately 10 cm/pixel. The highest level is only enabled below 300 m
AGL. Native resolution is not rendered across the entire landscape.

Elevation: © Data: swisstopo, Swiss terrain service, swissALTI3D-derived
multi-resolution quantized meshes, NOT native 0.5/2 m GeoTIFFs.
https://docs.geo.admin.ch/visualize-data/terrain-service.html
Triangles are resampled into 129×129 CPU grids for existing clipmaps and
physics. Effective detail depends on tile zoom and mesh simplification.
Mapzen/AWS Terrarium is retained as network/outside-coverage fallback.
https://github.com/CesiumGS/quantized-mesh

Use is free with attribution and fair-use limits:
https://www.geo.admin.ch/en/general-terms-of-use-fsdi
Requests are bounded and imagery uses the existing browser tile cache.
Swiss imagery does not cover foreign territory; the initial local region
is the intended flying area. No claim of complete global Swiss coverage.

Buildings: the Schänis airfield and nearby settlements use 1,450 OSM building
footprints from a bounded extract dated 2026-09-25. `scripts/build-schanis-buildings.py`
regenerates `public/scenery/schanis/buildings.json` from the retained source XML.
Rendering merges walls and roofs into a single static mesh. The hangar and
airfield roof colours were compared with Google Maps aerial imagery and
[Carsten Steger's 2021 aerial view](https://commons.wikimedia.org/wiki/File:Aerial_image_of_the_Sch%C3%A4nis_airfield.jpg).
The mostly pale village walls and dark grey roofs were also checked against
Google Maps aerial imagery and a 2014 Street View scene at 45 Ziegelhof.
Individual wall and roof colours and most heights remain estimates, not
surveyed data.
