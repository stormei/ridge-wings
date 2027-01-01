# M8.3 and M8.4 · Regional ground materials and landscape relief

[Decision](adr/0027-regional-landscape.md) · [M8.1 and M8.2 control](m8-enlb.md) · [Performance gates](PERFORMANCE_BUDGET.md)

## What travels with the aircraft

The shared terrain shader uses the existing scanned grass, stone and colour samples to vary reflectance, roughness and normal response with slope, local relief, plant cover and estimated moisture. It operates on the ordinary aerial imagery path with ground detail enabled, including outside Norway. The effect attenuates across 550–1600 m of view distance and 0.44–1.55 m of pixel footprint. This leaves regional aerial colour in charge at cruising height. No new terrain texture samples or derivatives. There is additional per-fragment arithmetic.

The near grid uses local height curvature, slope and photographic cover to split exposed mineral faces. It preserves the seam guard and aircraft contact grid. Relief requires a covered near ring and a valid land-cover thumbnail. The physical roadside cut, gravel lip and outer bank require mapped margins. Cultivated relief requires mapped field classes. The current class provider is regional to Bjorli. Unknown cells do not receive speculative farm corrugations. Ordinary flat green areas outside mapped coverage receive the shared material response. The Norwegian road renderer also uses scanned gravel, wheel wear, broken shoulders and roughness on its existing network.

Forest assets, settings, placement logic and shaders were held fixed. Changed ground can still be visible through gaps. There is no new source imagery or elevation coverage.

## What needs local data

At ENLB the existing survey and M4 atlas control agricultural passes, gravel and the drainage corridor. M8.3 fades to the common shader over the outer 45 m of the square. Three paving runs, sealing joints and tyre wear are illustrative. Asphalt reuses the existing Poly Haven colour and normal pair at 3 m per repeat without enabling the older forest trial. See [attribution](../../ATTRIBUTION.md).

M8.4 bakes a new signed centimetre page from the same M2 height and mask inputs. The 1 km² sample changed 133,847 cells by more than 5 mm and 66,887 by more than 8 cm before quantization. The cut profile is centred about 29 m from the runway centreline, with a shoulder at 12.75 m. It leaves the inner ±9 m and the apron crossing clear. Width, drainage depth, headlands, erosion and mowing patterns are estimates. The photographed ground, mapped use and DTM constrain the model. No claim of surveyed ditch depths.

Use terrainM83=0 to disable the added terrain material response and M4 pavement. The shared relief is on by default when landforms are active. Use terrainM84=0 to disable it. With M2, terrainM84=1 additionally requests the local 816,202-byte page. Missing or invalid data falls back to M2, then the standard grid. The decoded page replaces the old 2,032,128-byte buffer. The additional byte per mapped near vertex costs about 325 KiB at 576 segments.

## Reproduction

Node 22.23.5, Vite production bundle. Stage public assets plus the existing private trial packs as in [M8](m8-enlb.md). Keep imagery and generated outputs local. Use a fresh label and build directory. On APFS the evaluation used copyPublicDir false and cloned public assets.

```bash
build=tmp/p1/te61
node scripts/m84-geometry.mjs guarded
cp tmp/m84/guarded/enlb-geometry-m84.bin "$build/terrain/te2/"
node scripts/te2-mesh-audit.mjs "$build/terrain/te2/enlb-geometry-m84.bin" --m8 --m84
node --test --test-concurrency=2 tests/{m8-elevation,m8-ortho,terrain-tile-loader,terrain-adaptive,ground-relief,terrain-grid,terrain-clipmap,terrain-flight,te2-geometry,te2-survey,te2-reference,te2-ground,te2-banks,te2-pack,as33-flight,as33me-flight,bjorli-pavement,m25-roads,m95-transport,bjorli-secondary,bjorli-yards,te4-ground,te3-ground,babylon-scenery-textures}.test.mjs tests/m83-{ground,pavement}.test.mjs tests/m84-*.test.mjs
flags="--terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6 --terrain-m8 --m8-ortho --terrain-m84"
node scripts/bjorli10-lowpass.mjs "$build" landscape-view runway --takram --runway-five $flags
node scripts/bjorli10-lowpass.mjs "$build" landscape-run runway --takram --runway-five --sustained $flags
node scripts/m140-validation.mjs "$build" landscape-live --native $flags
node scripts/bjorli10-lowpass.mjs "$build" landscape-grove forest --takram --sustained $flags
```

128 focused tests passed. The 576-segment offline audit measured 242,960 triangles at ENLB and 264,974 by the Rauma, up from 233,174 and 251,304. Worst adaptive error was below 6 cm. All 30,488 wet probes remained below water with unchanged aircraft contact. A synthetic 320-segment Node worker fixture took 9.69 vs 8.19 ms for a mixed field and road rebuild and 11.11 vs 9.84 ms on a mineral slope. These are rebuild medians over 32 iterations, separate from frame timing.

## Visual review

The first candidate (te60) made the cut grass too regular right up to the banks. The second (te61) varies row strength with growth and attenuates it at damp hollows, road margins and parcel boundaries. The local adjustment does not change the generic shader output.

Matched AS 33 Me images compare te59 to te61 at Bjorli, with high trees, volumetric cinematic clouds, 14:00 on 21 June and fair weather. The ENLB field was active on the worker and main thread. The near view used 576 segments and 243,854 triangles. The five-metre runway capture ended at 220,972 triangles. 266 of 362 imagery composites used local pixels alone. There were no reported browser errors. The surface shows tyre wear, narrow seams, graded shoulders and greater contrast between wet and cut grass. Fields still show regular rows in places. The drainage channel is clearer than its small change in the overhead view suggests. The geometry remains an approximation. The 500 and 1,500 m views depend mainly on existing imagery.

Molde and Schänis used ordinary terrain settings, te59 versus te60, with an in-memory change to enable the replay camera outside ENLB. Three poses per site, zero failed requests and browser errors. The first Schänis runway pair was excluded because the control was still missing two imagery levels. Distant buildings loaded at different times. The near ground views at 18 and 17 m above airfield datum showed better separation of dry and green patches, less dramatic than at ENLB. Mean absolute luma difference from the four adjacent pixels over x 128–1151 and y 530–747 rose from 4.07 to 4.47 in Molde and 4.14 to 4.55 in Schänis. The same metric for the ENLB field rose from 4.28 to 5.18, with a mean luma increase of 1.56 on an 8-bit scale. This measures local contrast only. Regional flight performance and full world coverage remain untested.

Ignored QA outputs are under tmp/m84qa. The 17-view slider is compare61.html, and the separately recorded pass is view61/pass.webm. The local QA scripts isolate output paths from other milestones.

## Uninterrupted flight measurements

16 GB MacBook Air Mac17,4, Apple M5 with 10 GPU cores, macOS 26.6.2. Lid open on AC. Chrome 159.0.8154.113, native WebGPU Metal, 1280 × 800 at DPR 1. Timing excludes visual capture runs. At least 65 seconds of cooling between tests.

| Run | Seconds | FPS | P99 ms | Maximum ms | Over 25 ms | Worst 10 s FPS | Thermal | Gate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| runway61 | 80 | 59.840 | 16.8 | 33.4 | 13 | 59.4 | nominal → fair | Pass |
| live61 | 63 | 59.812 | 16.8 | 50.1 | 9 | 59.4 | fair → fair | Maximum missed |
| forest61 | 80 | 60.002 | 16.8 | 16.8 | 0 | 60 | nominal → fair | Pass |
| live61repeat | 63 | 59.685 | 16.8 | 66.6 | 16 | 59.2 | nominal → fair | Maximum missed |

Both 2.324 km live tests missed the maximum only. The first peaked at 6.766 s. The repeat began after 77 seconds of cooling and peaked at the camera change at 21.0326 s. Three nearby intervals around 6.766 s also reached 33.3 ms. The te59 control missed the same maximum gate in both live attempts. The runway missed more refreshes than te59 (13 intervals above 25 ms versus six), including 33.3 ms near 28.649 s. Investigate camera transitions and the earlier repeatable stall with separate CPU and GPU tracing before promotion. Timing alone cannot assign the cause to terrain. No one-hour endurance run, other GPU measurements or MSFS 2024 parity verification.
