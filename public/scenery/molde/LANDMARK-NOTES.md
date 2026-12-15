# Molde landmarks

Seilet and Molde Cathedral are original procedural visual approximations for
flying altitude, not survey-accurate replicas. Dimensions and facade details
are approximate. Headings and principal-axis centres follow mapped footprint
anchors, checked against the gameplay imagery source in tests/molde-alignment.html.
No photographic textures or logos are copied.
Buildings are visual scenery only, without collision physics.

Mapped footprints/placement: © OpenStreetMap contributors, ODbL 1.0,
Geofabrik Vestlandet 2026-09-20. Derived data: landmarks.json.
https://www.openstreetmap.org/copyright

References:
- https://www.scandichotels.com/en/hotels/scandic-seilet
- https://www.visitnorway.no/listings/molde-domkirke/13698/
- https://snl.no/Molde_domkirke

Cathedral: detached 50 m campanile and tall nave. Seilet: 16 storeys in OSM.
Materials use the scene lighting; glass is opaque reflective PBR for performance.

## City expansion, September 2026

`city-landmarks.json` adds twelve mapped features: Hatleliblokka, Brunvoll HQ,
factory and pedestrian bridge, Aker Stadion, airport terminal, two hangars,
control tower, Molde Mølle silo/offices and Moldebadet. These use their mapped
polygon directly, preserving orientation rather than manually guessing yaw.
The cathedral nave and aisle now have red tile material; the tower cap remains
grey-green copper. Bolsøybrua has not been altered.

Reference photographs were studied, not copied into the game:
- Hatlelia: https://hatlelia.borettslag.net/om-borettslaget/
  Pale balcony grids, muted red panels, dark flat roof. Nine storeys from OSM.
- Brunvoll: https://byggeprosjekter.bygg.no/2016-more-og-romsdal-prosjekter/brunvoll-hovedkontor-og-kompetansesenter/2425273
  White facade, central glazed rotunda, glazed steel pedestrian connection.
- Stadium: https://www.moldefk.no/AkerStadion/byggetrinn/byggetrinn
  Granite/glass exterior; open roof and blue seating represented approximately.
- Airport reference collection: https://commons.wikimedia.org/wiki/Category:Molde_Airport,_%C3%85r%C3%B8

Textures are original deterministic concrete, metal and tile microtextures,
with mipmaps and bump mapping, not photographs or commercial texture assets.
No third-party photography is redistributed. Appearance, elevations and small
details remain approximations, especially airport and waterfront buildings.
New models are batched by material. No additional render pass or external
texture fetch is required. Buildings are scenery only (no collision).
The OSM-derived city-landmarks.json is available under ODbL 1.0 with the other
Molde mapped data. Rebuild using scripts/build-molde-city-data.mjs.
