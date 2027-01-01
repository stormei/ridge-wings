# Third-party software and assets

- [Photopea UTIF 3.1.0](https://github.com/photopea/UTIF.js) decodes Norwegian elevation TIFF tiles. The build includes the [UTIF license](public/assets/utif-license.txt) and [pako 1.0.11 license](public/assets/pako-license.txt) for its compression dependency.

- [Mapbox Earcut 3.0.2](https://github.com/mapbox/earcut/tree/v3.0.2) triangulates mapped water polygons and island cutouts. The [ISC license](public/assets/earcut-license.txt) ships with the build.

- ASK21 dashboard finish improvements: separate procedural painted-panel and padded-coaming surface response, plus offline convex rounded coaming edges, refined bezels and weighted normals. Regenerate the edge finish before AO baking with `blender --background --python scripts/finish_ask21_panel_edges.py`; the original FlightGear instrument layout and artwork remain intact.
- ASK21 close front shell refinement: `scripts/refine_ask21_cockpit_shell.py` smooths the native front interior offline while retaining texture UVs and model markers. Rebake shell contact shading using `scripts/bake_ask21_interior_ao.py -- --shell-only`. These model derivatives retain GPL-2.0-or-later licensing.
- ASK21 variometer outer-band regularization: `scripts/round_ask21_vario_bezel.py`, followed by panel-only AO baking, preserves native artwork and animation metadata. The static vinyl tile in `ask21-vinyl-texture.js` is an original deterministic packed normal/roughness/height texture, generated once and mipmapped.

- ASK21 cockpit-shell and native-panel contact occlusion atlases (`public/textures/aircraft/ask21-shell-ao.png` and `ask21-panel-ao.png`) are derived from the FlightGear ASK21 geometry. Regenerate after model conversion/refinement with `blender --background --python scripts/bake_ask21_interior_ao.py`. Separate UV1 atlases preserve original colour textures; glass and moving needles are excluded from the bake. These derived assets retain the source model's GPL-2.0-or-later licensing.

- `public/models/sailplane/ask21-panel.glb` converts the original FlightGear ASK21 front panel (`Models/Interior/Panel/panelF.ac`) and XML-positioned native instruments from FGMEMBERS/ASK21 revision `353e7ce16b52bb7a9368b35e4293f422c6570857`, GPL-2.0-or-later. Source models, textures and placement/animation XML are retained in `assets/source/flightgear-ask21/panel/`. Fetch with `node scripts/fetch-ask21-panel.mjs`; convert with `blender --background --python scripts/build_ask21_panel.py`. Modifications: glTF conversion, PBR material adaptation and flight-state bindings using original gauge calibration. This replaces the procedural replica and LS8 donor instruments. Native instrument layout differs from the user-supplied ASK21 Mi photograph; no photo texture or first-person legs are included. Radio/FLARM controls and full FlightGear electrical logic are not ported.

- Schänis building footprints in `public/scenery/schanis/buildings.json` derive from © OpenStreetMap contributors, ODbL 1.0, downloaded as a bounded map extract on 2026-09-25. Building heights, wall colours and roof colours are simulator approximations except where tagged. The airfield buildings were visually checked against Google Maps aerial imagery and Carsten Steger's 2021 aerial photograph; no Google or photographic imagery is bundled as a building texture. https://www.openstreetmap.org/copyright

- Molde vegetation polygons, individual tree points and placement exclusion masks derive from OpenStreetMap contributors via the Geofabrik Vestlandet 2026-09-20 extract (ODbL 1.0). See `public/scenery/molde/vegetation.json` and `reports/molde-vegetation.md`. Tree models are original procedural assets; unmapped planting and species are estimates.

- Molde runway asphalt and the Bjorli runway and apron use “Clean Asphalt” by Dimitrios Savva / Poly Haven, CC0 1.0: https://polyhaven.com/a/clean_asphalt. The bundled 1K diffuse texture and license are in `public/textures/runway/`. Paint and rubber wear are original procedural additions.

- JSBSim is licensed under LGPL-2.1. The browser SDK wrapper `@0x62/jsbsim-wasm` is MIT licensed.
- Babylon.js (`@babylonjs/core`) renders the simulator using WebGPU. The landscape resolve imports Babylon’s WGSL implementations of AMD FidelityFX Super Resolution 1 (EASU and RCAS) and adapts the input and output for linear HDR. The package includes its Apache 2.0 license, also available in the showcase notices.
- Babylon.js owns the aircraft hierarchy and flight transforms. The project retains the following licensed derivatives from Three.js after removing the package in M104. The WGSL AgX output, aircraft image-based lighting and acrylic transmission adapt Three.js’s tone mapping, physical lighting and transmission shader chunks. The aircraft shadow filter and receiver offsets adapt Three.js’s `shadowmap_pars_fragment` and `shadowmap_vertex` chunks for reversed WebGPU depth. The WGSL environment filter and its precomputed kernel adapt Three.js’s `PMREMGenerator.js` and `cube_uv_reflection_fragment.glsl.js`, including Eric Heitz’s GGX visible-normal sampling. The transmission shader credits N8 for [mipped bicubic texture filtering](https://www.shadertoy.com/view/Dl2SDW). The 16×16 RG16F table in `src/rendering/babylon/fields/dfg.js` comes from its `DFGLUTData.js`. The [Three.js MIT license](public/assets/three-license.txt) ships with the build.
- [Takram three-geospatial](https://github.com/takram-design-engineering/three-geospatial) by Shota Matsuda supplies the cloud layers, local weather and turbulence maps, 3D shape and erosion volumes, sky probe, sun transmittance, precomputed scattering tables and `public/assets/stbn.bin`. The irradiance, transmittance and scattering tables in that directory are unchanged binary assets from `@takram/three-atmosphere` 0.19.1. The four cloud fields under `src/rendering/babylon/fields/` are exports from the reference procedural generators. The numeric cloud profiles and CPU irradiance and sunlight sampling in `cloud-profile.js` and `atmosphere-probe.js` adapt the defaults and lookup conventions of `@takram/three-clouds` 0.7.6 and `@takram/three-atmosphere` 0.19.1. The cascade mathematics, WGSL temporal reconstruction, shadow mapping, cloud and atmosphere implementations adapt `@takram/three-clouds` and `@takram/three-atmosphere`, including the frustum work credited to vtHawk and Eric Bruneton’s combined scattering lookup. The [MIT and BSD-3-Clause notices](public/assets/takram-notices.txt) ship with the build.
- The archived reference used MIT-licensed `postprocessing` alongside Takram. M104 removed both runtime and development dependencies. The shader excerpts and numeric fixtures under `tests/fixtures/` preserve validation inputs from revision `e33ba1fc` under the notices above.
- `public/models/sailplane/ask21-trainer.glb` is original RidgeWings Sim artwork generated from `assets/source/ask21-trainer.blend`; no third-party mesh or texture is incorporated.
- `public/models/sailplane/ask21-mi-helijah.glb` is a modified version of “ASK 21 Mi” by helijah, downloaded from Sketchfab and licensed under CC BY 4.0. Source: https://sketchfab.com/3d-models/ask-21-mi-b69f1e3209ba40dcbb07a662d32736dd — license: https://creativecommons.org/licenses/by/4.0/. RidgeWings Sim modifications: motor and deployed bay hardware removal, closed composite hatch, separable animated flight controls, coordinate-system normalization, semantic object naming, simulator markers, material handling, and glTF repackaging. No endorsement by the original creator is implied.
- `public/models/sailplane/glider-animated.glb` is a modified version of “Glider Flying / FFGL” by Emmanuel Baranger, released under CC0 1.0. Source: https://opengameart.org/content/glider-flying. RidgeWings Sim modifications: glTF conversion, separately animated ailerons, elevator, rudder and airbrakes, material handling, and web packaging. The aircraft-selection thumbnail is the CC0 source preview from the same page.
- `public/models/c172.glb` is an optimized version of “Cessna 172” by Nobilis the Palaeovespa (`e737` in the embedded glTF metadata), licensed under CC BY 4.0. Original model: https://sketchfab.com/3d-models/cessna-172-64cddaee5aff470682659a8c08525046. The optimized web asset was published by the God's Eye View project; source and modification details: https://github.com/bilawalsidhu/gods-eye-view/blob/main/public/models/README.md. `public/assets/aircraft-c172.jpg` is the model's Sketchfab preview and is used under the same attribution.
- The Cessna 172P flight data in `public/jsbsim-data/aircraft/c172p` and its IO-320 engine and fixed-pitch propeller definitions in `public/jsbsim-data/engine` originate from the JSBSim project. The current upstream C172 model identifies the model as GPL; JSBSim itself is LGPL-2.1. The flight data remains a separately loaded XML asset and is provided for simulation and entertainment, without manufacturer endorsement.
- Elevation is streamed from the Mapzen Terrain Tiles dataset hosted by the AWS Open Data program.
- Aerial ground imagery is streamed from Esri World Imagery. Sources: Esri, Maxar, Earthstar Geographics, and the GIS User Community.
- Elevation is streamed from Mapzen Terrain Tiles hosted by the AWS Open Data program. Terrain Tiles was accessed from https://registry.opendata.aws/terrain-tiles/.
- Airport position and runway dimensions are based on the Avinor AIP aerodrome chart for ENSG Sogndal/Haukåsen.
# Bolsøybrua scenery

Seilet and Molde Cathedral placement also uses OpenStreetMap footprints under
ODbL 1.0, supplied in public/scenery/molde/landmarks.json. Their procedural
models are original approximations; no third-party photo textures are used.
See public/scenery/molde/LANDMARK-NOTES.md for references and limitations.

The additional Molde city landmarks use OSM footprints distributed in
public/scenery/molde/city-landmarks.json (© OpenStreetMap contributors, ODbL 1.0).
Their concrete, roof-tile and metal microtextures are original procedural
materials. Reference photographs are not bundled or used as textures.

Bridge alignment: © OpenStreetMap contributors, ODbL 1.0, via Geofabrik
Vestlandet 2026-09-20. Derived coordinates: public/scenery/molde/bolsoy-bridge.json.
https://www.openstreetmap.org/copyright
Original procedural visual model; no third-party photo textures are included.
Dimensions reference and approximation notes: public/scenery/molde/BRIDGE-NOTES.md.
# Årø reconstructed building preview

The three meshes in `scenery-place-data/aro-building-preview.json` use Geovekst's
Bilde Molde Åndalsnes 2026 project 6648 point cloud, acquired 26 August 2026, and
Kartverket's national elevation model. Both sources are CC BY 4.0.
The derived meshes interpolate the roof measurements and use inferred walls,
footings and materials. [Geovekst project report](https://hoydedata.no/LaserServices/REST/DownloadPDF.ashx?projectId=6648)
· [Kartverket terms](https://www.kartverket.no/api-og-data/vilkar-for-bruk)
· [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

# Bjorli regional lakes

`public/scenery/bjorli/regional-lakes.json`: © OpenStreetMap contributors,
ODbL-1.0, extracted from Geofabrik Vestlandet dated 2026-09-20. Full mapped
polygon boundaries and tagged elevations; not surveyed or bathymetric data.

# P-51D Mustang

The P-51D exterior, cockpit, instruments, pilot, textures, engine sound and
JSBSim flight data derive from FlightGear FGAddon SVN revision 21680, GNU GPL.
Original authors include Jim Wilson, Hal Van Engel, Jon S. Berndt and onox.
See `public/models/p51d/ATTRIBUTION.md`, the supplied COPYING.txt files and
`docs/p51d-integration.md` for conversion, source delivery and FDM limitations.

# Molde road traffic

Road paths: © OpenStreetMap contributors, ODbL, from the existing Molde road extract.
`public/scenery/molde/traffic-roads.json` is generated by `scripts/build-molde-traffic-roads.mjs`.
Car meshes are original procedural models; no third-party vehicle artwork is used.
Cars are simulated, not live road-traffic data.

# Discus-2b revision 41

Original authored project asset, D-8382 AY, imported from the supplied
ridge-wing-import revision 41 package. Runtime geometry, embedded textures,
materials, UVs and analytic normals are preserved. The supplied adapter and
control bindings are copied unchanged to public/models/discus-2b/.
No Got Friends geometry is included, per the package README.
Flight dynamics temporarily reuse the FlightGear LS8 and calibrated launch trim:
this is a labelled visual preview, not validated Discus-2b flight dynamics.
The runtime adds live instruments and visual gear retraction; the supplied adapter remains unchanged. Dedicated Discus flight dynamics and landing contacts still require validation.

### Arcus S20 authored visual reconstruction

User-supplied Arcus project at `Blender test/arcus-s`; runtime revision cockpit-lighting-master-29. Three aircraft GLBs and original control/cockpit/flex helpers are retained unchanged. No archived pilot files are included. The source project's livery credit is Martin Oertle / Kambui, CC BY2.0, adapted from [HB-2526 photograph](https://commons.wikimedia.org/wiki/File:Segelflugguppe_Bern_HB-2526_(27133103475).jpg) (photographed Arcus M scheme adapted to S20). Manufacturer reference photos/manuals are not redistributed as textures. See `docs/arcus-s-integration.md` for source/estimate boundaries and the separate experimental flight model.

- `public/models/sailplane/ask21-crew.glb` extracts the existing `pilot` and `copilot` meshes and their original textures from the in-game FlightGear ASK21 model for the Arcus crew trial. Original FlightGear ASK21 licensing and attribution apply; see `public/models/sailplane/LICENSE-ASK21-FLIGHTGEAR.txt`. Rebuild using `python3 scripts/extract-ask21-crew.py`. The AS 33 Es and Me use the front pilot from the same source in `ask21-single-crew.glb`, built with the same script and `--single`.

### Arcus pilot face refinement

`public/textures/aircraft/arcus-pilot-face-atlas-v1.png` is an AI-assisted refinement derived from the existing FlightGear ASK21 pilot atlas. Only its face island is used; original crew source and licensing notices remain applicable and are retained. Production prompt and integration details: `docs/arcus-pilot-face-refinement.md`. This does not change the attribution of the underlying ASK21 pilot model.

# Bjorli club airfield details

The [field and apron review](docs/bjorli-photo-review.md) lists the club, Norske Flyplasser and Fritt Fall photographs inspected for context. Parking geometry, the marker, gravel and grass are original procedural scenery.

The [building material pass](docs/bjorli-building-materials.md) uses original procedural finishes and occlusion baked from the project geometry. The [video at 0:15](https://youtu.be/bF5Aqgy5HjE?t=15) was a visual reference only.

`public/models/bjorli/` and `assets/source/bjorli/build_*.py`: original modeled buildings, equipment and ground crew. Building centers and footprint orientations follow the project's existing OpenStreetMap extract. Facades and apron organization are interpretations, not a measured survey.

Visual reference only: Nico79_2's ENLB Bjorli Flyplass V1.0 screenshots at https://forums.x-plane.org/files/file/100203-enlb-bjorli-flyplass-v10/ . No package geometry, textures, logos or scenery files were imported. Pale siding and roof orientation were revised after viewing the public gallery.

Parked ASK 21 and PA-18 aircraft reuse the project's existing FlightGear-derived assets, under their existing licenses in `public/models/sailplane/` and `public/models/pa18/`. Asphalt uses the existing texture and license in `public/textures/runway/`. Surface weathering, contact textures, signage and pavement wear are generated locally.

Bjorli standing club members reuse the existing CC0 MakeHuman source and textures documented in `assets/source/makehuman-ask21-pilot/README.md`. Original poses are frozen and exported by `assets/source/bjorli/build_people_realistic.py`.

Real Bjorli reference photographs were viewed on the club's `https://www.lesjafsk.no/308-2/` and `https://www.lesjafsk.no/flyplassen/` pages. They informed the packing mat, equipment racks, ceiling lining, grass palette and surface wear; their image pixels were not incorporated into new textures. The existing in-simulator map imagery was used to align the apron, roofs and original generated `SKYDIVE BJORLI` pavement lettering.

### Bjorli terrain and vegetation

The [six original KTX2 material scans](docs/bjorli-ktx2.md) are derivatives of CC0 Poly Haven JPEGs for Forest Ground 01, Gravel Floor 02, Leafy Grass (fallback [Grass Ground](https://polyhaven.com/a/grass_ground)) and [Clean Asphalt](public/textures/runway/LICENSE.md). RidgeWings flipped the images vertically, filtered the mip levels and encoded them with Basis Universal UASTC and Zstandard. The browser uses [Babylon.js KTX2Decoder](https://www.npmjs.com/package/@babylonjs/ktx2decoder) and local Khronos transcoders under Apache 2.0 with Zstandard under BSD 3-Clause. See the [bundled notices and licenses](public/assets/ktx2-notices.txt).

[Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) by Poly Haven is CC0. Local 1K ground maps in `public/textures/terrain/bjorli/` supply soil detail. The leaf sprays, stems, crown geometry and multi-angle atlas are original procedural work generated with `scripts/bake-vegetation.mjs`. The dual-azimuth Cinematic crown atlas, half-resolution crown depth map and branch textures in `public/vegetation/cinematic-*.bin` are original procedural assets generated by `scripts/bake-vegetation.mjs --cinematic` with `scripts/cinematic-foliage.mjs`. The grass, flowers, gravel and fallen leaves in `src/scenery/vegetation/forest-floor.js` are generated geometry. No third-party tree mesh or branch scan is used.

Bjorli's bare-ground material also uses [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02), CC0, photographed by Dimitrios Savva and processed by Jenelle van Heerden. The local map-derived mask is rasterised from the project's OpenStreetMap land-cover, road and building data. The pavement albedo was visually compared with the club's [daylight apron photo](https://usercontent.one/wp/www.lesjafsk.no/wp-content/uploads/2022/03/SA905816-1030x686.jpg); the photo is a reference and is not used as a texture.

The shared flight terrain uses 2K CC0 Poly Haven [Leafy Grass](https://polyhaven.com/a/leafy_grass) by Charlotte Baglioni, Forest Ground 01 and Gravel Floor 02. Leafy Grass is colour-balanced for the existing terrain. Grass and forest displacement are packed in the corresponding KTX2 alpha channels. Grass Ground remains the 1K fallback. See [source hashes and processing](docs/bjorli-ktx2.md). The Bjorli aerials and [MSFS 2024 footage](https://youtu.be/T3rlTTTIGkQ?t=47) served as visual references only.

The [terrain detail map](public/textures/terrain/relief-detail.ktx2) and its [JPEG fallback](public/textures/terrain/relief-detail.jpg) combine three [CC0 Poly Haven](https://polyhaven.com/license) scans. The red channel carries [Lichen Rock](https://polyhaven.com/a/lichen_rock) by Rico Cilliers, green carries [Withered Grass](https://polyhaven.com/a/withered_grass) by Charlotte Baglioni and blue carries [Forest Floor](https://polyhaven.com/a/forest_floor) by eye-candy.xyz. The [encoder](scripts/encode-relief-detail.mjs) records source hashes, blends normalized luminance and displacement, and builds a 2K linear UASTC chain and 1K 4:4:4 fallback.

# Voss and Starmoen regional elevation

`public/terrain/voss/` and `public/terrain/starmoen/`: © Kartverket, national
terrain model NHM_DTM_25833, CC BY 4.0. Source:
https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer
Terms: https://www.kartverket.no/api-og-data/vilkar-for-bruk
Modifications: geographic resampling onto the simulator's local east/south
coordinates, 10 m regional grid, 1 m airfield detail, 100 m overview, and
lossless decimetre height encoding. Shared tile edges are matched and any
source-mosaic discrepancy feathered over 100 m. Sampling spacing is not survey accuracy.
Source gaps are filled from Mapzen Terrain Tiles / AWS Open Data; blue=255
in the encoded PNG marks those samples. Source information and licenses:
https://registry.opendata.aws/terrain-tiles/ and
https://github.com/tilezen/joerd/blob/master/docs/attribution.md
Each regional manifest records source coverage, counts and SHA-256 checksums.
Aerial imagery remains the existing Esri stream and is not part of these free
terrain packages.

European fallback terrain is produced using Copernicus data and information
funded by the European Union (EU-DEM). Norway fallback terrain: © Kartverket.
Global fallback terrain sources include USGS GMTED2010 and NOAA ETOPO1;
ETOPO1 bathymetry is clamped to sea level for these simulator packages.

# Voss free ground comparison sample

`public/scenery/voss-ground-sample/sentinel-2025.jpg` contains modified Copernicus
Sentinel data (2025), processed by Kartverket. Downloaded from Kartverket's open
Sentinel-2 skyfri mosaikk WMS, 2025 layer. The sample is a 20 × 20 km geographic
export around Bømoen, 2000 × 2000 pixels (approximately 10 m spacing).
Metadata: https://kartkatalog.geonorge.no/metadata/uuid/38a52b73-2ffb-47cc-9ecd-147ee18f62be
Terms: https://www.kartverket.no/api-og-data/vilkar-for-bruk

The grass and rock colour, OpenGL normal and ARM maps are 1K CC0 assets from
Poly Haven: https://polyhaven.com/a/grass_ground and
https://polyhaven.com/a/aerial_grass_rock . Their large-scale placement is an
illustrative slope/colour classification, not surveyed land cover. The current
Esri imagery remains outside the bounded sample and in the Current comparison.
Rebuild with `scripts/build-voss-ground-sample.py`; source URLs, checksums and
attribution are recorded in the sample manifest.

# Voss grass over current imagery

`voss-grass-detail.js` adds the existing CC0 Poly Haven Grass Ground colour,
OpenGL normal and ARM maps over the current aerial imagery beside the Voss
runway. Photo colour is retained and modulated by grass grain; normal and
roughness detail fade with viewing distance. Application is limited by runway
geometry, slope, brightness and photo greenness; it is not a surveyed land-cover
mask. The asphalt and a shoulder buffer are excluded. Disable in normal Voss
flight with `grassdetail=0`; the comparison's Current mode also disables it.

# Voss-region colour point-cloud tests

`public/scenery/voss-rgb-eidfjord/` is rasterised from actual RGB attributes of
four public COPC LAZ tiles in Kartverket's Bilde Eidfjord 2025 project (6495).
© Kartverket, CC BY 4.0; https://www.kartverket.no/api-og-data/vilkar-for-bruk .
Project index: https://hoydedata.no/COPC_vol2/6495/7cf1a540-eb46-4c2e-b037-fcc15248cf9f/vpc/Bilde%20Eidfjord%202025.vpc
The grid is 0.25 m on the simulator's local east/south axes, highest observed
surface point per cell, with at most 0.5 m neighbour filling. No satellite colour,
aerial-photo download, AI enhancement or colour stretching is used. Source
checksums, exact bounds, point counts and missing-pixel measurements are in the
sample manifest. Underlying simulator terrain is unchanged.

`source-data/voss-rgb-audit/projects.json` contains Kartverket's public project
metadata. The coverage audit selects public image-matching Bilde projects from
2020 onward. Footprints indicate potential RGB coverage, not a guarantee of RGB
attributes, complete points, consistent acquisition dates or texture quality.
The land outline is from Natural Earth 1:10 million, public domain:
https://www.naturalearthdata.com/about/terms-of-use/ . This is an approximate
regional coverage audit, not a detailed coastline or inland-water survey.

`public/scenery/voss-rgb-voss/` is the 1 × 1 km Bømoen RGB texture trial,
converted from the free `Bilde Voss del2 2024` image-matching point cloud,
project 6345, Kartverket export 1823469. © Kartverket, CC BY 4.0,
https://www.kartverket.no/api-og-data/vilkar-for-bruk . The same 0.25 m
highest-point raster conversion described above is used. See its manifest for
bounds, measured pixel coverage and checksum. Enabled with `rgbcloud=voss`.

## Aubenasson / Rochecourbe (LFJF), France

Ground imagery: © IGN, BD ORTHO®, Licence Ouverte / Open Licence 2.0.
https://www.data.gouv.fr/datasets/bd-ortho-r
Public WMTS layer: ORTHOIMAGERY.ORTHOPHOTOS, PM_0_19, JPEG.
https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetCapabilities
The menu thumbnail is a derivative of actual IGN imagery, without colour enhancement.
The cached z12 overview is lower resolution; native imagery is published at 20 cm.
Acquisition/edition years vary by department (Drôme edition 2023); consult
reports/aubenasson-imagery-coverage.json for the selected editions, public archive
URLs and byte sizes. The live mosaic may use more recent editions. Capture dates:
https://data.geopf.fr/annexes/ressources/fiches/photographies-aeriennes-RVB/geoportail_dates_des_prises_de_vues_aeriennes-RVB.pdf
Security-restricted sites may be masked in the official imagery.

Airfield reference: Fédération Française de Planeur, Association Aéronautique de
Rochecourbe; FFPLUM/BASULM LFJF (44.69531 N, 5.15479 E, 807 ft, grass 750 × 80 m).
https://www.ffvp.fr/trouver-un-club/association-aeronautique-de-rochecourbe-aar
https://ffplum.fr/terrains/lfjf-aubenasson
The runtime uses Mapzen/AWS elevation, separately from IGN ground imagery.

Coverage boundary reference: france-geojson, simplified department polygons
from IGN GEOFLA; https://github.com/gregoiredavid/france-geojson . Approximate
boundary check, not a cadastral survey. All 15 intersected departments have
published direct-download 20 cm RGB archives; archive availability is not an
assertion that every pixel is unmasked or from the same capture date.


## Wasserkuppe / Rhön — EDER (120 km scenery region)

Natural-colour RGB orthophotos are downloaded anonymously from the public WMS services of six German states and cached locally. No colour grading is applied to source images. Reprojection, state-boundary clipping and image tiling are adaptations. Narrow transparent joins (up to four output pixels) are filled from neighbouring photograph pixels; this is local resampling, not newly captured imagery. The simulator uses photographic display compensation to preserve source colours in daylight.

- Hessen: © Hessische Verwaltung für Bodenmanagement und Geoinformation (HVBG), DOP20; unrestricted free reuse under https://hvbg.hessen.de/geoinformation/open-data . Public imagery service: https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows . Detailed layer `he_dop20_rgb`; public scale-dependent composite `he_dop_rgb` for overview.
- Bayern: © Bayerische Vermessungsverwaltung, DOP20 RGB, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ . https://geoservices.bayern.de/od/wms/dop/v1/dop20 (`by_dop20c`).
- Thüringen: © GDI-Th, DOP RGB, Creative Commons BY 4.0, https://creativecommons.org/licenses/by/4.0/ . https://www.geoproxy.geoportal-th.de/geoproxy/services/DOP (`th_dop`). The restricted `th_dop20rgb` layer is not used.
- Baden-Württemberg: Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0, https://www.govdata.de/dl-de/by-2-0 . https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C (`IMAGES_DOP_20_RGB`).
- Niedersachsen: © LGLN (2026), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ . https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms (`ni_dop20`).
- Nordrhein-Westfalen: Geobasis NRW, Datenlizenz Deutschland – Zero – Version 2.0, https://www.govdata.de/dl-de/zero-2-0 . https://www.wms.nrw.de/geobasis/wms_nw_dop (`nw_dop_rgb`).
- State-boundary selection: BGR public state boundary service, https://services.bgr.de/arcgis/rest/services/rohstoffinformationen/rohstoffdienst_feature_v2/MapServer/1 . Map-scale boundaries used only for imagery source selection; not survey boundaries.
- Elevation continues to use the existing Mapzen / AWS terrain source; imagery availability does not imply a new German high-resolution terrain-height dataset.

The downloadable regional overview and representative detail checks are recorded in `reports/wasserkuppe-imagery-tile-audit.json`. This verifies imagery availability at overview resolution, not every native-resolution pixel. Fine imagery is cached on demand by the local Vite development/preview server; a static-only deployment needs this imagery service or a prebuilt tile set. Python setup: `python3 -m venv .venv-terrain`, then `.venv-terrain/bin/pip install -r scripts/requirements-terrain.txt`. Optional interpreter override: `FLIGHTSIM_TERRAIN_PYTHON`. Original acquisition dates and colour differences vary by state and flight campaign.

## Åndalsnes buildings

Footprints and building tags © OpenStreetMap contributors, ODbL 1.0, from the
Geofabrik Vestlandet extract dated 2026-09-20. Derived footprints are distributed
in public/scenery/andalsnes/buildings.json. Height estimates use Kartverket NHM
DOM and DTM. Per-roof colour estimates use Esri World Imagery. No photographic
textures are included. Original landmark meshes use the construction account
and exterior photographs of Norsk Tindesenter (Byggeindustrien, 2016), Grytten
kirke (Norske kirker), and Åndalsnes stasjon (Skinnelangs) as references.

The lower Rauma water surface uses downstream way 1110536175 and bank
multipolygon 1228595 from the same OpenStreetMap / Geofabrik extract.
Cross-sections are bundled in public/scenery/andalsnes/rauma-river.json.

Åndalsnes bridge ways, station footprints and the Romsdalsgondolen alignment
come from OpenStreetMap contributors, Geofabrik Vestlandet 2026-09-20
(ODbL 1.0). Deck dimensions, tower height and cable sag are visual estimates.
Local terrain requests use Kartverket NHM_DTM_25833 (© Kartverket, CC BY 4.0).

The AS 33 inspection viewer uses Greg Zaal’s [Spruit Sunrise](https://polyhaven.com/a/spruit_sunrise) lighting panorama, released under CC0.

## Local imported Discus 2c

The Discus 2c option uses the user-supplied Got Friends MSFS package as an imported third-party visual asset. Converted runtime geometry and textures remain under `reference-only/discus-msfs/full-import/`, separately from the independently authored rebuilt airframe. The local cockpit logic is independently implemented. Flight dynamics currently reuse the existing LS8 preview model and are not validated Discus 2c dynamics.

AS33 inspection lighting: [Lythwood Field HDRI](https://polyhaven.com/a/lythwood_field), Greg Zaal / Poly Haven, CC0. The 1K HDR is used for environmental lighting.

## Molde centrum experimental material preview

The isolated Storgata 33 red render and copper maps are AI-generated adaptations credited to Ssu and Wolfmann for the source photographs. The maps are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See the [material preview](experiments/molde-centrum-reconstruction/material-preview/README.md#references-and-license) for individual source links, dates and changes.

### Molde aerial survey review

The isolated survey review uses original RGB and elevation observations from Geovekst's Bilde Molde Åndalsnes 2026 project 6648 under CC BY 4.0. The preview samples them onto a height grid and colour raster. The street and coastline overlays are derived from OpenStreetMap contributors under ODbL 1.0. The [source register and replay](experiments/molde-centrum-reconstruction/survey-review/README.md) record the acquisition date, sources and processing.

### Molde in-game survey and frontages

The isolated in-game colour atlas adapts data from Geovekst project 6648 under CC BY 4.0. Its footprint masks and the two building placements use OpenStreetMap contributors’ mapped geometry under ODbL 1.0. The Storgata 33 and Macé façade models use licensed visual observations by Ssu and Wolfmann and are treated as adaptations under CC BY-SA 4.0. See the [in-game source register](experiments/molde-centrum-reconstruction/survey-in-game/README.md#modelled-frontages).

### Moldegård–Roseby standalone photogeometry pilot

The pilot uses RGB and elevation samples from Geovekst's Bilde Molde Åndalsnes project 6648, captured 26 August 2026, under CC BY 4.0. Colour and height are resampled into tiled browser assets. The coastline and driving-route overlay are based on OpenStreetMap contributors’ data under ODbL 1.0. [Pilot scope, sources and verification](experiments/molde-centrum-reconstruction/area-photogeometry/README.md)

### Continuous Molde centre–Roseby survey

The standalone extension reuses Geovekst project 6648 RGB and NN2000 surface observations under CC BY 4.0 and uses the OpenStreetMap-derived coast and route overlay under ODbL 1.0. The [extension report](experiments/molde-centrum-reconstruction/area-photogeometry/extension/README.md) identifies the 29 source tiles and documents the resampling.

### Continuous Molde waterfront in-flight preview

The isolated Flightline preview resamples the continuous Molde centre–Roseby survey into a 3 m RGB-coloured heightfield with a 0.5 m colour atlas. It uses Geovekst project 6648 observations under CC BY 4.0 and an OpenStreetMap contributors coastline mask under ODbL 1.0. [In-flight preview and source register](experiments/molde-centrum-reconstruction/area-photogeometry/flight-preview/README.md)

### Molde waterfront ground texture

The isolated Molde waterfront ground preview uses RGB observations from Geovekst project 6648 under CC BY 4.0. Its coastline and roof exclusion masks use OpenStreetMap contributors’ data under ODbL 1.0. The image is reprojected, resampled and feathered before it is applied to Flightline’s existing terrain. [Ground texture preview](experiments/molde-centrum-reconstruction/area-photogeometry/ground-preview/README.md)

### RidgeWings AS 33 Me navigation computer

Kilde: Luftfartstilsynet / dronesoner.no. [NLOD 2.0 and terms](https://dronesoner.no/lisensvilkaar.html). The partial snapshot in `src/flight/instruments/lx/9070/sectors.mjs` uses the [CTR/TIZ](https://dronesoner.no/data/luftrom_ctr_tiz.geojson), [RMZ/TMZ](https://dronesoner.no/data/luftrom_rmz_tmz.geojson), [danger](https://dronesoner.no/data/obs_fareomrader.geojson) and [restriction](https://dronesoner.no/data/forbud_restriksjoner.geojson) layers retrieved 12 December 2026. Selected polygon records, retained rings, names, classes and available limits, removed other properties and projected at runtime. Original URLs and hashes accompany the data. No activation information or endorsement. Simulator use only.

Bjorli map rendering derives from the existing [Kartverket](https://www.kartverket.no/api-og-data/vilkar-for-bruk) NHM heights under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) road and water data under ODbL. Heights are resampled and shaded. Symbols and interface are original simulator artwork. LXNAV firmware and map archives are not included.

### AS 33 Me · D-KLME

The flight variant uses the supplied AS 33 Me D-KLME Master v1.1 working revision 15 (17 December 2026) from `Blender test/AS33-rebuild/Master-v1.1` and the project's cockpit artwork and dial scales. The visual references include the project's cockpit video stills and [Nordic Gliding's AS 33 Me flight photographs](https://nordicgliding.com/test-as-33-me-dreamglider/). Exterior control motion and electric drive simulation come from Flightline. The live navigation display uses the existing RidgeWings LX9070 and scenery sources credited above. The simulator export adapts the panel carbon maps, footwell normals and lighting bake for Babylon. [Alexander Schleicher’s AS 33 photographs](https://www.alexander-schleicher.de/en/flugzeuge/as-33/) informed the carbon finish and canopy latch profiles. The images are not included in the assets. See the [model and controls notes](docs/as33me-v1.md).

### RidgeWings foliage artwork

`public/vegetation/sprays-m56.bin` combines three procedural leaf sets and a procedural bark tile. Rebuild with `node scripts/m56-summer.mjs`. The supplied summer and Eikesdal pictures were used for colour comparison only.

`public/vegetation/sprays-m55.bin` contains four original procedural masks for needles, broad leaves, heather and sedge. Rebuild it with `node scripts/m55-sprays.mjs`. The Eikesdal picture is a visual reference only.

`public/vegetation/sprays-m54.bin` contains procedural broadleaf and needle masks generated by `scripts/m54-sprays.mjs` from the project's vegetation code. The Eikesdal reference guided the silhouettes. No photographic pixels are included.

### RidgeWings vegetation land cover

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium

Zanaga, D., Van De Kerchove, R., Daems, D., De Keersmaecker, W., Brockmann, C., Kirches, G., Wevers, J., Cartus, O., Santoro, M., Fritz, S., Lesiv, M., Herold, M., Tsendbazar, N.E., Xu, P., Ramoino, F., Arino, O. (2022). [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221). Retrieved 13 December 2026 via the [AWS Open Data Registry](https://registry.opendata.aws/esa-worldcover-vito/). [ESA data terms](https://esa-worldcover.org/en/data-access) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [scenery extracts](public/vegetation/worldcover/) crop, join and losslessly repack native Map classification pixels around the airfields and along the cinematic route. [Processing and validation](docs/worldcover.md).

The [Bjorli water runs](src/scenery/bjorli/bjorli-water-runs.js) are a modified subset of the same ESA WorldCover 2021 map, resampled to a 4 m grid and filtered to class 80 for M12 visual shading. Regenerate with [the local extractor](scripts/m12-water-mask.mjs). The source resolution is unchanged.

### Norwegian forest estimates

Kilde: NIBIO. [Skogressurskart SR16R](https://www.nibio.no/tema/skog/kart-over-skogressurser/skogressurskart-sr16), available under the [Norwegian Licence for Open Government Data 1.0](https://data.norge.no/nlod/en/1.0). RidgeWings cropped and combined GeoTIFF windows, interpreted harvest records, quantized estimates and packed the resulting 16 m cells. Individual trees, shapes and species mixtures are procedural interpretations. [Source archives and hashes](public/vegetation/sr16/sources.json) · [Processing and limitations](docs/sr16.md).

### Vegetation exclusions around airfields and Åndalsnes

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [derived OSM database](public/vegetation/osm/README.md) is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The 11–12 December 2026 OSM snapshots were retrieved on 13 December via [Dresel Systems' regional Overpass service](https://ovp.dresel.systems/), using Geofabrik extracts. Selected map features are projected into each site's local coordinates, buffered, rasterized and packed into binary masks. The [data notes](docs/worldcover.md#openstreetmap-exclusions) describe the processing, validation and scope.

The AS 33 Me first-person pilot, clothing, packed surface maps and fitting presets come from the same project's Revision 15 pilot study. The simulator derives its fitted pilot from `view/AS33-Me-pilot-fit.glb`. The Blender master stores the simulator’s grip weights, finger curl target, knuckle and nail relief and clothing adjustments. The original and fitted pilot digests are recorded separately. The simulator’s quilted side trim and procedural leather maps are authored in `scripts/as33me_cabin_relief.py`. [Nordic Gliding’s AS 33 Me photographs](https://nordicgliding.com/test-as-33-me-dreamglider/) informed the finish and contours. The photographs are not included in the assets.

### AS 33 Me exterior finish and seated pilot

`aircraft/as33-me/AS33-Me-exterior-pilot.glb` derives from the repository’s seated MakeHuman figure in `aircraft/as33-me/AS33-Me-fixed-pilot.glb`, retaining its skin, hair and clothing textures. The fitted eyewear, harness, procedural lacquer, joint shading and leading-edge residue were authored in Blender with `scripts/as33me_exterior.py`. No third-party simulator textures or models were added.

### Regional wind regression fixture

The M4 tests and comparison script use four wind measurements from the [NOAA NCEI Integrated Global Radiosonde Archive](https://www.ncei.noaa.gov/products/weather-balloon/integrated-global-radiosonde-archive), Ørland III (NOM00001241), 1 January 2026 at 00 UTC. See [measurement provenance and conversions](docs/m4-air.md). Only the numeric test values are included. The duplicated column and omissions are synthetic.

M5 uses numeric wind observations from the same NOAA NCEI archive at Andøya, Ørland III, Ekofisk and Stavanger/Sola. The [wind field report](docs/m5-air.md) lists the station archives, observation dates and transformations. The repository includes a small January 2026 test fixture. The independent 2025 validation downloads the original archives locally and does not redistribute them.

### M14 regional data around Bjorli

- `public/terrain/bjorli-regional/` — © Kartverket, [NHM DTM](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer), [CC BY 4.0](https://kartverket.no/api-og-data/vilkar-for-bruk). Resampled to Web Mercator and encoded in quarter metres. See [elevation notes](docs/m14-elevation.md).
- `public/scenery/m14/` — © NVE [Innsjødatabase](https://kart.nve.no/enterprise/rest/services/Innsjodatabase2/MapServer/5) and [ELVIS](https://kart.nve.no/enterprise/rest/services/Elvenett1/MapServer/2), based on Kartverket N50, [Norsk lisens for offentlige data](https://kartkatalog.nve.no/om). Reprojected and simplified with inferred channel widths and missing lake heights estimated from Kartverket terrain. See [hydrography notes](docs/m14-data.md).
- `public/vegetation/region/` — © ESA WorldCover project 2021, [v200](https://doi.org/10.5281/zenodo.7254221), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modal 4 × 2 cell aggregation and packed class indices. See [land cover notes](docs/m14-cover.md).

### M16 Rauma river banks and profile

- `src/scenery/bjorli/m16-banks.js` — © Kartverket, [N50 Kartdata](https://kartkatalog.geonorge.no/metadata/kartverket/n50-kartdata/ea192681-d039-42ec-b1bc-f3ce04c189ac), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Lesja and Rauma municipality river surfaces were reprojected, clipped, combined and rounded. See [M16 bank data](docs/m16-data.md).
- `src/scenery/bjorli/m16-spine.js` — © NVE [ELVIS](https://www.nve.no/kart/kartdata/vassdragsdata/elvenettverk-elvis/) based on Kartverket N50, [NLOD](https://kartkatalog.nve.no/om), and © Kartverket [NHM DTM](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Derived downstream chain and visual elevation profile from the M14 ELVIS extract and local DTM1/DTM10 terrain.

### M20 mountain terrain and packed cliff material

The Bruraskaret and Trollveggen visual grids reuse © Kartverket [NHM elevations](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer/exportImage) under NLOD 2.0. See [survey bounds and processing](public/terrain/trollveggen/source.txt). The flight renderer resamples, filters and blends the grids at their margins.

[cliff-normal.ktx2](public/textures/terrain/bjorli/cliff-normal.ktx2) combines Poly Haven's CC0 [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) normal XY and [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) luminance with a contrast-adjusted monochrome crop of [Detail of Trollveggen in Møre og Romsdal, Norway in 2013 June](https://commons.wikimedia.org/wiki/File:Detail_of_Trollveggen_in_M%C3%B8re_og_Romsdal,_Norway_in_2013_June.jpg) by Ximonic (Simo Räsänen). The photograph and this vertically flipped, channel-packed and mip-filtered adaptation are licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

### M21 alpine elevation sheets

The [regional alpine pack](public/terrain/alpine/manifest.json), expanded in [M22](docs/m22-validation.md) to cover 50 km around Bjorli, uses © Kartverket [NHM terrain elevations](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [exporter](scripts/m21-pack.py) resamples heights bilinearly into the Bjorli local coordinate frame, quantizes them to decimetres, reconciles shared boundary samples and encodes PNGs. The cliff shader reuses the M20 material credited above.

### M23 regional roads and buildings

[Regional settlement tiles](public/scenery/m23/manifest.json) contain data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Source [Geofabrik Norway, 19 December 2026](https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf). The [conversion script](scripts/m23-pack.py) filters, projects, subdivides, deduplicates and adds inferred attributes as described in the [M23 notes](docs/m23-validation.md). The adapted database is available as the gzip JSON tiles listed in the manifest.

### M24 Norwegian architecture

The [Bjorli building type list](src/scenery/bjorli/m24-kinds.json) is derived from the M23 Geofabrik Norway extract, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [matcher](scripts/m24-local.py) associates building tags with the original Bjorli structures by footprint centre. Materials, trim, entrance placement and inferred roofs are procedural illustrations. The existing Åndalsnes survey and landmark credits continue to apply.

### M25 regional roads and elevation

The [105 km scenery pack](public/scenery/m25/manifest.json) contains © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) data from the same [Geofabrik Norway snapshot](https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf) as M23. The adapted database is distributed as compressed JSON tiles under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [extractor](scripts/m25-pack.py) joins ways and adds inferred widths, surface classes, bridge span coordinates and traffic parameters. Vehicles and paint are procedural. The expanded [alpine elevation pack](public/terrain/alpine/manifest.json) uses the Kartverket NHM data credited under M21, © Kartverket, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [M25 verification](docs/m25-validation.md) for processing and coverage.

### M26 Bjorli regional forest, shoreline and lake detail

- Kilde: NIBIO. The [regional SR16R forest inventory](public/scenery/m26/forest/index.json) adapts [NIBIO SR16R](https://www.nibio.no/tema/skog/kart-over-skogressurser/skogressurskart-sr16) under [NLOD 1.0](https://data.norge.no/nlod/en/1.0/). The [M26 exporter](scripts/m26-forest.py) mosaics four county extracts and packs forest attributes and harvest decisions in 16 m cells. Individual tree positions and appearance are procedural.
- The [coast mask and tiles](public/scenery/m26/coast/manifest.json) derive from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Geofabrik Norway 19 December 2026](https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [exporter](scripts/m26-coast.py) converts directed coastline ways to sea coverage.
- [Missing lake heights](public/scenery/m26/levels.json) use [NVE lake polygons](https://www.nve.no/kart/kartdata/vassdragsdata/innsjoedatabase/) derived from Kartverket N50 under [NLOD](https://kartkatalog.nve.no/om), and © Kartverket NHM terrain under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [estimator](scripts/m26-lakes.py) samples the interior of mapped polygons. See M14 for NVE ELVIS and ESA WorldCover credits.

### M28 regional atmospheric surface

[The packed weather surface](public/terrain/bjorli-air.bin) combines 100 m block averages of © Kartverket [NHM terrain elevations](public/terrain/alpine/manifest.json) and centre samples from the regional © ESA WorldCover project 2021 [v200](https://doi.org/10.5281/zenodo.7254221) land-cover pack. Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. Both inputs are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [packing and changes](scripts/m28-pack.py).

### M28 Frya weather case

[Anonymous summary statistics](benchmarks/m28-observed.json) were computed from the four IGC downloads on the [Norges Cup 3 Frya 2026 daily results](https://www.soaringspot.com/en_gb/norges-cup-3-elverum-2026-ringebu-frya-2026/results/club/task-2-on-2026-05-24/daily) on Soaring Spot. No logger files, identifiers of pilots or trajectories are distributed. The pilots and original publishers retain rights in the source records. Public availability does not establish a licence for republishing tracks.

Station values for 24 May 2026 are from NOAA NCEI [Global Historical Climatology Network hourly](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly), stations NOM00001230, NOM00001238 and NOM00001380. The [study note](docs/m28-calibration.md) identifies the input files, selection, transformations and limitations. The simulation and analysis are independent of NOAA, the contest and the pilots.

### M29 · Norwegian lift and wind comparisons

[Aggregate observations](benchmarks/m29-observed.json) use 12 public IGC downloads from the Norges Cup at Starmoen on [1 May](https://www.soaringspot.com/en_gb/norges-cup-1-elverum-2026-elverum-starmoen-2026/results/club/task-1-on-2026-05-01/daily) and [3 May 2026](https://www.soaringspot.com/en_gb/norges-cup-1-elverum-2026-elverum-starmoen-2026/results/club/task-3-on-2026-05-03/daily). Source tracks remain with the original rights holders. Only anonymous statistics and fitted parameters are included.

Meteorological inputs come from NOAA NCEI [GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly) and [IGRA](https://www.ncei.noaa.gov/products/weather-balloon/integrated-global-radiosonde-archive). The [study](docs/m29-validation.md) lists stations, processing and the Nordic Gliding reports used for comparison.

[M29 intermediate climb statistics](benchmarks/m29-june.json) use public Norwegian Nationals Open class IGC files from [11 June](https://www.soaringspot.com/en_gb/norwegian-nationals-2026-elverum-starmoen-2026/results/open/task-5-on-2026-06-11/daily) and [12 June 2026](https://www.soaringspot.com/en_gb/norwegian-nationals-2026-elverum-starmoen-2026/results/open/task-6-on-2026-06-12/daily). Only derived group statistics are distributed. The flight logs remain with their rights holders. The [Oppdal account by Thomas Seiler](https://www.pa.op.dlr.de/ostiv/Activities/2006Seiler.pdf#page=11) and [Dieter Etling, Atmospheric Gravity Waves and Soaring Flight, ch. 9](https://www.schwerewelle.de/literatur/dieter-etling-atmospheric-gravitywaves-and-soaring-flight#page=98) informed the rotor approximation. No figures or tracks are included.

### M31 Bjorli route weather

Hourly forecast fields from [Open-Meteo](https://open-meteo.com/en/docs), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), are interpolated in space, height and time and adjusted using local surface reports. The free endpoint is for non-commercial use. Norwegian WMO SYNOP reports are accessed via [OGIMET](https://www.ogimet.com/) and METAR reports via the [NOAA Aviation Weather Center](https://aviationweather.gov/data/api/). Station positions and elevations use the NOAA NCEI [GHCN hourly station inventory](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly). Reports are requested at runtime. Review provider terms and provision commercial access before paid distribution. See [M31](docs/m31-live-weather.md).

### M32 · MET Norway regional forecasts

Weather data © [MET Norway](https://www.met.no/en/free-meteorological-data/Licensing-and-crediting), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). RidgeWings subsets and interpolates [MEPS](https://thredds.met.no/thredds/catalog/mepslatest/catalog.html) model runs, converts height, wind and humidity, and simulates cloud development and lift. Optional [Frost](https://frost.met.no/) observations adjust nearby surface conditions. No endorsement is implied. The M31 sources above describe earlier testing. [M32 deployment and verification](docs/m32-commercial-weather.md) describes the current service.

### M41 regional rock surface

The [rock raster](public/terrain/bjorli-rock.bin) contains © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) data from the [Geofabrik Norway snapshot used by M25](https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf). The adapted database is distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Additional inputs are © Kartverket [NHM terrain](public/terrain/alpine/manifest.json) and © ESA WorldCover project 2021 [v200](https://doi.org/10.5281/zenodo.7254221), both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. The [exporter](scripts/m41-rocks.py) projects and rasterizes selected nodes and ways and combines them with slope, elevation and bare cover fractions. See [M41](docs/m41-rocks.md) for processing and limitations. The surface reuses existing credited gravel and cliff scans.

### M42 Trollveggen material

The [2K packed wall texture](public/textures/terrain/bjorli/troll-wall.ktx2) adapts [Detail of Trollveggen in Møre og Romsdal, Norway in 2013 June](https://commons.wikimedia.org/wiki/File:Detail_of_Trollveggen_in_M%C3%B8re_og_Romsdal,_Norway_in_2013_June.jpg) by Ximonic (Simo Räsänen), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The packed adaptation is distributed under the same licence. It includes the CC0 Poly Haven forest floor normal and aerial grass rock grain credited under M20. The [packer](scripts/m42-pack.py) crops the snow-free centre, converts to luminance, separates fine edges from larger joints, removes broad lighting, packs the channels, generates mip levels and compresses the texture. The source photograph describes one Norwegian face. Other cliff shapes, bands and colours are generated visual approximations.

### Bjorli landmark research

The [candidate list](docs/bjorli-landmarks.csv) and [map](docs/bjorli-landmarks.geojson) adapt names and representative positions from the [GeoNames Norway extract](https://download.geonames.org/export/dump/NO.zip) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Rows link to their records. Two viewpoint positions come from Norwegian Scenic Routes and the Vermafossen locator comes from Wikipedia, linked in the records. Flightline adds selection, display names, groupings, modeling suggestions, priorities and calculations from ENLB. See the [research note](docs/bjorli-landmarks.md).

The [Kyllingbrua study](assets/source/bjorli/build_kyllingbrua.py) uses original procedural geometry and materials. Overall length and main span follow [Broer.no](https://www.broer.no/bro/index.php?ID=60) and [Store norske leksikon](https://snl.no/Kylling_bru). No third-party bridge mesh or texture is included.

### ENLB priority scenery

The [rail alignment](assets/source/bjorli/kylling-track.json), curved bridge placement, [mapped paths](src/scenery/bjorli/landmark-paths.json) and site positions derive from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The data sources are the [Norway extract](https://download.geofabrik.de/europe/norway.html) used for M23 and the [OSM map API](https://api.openstreetmap.org/api/0.6/map.json?bbox=8.055,62.335,8.064,62.341). The derived geographic data are available in those repository files under ODbL. Coordinates are projected to the ENLB east/south frame. Rail heights are estimates from terrain. Shore detail uses the existing Lesjaskogsvatnet polygons.

The five bjorli-*.u16 visual surveys, cable anchor heights and rail approach samples use © [Kartverket](https://www.kartverket.no/en/api-and-data/terrengdata) NHM DTM, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source rasters are bilinearly resampled, cropped and encoded as unsigned decimetres. See the [processing notes](docs/bjorli-landmarks.md#visual-terrain).

### ENLB Priority 2 scenery

- [Site geometry](src/scenery/bjorli/secondary-sites.json) uses © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), from the [Geofabrik Norway extract](https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf) used in M23 and M25. The derived outlines, oriented roof bounds, rail, river and walkway sections, and M25 span coordinates are supplied in that file under ODbL. Names and approximate locators follow the GeoNames research credit above.
- Shore samples use the M14 © NVE [Innsjødatabase](https://kart.nve.no/enterprise/rest/services/Innsjodatabase2/MapServer/5) polygons based on Kartverket N50. The ice outline and interior ring derive from © NVE [Breflate](https://kart.nve.no/enterprise/rest/services/Bre2/MapServer/9), glacier 2434, Sentinel-2A scene from 27 August 2019, simplified at 9 simulator metres. NVE data are distributed under [NLOD](https://kartkatalog.nve.no/om).
- [Visual height patches](public/terrain/bjorli-secondary.u16) use © [Kartverket NHM DTM](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [survey and modeling notes](docs/bjorli-landmarks.md#priority-2-integration). All procedural meshes are original.

The Mardalsfossen [visual elevation sheet](public/terrain/bjorli-mardal.u16) uses © [Kartverket NHM DTM](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), bilinearly sampled and encoded as unsigned decimetres. The [high-flow model](docs/bjorli-landmarks.md#mardalsfossen-before-regulation) uses the previously credited ENLB river alignment with original procedural geometry and effects.

### Bjorli village reconstruction

[Village survey](src/scenery/bjorli/village-survey.json) roof estimates use © Kartverket [NHM DOM](https://hoydedata.no/arcgis/rest/services/NHM_DOM_25833/ImageServer) and [NHM DTM](https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [exporter](scripts/bjorli-village-survey.py) differences resampled elevations and fits gables. Outlines and site dimensions use © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Geofabrik Norway](https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf) as used in M23. The adapted database is supplied under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [building notes](docs/bjorli-buildings.md) for visual references, changes and limitations. No reference photos or Street View imagery are distributed.

### M69 · Frya flight replication

The [local replay exercise](docs/m69-flight-replication.md) uses the M28
Soaring Spot and NOAA sources described above. The development reference
is contest record 5426-10924064778 and the optional second test input is
5426-10924064779. Both are local files excluded from the build and Git.
The terrain adapter reuses the existing Starmoen heights © Kartverket,
CC BY 4.0, including the documented Mapzen fallback. No new aircraft
assets or tracks are distributed.

### M79 Bjorli

- [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) by Rob Tuytel (photography) and Rico Cilliers (modeling), Poly Haven, [CC0 1.0](https://polyhaven.com/license). The original 1K twig diffuse, twig alpha and bark diffuse JPEGs are bundled as `public/textures/m79/fir.jpg`, `fir-mask.jpg` and `bark.jpg`. The simulator builds its own whorled branch meshes.
- [Clean Asphalt](https://polyhaven.com/a/clean_asphalt) by Dimitrios Savva, Poly Haven, CC0 1.0. The 2K diffuse and OpenGL normal JPEGs are bundled as `public/textures/m79/asphalt.jpg` and `asphalt-normal.jpg`.

### Bjorli yards and Blender buildings

[The yard layer](public/terrain/bjorli-yards.bin) is a derived database from the local ENLB building extract and M25 roads, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Its [generator](scripts/bjorli-yards.mjs) also uses the existing Rauma channel exclusion. Driveways, parking, planting and surface wear are visual estimates. The renderer reuses the project's existing grass and gravel scans.

The [village master](assets/source/bjorli/bjorli-village.blend), station and Bjorliheimen GLBs were generated from the project’s local site models and new Blender geometry. The [summer station photograph](https://commons.wikimedia.org/wiki/File:Bjorli_stasjon.jpg), [Bjorliheimen photographs](https://paturnorge.no/overnatting/bjorliheimen-fjellhotell), [hotel gallery](https://www.bjorliheimen.no/overnatte/) and [Thøring Hyttefabrikk plot photos](https://thoring-hytter.no/tomter/) were visual references. No source photo pixels are distributed.

### Terrain Engine 2.0 local ENLB evaluation

The [offline square](scripts/te2-pack.mjs) crops and filters the existing [NHM DTM1](public/terrain/bjorli-dtm1-source.md) and uses the M16 N50 bank outlines, © Kartverket, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Rauma reference includes © NVE ELVIS based on Kartverket N50. Land cover, access and structure masks are modified local data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), combined with the simulated runway and apron. Inferred widths, occupancy fractions, slope, prominence and eligibility are project derivatives. See the [source inventory](docs/engineering/regional/README.md) for acquisition and redistribution holds including the historic NVE grant and mixed databases. This pack stays in ignored local review storage.

The [M2 displacement field](scripts/te2-geometry.mjs) is a local derivative of the same ENLB sources and simulated channel. Microrelief, drainage, cut banks, gravel deposits and [fractured rocks](src/scenery/bjorli/te2-rocks.js) are procedural estimates. The mixed field inherits the review holds above. No new imagery or third-party models were imported.

### ENLB M3 six-scan atlas

The Bjorli library extends the three terrain detail signals above with 2K diffuse and displacement maps from [River Small Rocks](https://polyhaven.com/a/river_small_rocks) by Rob Tuytel with adjustments by Rico Cilliers, [Sandy Gravel 02](https://polyhaven.com/a/sandy_gravel_02) by Dario Barresi, and [Mossy Rock](https://polyhaven.com/a/mossy_rock) by Rob Tuytel. All six source materials are [CC0 from Poly Haven](https://polyhaven.com/license). The [offline encoder](scripts/encode-relief-detail.mjs) normalizes luminance and height, packs two RGB planes with periodic borders and generates the [linear KTX2 atlas](public/textures/terrain/enlb-detail.ktx2) and [JPEG fallback](public/textures/terrain/enlb-detail.jpg). The source metadata does not establish Norwegian capture locations. These are material references for a Norwegian landscape. The atlas contains no local survey or aerial pixels.

### ENLB M4 physical surface pages

[enlb-pbr.ktx2](public/textures/terrain/enlb-pbr.ktx2) uses [Poly Haven CC0 assets](https://polyhaven.com/license) from [Lichen Rock](https://polyhaven.com/a/lichen_rock), [Withered Grass](https://polyhaven.com/a/withered_grass), [Forest Floor](https://polyhaven.com/a/forest_floor), [River Small Rocks](https://polyhaven.com/a/river_small_rocks), [Sandy Gravel 02](https://polyhaven.com/a/sandy_gravel_02), [Mossy Rock](https://polyhaven.com/a/mossy_rock), [Leafy Grass](https://polyhaven.com/a/leafy_grass) [Brown Mud 03](https://polyhaven.com/a/brown_mud_03), [Forest Ground 03](https://polyhaven.com/a/forrest_ground_03), [Leaves Forest Ground](https://polyhaven.com/a/leaves_forest_ground), [Sparse Grass](https://polyhaven.com/a/sparse_grass), [Mud Forest](https://polyhaven.com/a/mud_forest), [Rock 05](https://polyhaven.com/a/rock_05), [Bicolour Gravel](https://polyhaven.com/a/bicolour_gravel), [Brown Mud Dry](https://polyhaven.com/a/brown_mud_dry), [Clean Pebbles](https://polyhaven.com/a/clean_pebbles). The [source manifest](scripts/enlb-pbr.json) records the original 1K JPEG URLs and provider checksums. The [offline encoder](scripts/encode-enlb-pbr.mjs) filters, linearizes diffuse colour, packs height, OpenGL normal XY, roughness and occlusion into paired periodic tiles and compresses the mip chain. These are representative materials with no claim of local acquisition.

### ENLB M6 twig relief

[Fir Tree 01](https://polyhaven.com/a/fir_tree_01), photography by Rob Tuytel and modeling by Rico Cilliers, [Poly Haven CC0](https://polyhaven.com/license). The additional 2K twig diffuse, alpha and OpenGL normal PNGs are listed under blend → 2k → blend → include in the [source manifest](https://api.polyhaven.com/files/fir_tree_01). Save the files ending in twig_diff_2k.png, twig_alpha_2k.png and twig_nor_gl_2k.png as diff.png, alpha.png and nor_gl.png. Run `node scripts/enlb-needles.mjs <directory>` with FFmpeg. The encoder verifies source checksums, exports fir-detail.jpg and packs opacity, normal X and normal Y into fir-relief.jpg under public/textures/m79. Fir is a proxy for evergreen shoot structure. The local photographs used for colour evaluation are excluded from these textures.

[Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers, [Poly Haven CC0](https://polyhaven.com/license). A single broad leaf from the 1K leaves alpha and diffuse PNGs in the [source manifest](https://api.polyhaven.com/files/tree_small_02) supplies the shape and brightness in an original folded spray. Save the PNGs as leaf-alpha.png and leaf-diff.png and run `node scripts/enlb-leaves.mjs <directory>` with FFmpeg. This replaces just the green channel of sprays-m55.bin in the new public/vegetation/enlb-leaves.bin. The donor is a visual proxy for broadleaf foliage.

### Simulator-wide Norwegian tree geometry and crown projections (te41–te49)

The four botanical binary files in public/vegetation adapt the Norwegian NIBIO plots 2, 3 and 10 of [FOR-instance v1](https://doi.org/10.5281/zenodo.8287792) by Stefano Puliti, Grant Pearse, Peter Surový, Luke Wallace, Markus Hollaus, Maciej Wielgosz and Rasmus Astrup, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [extractor](scripts/norwegian-trees.py) selects twelve trees, filters and resamples crown returns, fits stems and normalizes dimensions. We reconstructed textured foliage and simplified geometry, then projected these into colour and depth atlases. The previously credited twig and leaf textures remain in use. See [reproduction and species limits](docs/engineering/enlb-norway.md), [the revised birch geometry and projections](docs/engineering/global-forest.md) and [the stem-connected conifer branches](docs/engineering/conifer-boughs.md) and [swept branch revision](docs/engineering/conifer-needles.md). The [te47 forked sprays](docs/engineering/conifer-sprays.md) use the same Norwegian data and textures. The [te48 secondary shoots](docs/engineering/secondary-needles.md) reuse the existing Poly Haven fir colour and mask crops on new scan-fitted branch geometry. The [te49 primary boughs](docs/engineering/primary-boughs.md) use these same two photographic crops and the same underlying Norwegian tree returns.

### ENLB botanical tree geometry and crown projections (historical te39)

[Fir Tree 01](https://polyhaven.com/a/fir_tree_01) and [Pine Tree 01](https://polyhaven.com/a/pine_tree_01) by Rob Tuytel (photography) and Rico Cilliers (modeling), and [Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers, [Poly Haven CC0 1.0](https://polyhaven.com/license). The three fir, three pine and one broadleaf meshes supply foliage spatial distributions and trunk centerlines. The model-derived files in public/vegetation are botanical-models.bin, botanical-crowns.bin, botanical-cinematic-crowns.bin and botanical-cinematic-depth.bin. The projections use the previously credited twig and leaf textures. Original shrub and understory atlas cells are retained.

[scripts/botanical-source.mjs](scripts/botanical-source.mjs) pins the source glTF and binary file URLs and checksums and saves a local provenance manifest. In the historical te39 checkout use `node scripts/botanical-source.mjs --download` then `node scripts/bake-botanical.mjs` with FFmpeg and the existing ENLB textures. Raw sources stay in ignored tmp/botanical. The original forms are proxies for Scandinavian trees. No geolocated individual species survey is implied.

### M8 Bjorli local evaluation

- Height source remains the existing [Kartverket NHM DTM1 grid](public/terrain/bjorli-dtm1-source.md), © Kartverket. [Terrain products](https://www.kartverket.no/en/api-and-data/terrengdata) · [terms](https://www.kartverket.no/api-og-data/vilkar-for-bruk). The near mesh resamples the local bare-earth grid. No new height dataset ships here.
- Local imagery trial uses © Kartverket, Høydedata, Bilde Gudbrandsdal del1 2025, project 6463, HX-14407, Hexagon AS. [Project index](https://hoydedata.no/COPC_vol2/6463/75c64f6a-3cf1-4c17-9096-71f29faeee81/vpc/Bilde%20Gudbrandsdal%20del1%202025.vpc). [Offline conversion](scripts/m8-enlb-rgb.py) reprojects photo-matched point colours from EPSG:25832, selects the highest coloured sample per cell and fills isolated gaps. The raster is locally generated and separate from the official Norge i bilder product. Keep the raw inputs and derived raster out of distributed builds pending rights verification.
