# Norwegian forest at ENLB · te41

Historical measurements. For default activation and current shape changes see [the simulator-wide forest](global-forest.md).

[Decision](adr/0015-enlb-norway.md) · [Previous build](enlb-botanical.md) · [Source and license](../../ATTRIBUTION.md)

## Source and model limits

Four Norway spruce, four Scots pine and four birch from NIBIO plots in southeastern Norway supply the M6 Bjorli tree shapes. These are representative specimens. The geography, spacing and target sizes still come from the simulator. The extractor checks the plot, individual ID, treeSP code and height. Codes 1, 2 and 3 were interpreted as spruce, pine and birch respectively. Comparison with [FOR-species20K](https://zenodo.org/records/13255198) development metadata by height supports the grouping but heights can coincide and plot 2 tree 3 lacks a match. Do not treat every birch as independently verified silver birch. Mountain birch and generic deciduous slots use reshaped birch proxies.

Class 4 stem sections provide a median centreline with interpolation across gaps. Class 5 crown returns are thinned to 8 cm voxels, trimmed and sampled up to 12,288 points. Near foliage sprays and simplified middle geometry follow these distributions. Standard and cinematic projections come from the near meshes. Branch textures and individual leaves are approximations. No aircraft, contact elevation or forest placement changes.

## Verification

Use Python 3.13 with NumPy and laspy, Node 22 and FFmpeg. Raw ranges and masters stay in ignored tmp/no40. The download flag is only needed for missing inputs. The hashes pin the original archive ranges. Keep a separate te39 preview and use the same local terrain packs in both previews.

```bash
python3.13 scripts/norwegian-trees.py --download
node scripts/bake-botanical.mjs
node scripts/bake-botanical.mjs --check
node scripts/forest-overdraw.mjs tmp/p1/te39 --fixed public
node --test --test-concurrency=3 tests/{te[23456]-*,vegetation-*,bjorli-forest,m126-forest,m131-forest-output,tree-survey,as33-flight,as33me-flight}.test.mjs $(rg -l 'createFlightFrameBudget|lake-mirror.js' tests --glob '*.mjs')
build=tmp/p1/te41
flags=( --terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --botanical )
node scripts/bjorli10-lowpass.mjs "$build" te41forest forest --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te41grove forest --sustained --takram "${flags[@]}"
node scripts/bjorli10-lowpass.mjs "$build" te41run runway --sustained --takram "${flags[@]}"
node scripts/forest-review.mjs te39forest te41forest
```

## Coverage

Across 160 offline views per level, projected fragments per covered pixel fell from 16.520 to 14.242 near and 3.534 to 3.291 in the middle. Near cutout rejection fell from 64.16% to 57.76%. The new crowns also cover fewer pixels. Mean near triangles stayed at 2,296 and middle triangles rose from 86 to 99.6. These are raster estimates with different silhouettes. In isolation on the earlier shapes, card trimming saved about 21.5% of conifer and 14.3% of broadleaf card area. Coarsest broadleaf mips can differ at subpixel scale. The low-angle fixture skipped 4,588 of 8,000 secondary lookups with identical coverage. None of these is a hardware fragment counter.

## Production preview

The Vite build used a separate output folder, a clone of public and the existing ENLB field1 terrain binaries under terrain/te2. The deterministic rebake and all 241 focused tests passed. Chrome 159.0.8154.113 used Apple Metal 3 WebGPU, native 1280 × 800, on a 16 GiB M5 MacBook Air with the lid open on AC. Node 22.23.5, Darwin 25.6.0. Each timed run used four uninterrupted 20 s legs without recording. The grove is a scripted camera 5 m above DTM10 along 96 m, with the flight model paused. The runway dips to 5 m. The separate recorded grove pass showed more open conifer tops and visible lateral branches. Some pale birch crowns still read as solid masses and the lower branches can be sparse.

| Build and route | Mean fps | Slowest 10 s fps | p99 ms | Max ms | Frames >25 ms |
|---|---:|---:|---:|---:|---:|
| te39 grove | 56.22 | 50.9 | 33.4 | 66.6 | 292 / 4499 |
| te39 runway | 53.62 | 51.1 | 50 | 83.3 | 432 / 4290 |
| te41 grove | 59.90 | 59.4 | 16.8 | 66.6 | 5 / 4793 |
| te41 runway | 55.19 | 50.7 | 49.9 | 83.4 | 326 / 4416 |
| te41 grove repeat | 58.70 | 55.5 | 33.3 | 66.6 | 99 / 4697 |

For the repeat use te41repeat in place of te41grove. All three te41 runs reported fair thermal state at both endpoints, zero browser errors and all four botanical levels active. The first grove test missed only the maximum frame limit. The repeat and runway also missed the 59.5 fps mean, 58 fps rolling floor, 17.5 ms p99 and 0.5% long-frame limits. Do not promote this build on the strength of the best run. Profile the far levels separately before attributing the remaining stalls to foliage. The final runway sample had 111,889 trees in the last two levels compared with 61,140 in the first grove sample. We verified five matched image pairs and both video decoders in Chrome.
