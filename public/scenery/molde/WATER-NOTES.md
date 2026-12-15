# Moldefjord showcase water

## Gameplay integration — 2026-09-21

Superseded for gameplay by the long-flight tiled masks in ../molde-longflight.
The original 8K mask below remains in use by the showcase. Regional coverage
is now 82 × 71 km, with streamed approximately 4 m detail around the aircraft.

Molde gameplay now loads this same 8192px mask, georeferenced to Årø's
gameplay origin. Terrain fragments over mapped sea are clipped at the
0.5 coverage contour; coastal terrain triangles are retained rather than
deleted by coarse elevation samples. The sea plane extends underneath land
so elevated DEM shoreline edges cannot expose sky cracks. Terrain depth
occludes the sea. Other locations and outside-mask areas retain their existing
shorelines. The cloud configuration is unchanged.

Coverage has NOT expanded beyond the bounds below. Wider Overpass downloads
failed (HTTP 406 / 504); neighbouring fjords outside these bounds are not yet
covered by this detailed mask. Raster resolution is not survey accuracy.

Coastline data © OpenStreetMap contributors, Open Database Licence (ODbL).
https://www.openstreetmap.org/copyright
https://opendatacommons.org/licenses/odbl/1-0/

The local water-mask.png is an 8192 × 8192 raster derived from 1,398 OSM
coastline ways (34,476 segments). Bounds: west 6.87, south 62.55,
east 7.53, north 62.81 degrees. White is water; black is land.
Pixel spacing is approximately 4.1 × 3.5 metres at Molde.
Runtime uploads one red channel (64 MiB) rather than four colour channels.
The complete source extract is supplied alongside it as coastline.json under
ODbL. Database timestamp: 2026-09-19T17:23:51Z.

Retrieved 2026-09-19 through https://maps.mail.ru/osm/tools/overpass/api/interpreter
using: [out:json][timeout:35];way["natural"="coastline"](62.53,6.85,62.83,7.55);out geom;

Reproduce with: python3 scripts/build-molde-water-mask.py public/scenery/molde/coastline.json
The builder rasterizes directed coastline segments with four vertical samples
and exact horizontal pixel coverage. Grey pixels encode shoreline coverage;
no inward erosion is applied. Runtime uses linear filtering. No remote
coastline request is needed during playback. This is mapped coastline, not
surveyed bathymetry; imagery dates and coarse terrain may still disagree.
If the local asset cannot load, the previous connected sea-level elevation
mask is retained as a fallback (Mapzen terrain attribution applies).

## Local terrain upgrade — 2026-09-20

`dtm.png`: © Kartverket, CC BY 4.0, https://www.kartverket.no/.
Terms: https://www.kartverket.no/api-og-data/vilkar-for-bruk
Source: https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer
Export endpoint: `/exportImage`, bbox `6.87,62.55,7.53,62.81`, bboxSR and
imageSR `4326`, size `4096,4096`, adjustAspectRatio `false`, format `tiff`,
pixelType `F32`, renderingRule `{"rasterFunction":"None"}`.
This is a resampled approximately 8.2 × 7.1 m grid, NOT a native 1 m export.
99.92% valid coverage; heights -0.5..1231.6 m. RG stores decimetres +1000;
65535 means missing data. Missing cells and outside coverage fall back to
Mapzen; a boundary blend prevents seams. Rebuild using `scripts/build-molde-dtm.py`.
The shoreline vectors are unchanged; finer rasterisation does not imply
greater survey accuracy or perfect alignment with imagery of another date.

Both Molde shots now prioritize the shared flight corridor for up to four
4096px imagery atlases at provider zoom 15, previously zoom 14 / 2048px.
This uses actual higher-zoom tiles, not image upscaling; native source detail
and availability remain provider-dependent. Existing imagery rights apply.

Rendering uses the scene's sky environment and directional sunlight via a
dielectric PBR material (IOR 1.333), with filtered, animated surface normals.
It also uses a 1024px planar scene-reflection capture while the Molde water is
visible, softly filtered and Fresnel-weighted. A separate reduced-resolution
Takram cloud pass uses the mirrored camera, shared weather/noise textures,
layer settings and sun direction, with its own temporal history. Reflected
terrain depth masks the cloud contribution. Refraction/bathymetry is not simulated.

Showcase-only surface: 24 irregular directional wave packets, 7 kt wind from
260 degrees, metre-based wavelengths and deep-water dispersion. Pixel-filtered
slope variance feeds microfacet roughness, preserving distant sun glitter.
Planar reflection replaces environment specular rather than adding a second
specular layer. This is an analytic aerial approximation, not an FFT ocean;
the plane itself remains flat. Gameplay water is unchanged.
