# Vegetation land cover

## Input and extent

The new source is [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), an annual land-cover classification from Sentinel-1 and Sentinel-2. The [AWS public archive](https://registry.opendata.aws/esa-worldcover-vito/) provides the native Map layer. The [product terms](https://esa-worldcover.org/en/data-access) allow copying, processing and redistribution under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Attribution and modifications](../ATTRIBUTION.md#ridgewings-vegetation-land-cover) accompany the tiles.

The [area definitions](../src/scenery/vegetation/worldcover.js) use west, south, east, north in EPSG:4326 degrees. The 14 tiles cover at least 12 km to each side of all 12 departure points and provide extra coverage along the Bjorli–Romsdalen–Åndalsnes–Molde film route. The Bjorli tile spans 7.98–8.58° E and 62.12–62.35° N with 7,200 columns and 2,760 rows. Its airfield origin is 62.235° N, 8.245278° E. The location’s own origin determines the horizontal transform, including the shared cinematic origin of 62.30° N, 8.10° E. The grid is two-dimensional and has no vertical datum.

The [tile records](../public/vegetation/worldcover/) contain source URLs, ETags, acquisition date, crop edges, grid dimensions, class histograms, licence and SHA-256 hashes. Each source block hash covers the concatenated compressed blocks in row-major order for that crop. The pixel hash covers the uncompressed one-byte class values immediately before packing. The file digest covers the distributed payload. Overlapping crops share the same native grid. Counts across files include those overlaps.

## Build and verification

Run from the project root with Node 22.12 or later on the Node 22 line. The generator uses the public HTTPS endpoint and writes only the requested tiles under `public/vegetation/worldcover/`. The test reads the assets locally.

```sh
node scripts/build-worldcover.mjs bjorli
node scripts/build-worldcover.mjs
node --test tests/worldcover.test.mjs
```

The generator requests the header and the necessary native COG block rows using byte ranges. It checks the expected v200 first image directory, raster type, scale, dimensions, tie point and compression. It pins each row request to the observed ETag. It crops the original 3° × 3° maps without interpolation, joins cross-map areas and rejects unknown class codes or missing source pixels. A change to the upstream GeoTIFF layout requires reviewing these checks. No GeoTIFF is served to the browser.

Each binary is a zlib stream of row-major packed palette indices. The first cell of each pair occupies the low four bits. The palette is 0 for no data, 10 for trees, 20 shrubs, 30 grassland, 40 cropland, 50 built-up, 60 bare or sparse vegetation, 70 snow or ice, 80 permanent water, 90 herbaceous wetland, 95 mangroves and 100 moss or lichen. The reader uses `DecompressionStream('deflate')`. The returned function takes east and south in metres and samples the containing cell. Longitude advances by `east / (111320 × cos(origin latitude))`. Latitude decreases by `south / 111320`. Each native pixel spans 1/12,000 degree per axis, about 4.32 m east–west by 9.28 m north–south in Bjorli’s simulator coordinates. These are grid spacings for the nominal 10 m product.

The 13 December 2026 extraction contains 207,273,600 class cells in 8,351,130 compressed bytes across 14 binary files. Bjorli uses 980,366 bytes on disk and 9,936,000 bytes of packed class data in memory. Its tree class accounts for 4,049,281 cells (20.4%). The film loads four tiles with 39,369,600 resident bytes. Ordinary departures load their local tile, with Åndalsnes also available from Molde. Outside the selected extracts or after a failed load the sampler returns 0 (unknown). The packaged WorldCover coverage does not extend across every possible cross-country flight.

## Geographic checks and limitations

The tests compare decoded classes against the source-window hashes for every tile. They exercise cell edges, axis signs, both packed nibbles, the Vågå seam at 9° E, the southern hemisphere at Omarama and the film origin. At Bjorli all 41 runway centreline samples spaced 20 m apart from −400 to +400 m returned class 50. Three checks within the mapped Lesjaskogsvatnet water polygon returned 80. A southwest woodland sample returned 10. The runway and lake checks use existing map-derived geometry. These are registration and data-integrity checks. Actual tree positions and species remain inferred. The airfield and forest can change after the 2021 observations. Mixed cells, narrow roads and small buildings can be missed. Local geometry and exclusion maps are essential.

The WorldCover package contains only ESA classification values. Elevation, airfield geometry and exclusions remain separate. The [Kartverket open-data terms](https://www.kartverket.no/api-og-data/vilkar-for-bruk) cover the existing open NHM elevations under CC BY 4.0. The [OpenStreetMap licence](https://www.openstreetmap.org/copyright) applies to the project's map-derived exclusions. The generator neither downloads aerial photographs nor makes an imagery-derived database. The visual sampler has no dependency on the atmospheric land classifier or JSBSim.

## Norwegian inventory assessment

The [Norwegian SR16 integration](sr16.md) adds a separate 16 m inventory for eligible woodland at seven departures and along the film route. It supplies dominant tree group, estimated height, crown cover, stems per hectare and evidence of harvest. The WorldCover extracts keep their original classes.

## OpenStreetMap exclusions

The [OSM-only tiles](../public/vegetation/osm/README.md) supplement WorldCover inside a 6 km square at each of Oppdal, Frya, Starmoen, Voss, Wasserkuppe, Aubenasson, Schänis, Sisteron, Omarama and Åndalsnes. Bjorli, Molde and Vågå already have their own map data. The new rasters retain separate attribution and are distributed in full under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep their metadata, credit and licence notice alongside deployed binary files. OpenStreetMap's [attribution guide](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines#Computer_games_and_simulations) covers credits in simulators.

```sh
node scripts/fetch-vegetation-osm.mjs
node scripts/build-vegetation-osm.mjs
node --test tests/worldcover.test.mjs tests/vegetation-osm.test.mjs
```

Both scripts accept a subset of the identifiers in [the location table](../src/scenery/vegetation/osm-exclusion.js), for example `ENOP ENRI`. The fetch step uses serial bounded Overpass queries against the [regional public service](https://ovp.dresel.systems/), with a 120 m buffer outside the output extent. Its OSM snapshots use Geofabrik data. The European data are from 11 December 2026 and the New Zealand data from 12 December. New requests retrieve the service's current snapshot and can change geometry. The JSON records preserve the original query, source timestamps, position, SHA-256 of the locally serialized input, processed feature counts and output digest. Raw responses stay in the ignored `tmp/vegetation-osm/` directory. Browser gameplay only reads the local binary files.

The offline rasterizer uses site-centred east/south metres, the same projection as the land-cover sampler above. It fills polygons including multipolygon holes by even–odd scan conversion and buffers segments and outlines. Building margins are 4 m. Runway and taxiway lines use at least 28 m and 10 m each side respectively. Road buffers depend on class and tagged width. A half-cell diagonal allowance protects features intersecting only part of a cell. These are visual clearances. Closed farm, commercial, industrial, water, glacier and bare-ground shapes receive an interior fill. An incomplete polygon can lose its interior on rows with an odd crossing count. Features without qualifying tags or vertices near the query box may be absent. Outside the crop, the mask contributes no veto. The simulator's geometric runway tests remain necessary even within the crop.

All ten 2 m masks together occupy 1,257,794 compressed bytes. Each decoded mask occupies 1,125,000 bytes. The builder checked 284,711 in-bounds OSM way vertices against the packed masks, including repeated nodes. Tests check payload hashes, all nine airfield origins, mapped site controls at Oppdal and a farmland polygon with a hole near Voss. These checks test alignment and encoding against the selected data. They cannot establish OSM completeness or agreement with newer photography.

The integrated placement check passes the two actual raster sources to the habitat generator over flat ground to isolate the effect of the masks. It generates 512 candidates per tile over 22 × 22 vegetation tiles per location, then resamples both maps at each accepted packed position. The 13 December run checked 829,723 tree and shrub positions across the ten masks with no OSM veto or non-woodland/non-shrub class at a planted point. This count describes the test workload, independent of visible tree counts or frame rates in flight.
