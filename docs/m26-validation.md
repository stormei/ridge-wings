# M26 · Regional forest, inland water and fjords

Bjorli flights and Terrain Explorer share the M26 layers in the normal regional scenery configuration. The radius is 105 km in the simulator's fixed east/south frame. Explorer adds **Vinjefjorden · E39**, **Gudbrandsdalslågen**, **Forest lake · north**, **Alpine tarn · east** and shortcuts to the existing Romsdalsfjord, Eikesdal and Rapids views. Use `scenery26=0` on a Bjorli URL for the previous forest, inland water and coastal rendering. Disabling the M18 regional coast or earlier prerequisites also disables M26. Molde departures keep the previous coastline.

## Forest

The [SR16R exporter](../scripts/m26-forest.py) uses the [original species and density model](sr16.md). Native 16 m cells from four NIBIO county archives are split into 137 squares of 1,280 × 1,280 cells covering the disk and a margin. The 143,962,913 compressed raster bytes contain 56,221,224 observed forest or clearing records across the full pack. The index and per-tile verification files are separate. See [attribution](../ATTRIBUTION.md).

The original departure inventory retains priority. A moving 3 × 3 window uses the existing two-request geographic scheduler. It can briefly retain outgoing tiles during handover, with an 18-tile cap. The central transform selects the window. Each sample uses its tile's own projection. A completed batch invalidates old placement once. At altitude, the generator starts with a sparse sample of up to 96 visible cells before extending their existing seed sequences. This fills approaching slopes during flight. Missing inventory retains the [WorldCover habitat fallback](m14-cover.md). Treeline, slope, water, roads, runway and building exclusions still apply. Individual tree positions and the mix within a stand are inferred.

## Water

The [coast exporter](../scripts/m26-coast.py) uses oriented OpenStreetMap coastlines from the M25 Norway extract. It integrates fractional crossings at four subrows and generates a 2560 × 2048 overview and 293 mixed tiles at 2048 × 2048 plus one-pixel gutters. Uniform tiles use the overview. The 34 × 28 grid covers 5.11–10.55° E and 61.15–63.39° N. Terrain, vegetation, estuary detection and the existing wind-driven marine renderer share this mask. The original atlas and nine moving detail slots are reused. The expanded bounds also reach the terrain worker.

The existing [NVE pack](m14-data.md) extends beyond 105 km. The [M26 estimator](../scripts/m26-lakes.py) refines 2,051 missing lake levels using the median of at least three 10 m terrain samples five metres or more inside each polygon, avoiding islands. The water worker uses that value for the mesh, shoreline and vegetation mask. Recorded NVE elevations, including zero, take priority. A missing estimate file falls back to the previous values.

Up to 96 ELVIS reaches within 6 km use actual segment proximity weighted toward broader channels. Narrow inferred strips tighten over steep drops. River surfaces at least 12 m wide are sampled across their width after cuts for lakes and estuaries. They fade over high gravel and steep banks. Local Rauma detail retains priority. Channel width, optical depth, forest composition and water height can differ from the photography. Broad channels may show a darker current along the inferred centreline. The appearance is seasonal and approximate. No bathymetry, water collision, contact elevation, atmospheric relief or flight parameters were added or changed.

## Reproduction

Use the M25 Norway PBF in `tmp/m23/norway.osm.pbf`, the M25 alpine PNGs and the existing M14 hydrography. Use osmium and the terrain environment described in `scripts/requirements-terrain.txt`. Keep raw data, caches, local dependencies and captures in ignored storage. Use fresh cache and output directories when changing source snapshots.

```sh
python3 scripts/m26-coast.py
python3 scripts/m26-forest.py
python3 scripts/m26-lakes.py
python3 scripts/m26-shores.py
node --test tests/m26-region.test.mjs tests/gameplay-coast-mask.test.mjs tests/vegetation-sr16.test.mjs
npm run test:foundation -- --webgpu
# With npm run dev running separately
node scripts/m26-verify.mjs
```

The coast audit matched 1,842 adjoining tile borders and checked sea and land controls. All 137 forest payloads passed digest checks, with 1,575 source controls and a 360-bearing coverage audit at kilometre intervals. NumPy warned during matrix multiplication in the projection check. A separate scalar comparison against PROJ at 41 × 41 locations per tile produced finite results on both axes with a maximum difference of 0.000026 m. This is numerical agreement of the coordinate transforms. The source forest estimates have much larger uncertainties.

## Browser observations

Chrome 159.0.8154.108 on Apple M5, WebGPU, 1280 × 800 at device scale 1. The Explorer inspection visited Vinjefjorden at 102.4 km, Gudbrandsdalslågen at 86.0 km, a forest lake at 94.6 km, an alpine tarn at 69.4 km and Bjorli. The forest window loaded 48 tiles, evicted 39 and retained nine. At the fjord, nine coast detail tiles loaded and the previously visible photographic bridge strip was covered by water. No forest or hydro tile failures were reported.

The first Gudbrandsdalslågen capture showed a jagged bank. A repeat after the cross-section change showed a continuous edge and exposed gravel bars. The first moving flight also showed a delay in hillside placement despite a loaded inventory. A repeat after prioritising visible cells showed 17,235 submitted vegetation instances, nine forest tiles and 96 selected reaches. The separate unpaused AS 33 Me run used a planned 2,300 ft AGL drop at (67,330, 53,500) m. These are short inspections and resident counts. They do not establish sustained frame rates or uninterrupted coverage along every route.

The full foundation run passed 511 tests (300 simulator, 161 Babylon, 42 water and eight LS8), with zero skipped, plus the water type check, fresh production build and Bjorli WebGPU flight smoke test. The additional focused suites passed 88 tests with zero skips, including overlapping coverage.
