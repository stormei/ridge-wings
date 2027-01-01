# M8 · Bjorli imagery and terrain mesh

[Decision](adr/0026-enlb-imagery-mesh.md) · [M7 control](m7-contact-return.md) · [Source register](../../ATTRIBUTION.md) · [Standards](RENDERING_STANDARDS.md)

## Data and scope

The [Kartverket orthophoto service](https://www.kartverket.no/til-lands/flyfoto) requires appropriate access. No licensed official project export was available here. The local trial uses 16 COPC point files from the public index of Kartverket Bilde Gudbrandsdal del1 2025, project 6463. This is a vertical projection of RGB samples from photo matching. It does not establish the original camera's ground resolution or provide a true bare-earth orthophoto. The acquisition day is unverified. No new data is included in source control.

The 4000 × 4000 mosaic covers ±500 m around ENLB at 62.235° N, 8.245278° E. East uses 111320 × cos(latitude) metres per degree, south uses −111320. Measured RGB filled 15,999,876 of 16 million cells from 29,807,178 coloured points. The other 124 cells had at least four valid adjacent samples. The 25 cm spacing is the offline cell pitch. XYZ level 18 samples about 28 cm per pixel here and coarser levels sample less detail. The local archive includes input digests in ortho.json. The initial RGBA image SHA-256 is f92c1002b4b732f8d486b9205592e0a46c2f4391bda7bed43ea04d2b9e5e61f2.

The [existing 2 km DTM1 patch](../../public/terrain/bjorli-dtm1-source.md) supplies elevation with 0.1 m encoding. No height from project 6463 reaches contact or atmospheric relief. When the projected footprint warrants it the new near mesh samples at approximately 0.99 m instead of 1.27 m inside the M2 area. Outside the M2 square it can refine beyond the previous 320-segment base inside the survey core. Other regions and the forest renderer are unchanged.

## Reproduction

Use Node 22.23.5 and the same local M2 and material packs as [te56](m7-contact-return.md). This worktree used Vite's production build API with copyPublicDir disabled and an APFS clone of public in a new ignored output folder due to limited free space. No forest code, forest content, airframe or flight-model parameters were edited.

Place the public 6463.vpc index and its 16 overlapping COPC files together in tmp/m8survey. The rasterizer selects project bounds in EPSG:25832 around the airfield within ±512 m to include grid convergence. Use Python 3.13 with laspy, lazrs, NumPy, pyproj and Pillow. The script reads existing inputs offline.

```sh
build=tmp/p1/te59
python3.13 scripts/m8-enlb-rgb.py tmp/m8survey "$build/terrain/m8"
node scripts/te2-mesh-audit.mjs tmp/te2m2/field1/enlb-geometry-v1.bin --m8
node --test --test-concurrency=2 tests/{m8-elevation,m8-ortho,terrain-tile-loader,terrain-adaptive,ground-relief,terrain-grid,terrain-clipmap,terrain-flight,te2-geometry,te2-survey,te2-reference,te2-ground,te2-banks,te2-pack,as33-flight,as33me-flight}.test.mjs
flags="--terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --terrain-m8 --m8-ortho"
node scripts/bjorli10-lowpass.mjs "$build" enlb-view runway --takram --runway-five $flags
node scripts/bjorli10-lowpass.mjs "$build" enlb-run runway --takram --runway-five --sustained $flags
node scripts/m140-validation.mjs "$build" enlb-live --native $flags
node scripts/bjorli10-lowpass.mjs "$build" enlb-grove forest --takram --sustained $flags
```

Use unique labels for each run. Shell commands above assume Bash. The imagery switch calls the local loader and asserts it composited tiles during QA. The mesh switch can be exercised independently, including without the M2 displacement pack. To test an authorized orthophoto instead, use the same half-pixel convention and replace ortho.png and ortho.json together. Include source, licence, attribution, epoch, version 1, site ENLB, image name, stepM and boundsEastSouthM. Use alpha zero for unknown data.

## Geometry and images

At 105,625 DTM1 centres northwest of the M2 square, average absolute interpolation error relative to the source grid fell from 3.08 to 1.75 cm. This tests mesh reconstruction, not geodetic accuracy. The separate adaptive mesh audit retained all 30,488 submerged probes. At the airport fixture 179,450 triangles increased to 233,174. Rauma rose from 193,076 to 251,304. Worst deviation from the corresponding dense surface was under 6 cm.

The te57 five-metre runway inspection reported 350 tile composites, 64,000,000 bytes of source RGBA, 576 segments and 213,864 adaptive triangles at the sampled endpoint. The matched te56 endpoint had 448 segments and 175,524 triangles. The authored runway is visually similar. At 100 m changes are small along the grass and river. At 500 m the open field, track and roadside colours change most. The 1,500 m view points mostly outside the pack. No conclusion on wider coverage follows. Compare tmp/bjorli10/m8before56 and m8vis57 plus tmp/visual/m8tiers56 and m8tiers57, looking 340° at −45° from x=z=0 and 100, 500 or 1,500 m above ENLB datum. Captures and the slider in tmp/p1/m8-enlb.html are local evidence only.

## Elevation provenance

The [Geonorge laser project feature for project 73](https://wfs.geonorge.no/skwms1/wfs.hoyde-hoydedata-metadata-prosjekt?service=WFS&version=2.0.0&request=GetFeature&typeNames=metadata_prosjekt:Prosjektavgrensning&resourceID=Prosjektavgrensning.1926&count=1) covers the airfield centre. Nord-Gudbrandsdalen 2013 is flagged BEST_OPEN at the centre, with five points/m² and NN2000 heights. The last flight date in the project metadata is 10 September 2013. Its direct COPC path was null. Multiple survey footprints intersect the larger square. The national DTM1 raster export does not identify individual source returns, so the project footprint cannot establish cell-by-cell provenance or a single date for this raster.

## Frame delivery

The same native settings and acceptance gates as [M7](m7-contact-return.md) apply. MacBook Air M5, 16 GB, Chrome 159, Metal WebGPU, 1280 × 800, AC with lid open. Use separate visual and timing sessions. Timing replays alternate direction over 80 s with flight physics paused. Live covers 63 s with two camera cuts.

The initial te57 runway reached 59.865 fps with a 16.8 ms P99 and 59.6 fps worst ten seconds. One 66.6 ms interval started at 28.649 s. Live reached 59.749 fps with a 16.8 ms P99 and 59.2 fps worst ten seconds. The maximum was 50.1 ms at 0.767 and 21.032 s. Both missed the 50 ms maximum. Neither establishes a causal connection to terrain uploads. Original files remain under tmp/bjorli10/m8runway57 and tmp/m140/m8live57.

The first candidate always decoded the base even for interior coverage. For te58 the offline packer uses a truecolour PNG only for complete rasters. The worker checks the PNG signature, colour type and transparency chunks before serving opaque interior tiles without provider requests. This preserves all measured colours and leaves the 32 m blend and fallback path intact. The localOnly counter records avoided base requests.

The RGB raster SHA-256 is b4b2215e0cdd7150398ee7eadefdccb4fa3604b61faea1d28c9d5ac202eca01f. A pixel comparison against te57 confirmed identical RGB and all original alphas equal to 255. Forest 57 and 58 both passed at 60.002 fps and a maximum interval of 16.8 ms. On the 80 s runway te58 avoided 507 of 710 base requests, averaging 59.84 fps with P99 16.8 ms, maximum 50 ms, 12 intervals above 25 ms and a 59.4 fps worst ten seconds. At 28.63 s a 33.4 ms hitch remained. Live avoided 152 of 222 requests but missed two criteria at 59.574 fps with 22 of 3,754 intervals above 25 ms and a maximum of 66.8 ms. Local access saved requests but did not establish a pacing gain.

## Projection-aware candidate

Te59 keeps te58 imagery and selects the finer grid when AGL falls below 0.92 times the camera's vertical focal length in pixels. Leave the tier above 1.08 times that value. This approximates a metre per pixel looking down. It does not predict cliff occlusion or individual triangle error. The existing 448-segment M2 and 320-segment ordinary near tiers remain available above that range. Re-evaluate on a tier change even if the XYZ anchor has not moved. When M8 is enabled and departure work finished within its deadline, allow up to 450 ms for a remaining parent transition in the briefing.

The focused command passed 73 tests. The production build succeeded with the existing Vite chunk size warning. Full foundation and secondary hardware runs were not repeated. See the M7 report for two earlier failures outside these checks.

The final inspection is under tmp/bjorli10/m8vis59 and tmp/visual/m8tiers59/bjorli-airfield. Use tmp/p1/m8-final.html for matched views. In the runway inspection 249 of 340 composites used no base request. The final mesh used 213,864 triangles. The 100 and 500 m views used 576 segments and 220,832 triangles. At 1,500 m the grid returned to 448 segments and 170,574 triangles. No obvious cracks in these views. A seasonal colour difference across the road is visible at 500 m. Matching lighting across providers and a continuous climb or descent through the tier thresholds remain unverified.

### te59 timing results

| Label | FPS | P99 ms | Max ms | Over 25 ms | Worst 10 s FPS | Outcome |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| m8runway59 | 59.927 | 16.8 | 33.4 | 6 | 59.8 | Pass |
| m8forest59 | 60.003 | 16.8 | 16.8 | 0 | 60 | Pass |
| m8live59 | 59.780 | 16.8 | 66.6 | 11 | 59.2 | Missed maximum |
| m8live59repeat | 59.812 | 16.8 | 50.1 | 9 | 59.5 | Missed maximum |

All started nominal and ended fair with no reported browser errors. The two runway trouble spots at 13.066 and 28.649 s both measured 16.7 ms. Of 678 runway composites 490 skipped provider reads. Both live runs skipped 152 of 222. Forest replay is outside the survey square and counts include startup. Live took 10.96 and 10.26 seconds to ready. First live maximum occurred at 0.117 s with five resident rings. On repeat, startup peaked at 50.0 ms and the first camera cut at 21.0325 s reached 50.1 ms. Both miss the strict 50 ms ceiling. Investigate first-flight submissions and camera cuts independently of terrain before promotion. Sustained 60 fps in live flight, thermal endurance and MSFS 2024 parity are unproven.
