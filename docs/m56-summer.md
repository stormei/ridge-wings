# M56 · Norwegian summer vegetation

Append `&scenery56=1` to enable summer vegetation in Explorer and flight with the M55 detail path active. M55 remains the default pending more consistent frame pacing. Flight physics and frozen reference files are unchanged.

* The nearest foliage uses three deterministic variants of the M55 masks. Template offsets and the instance seed select the variant and mirror direction independently of camera motion. A fourth tile provides longitudinal conifer fissures, relief, birch lenticels and grain. The 512 × 512 RGBA atlas replaces the 256 × 256 M55 mask in the same texture slot. The additional uncompressed memory including mipmaps is about 1 MiB. Regenerate with `node scripts/m56-summer.mjs`.
* The short meadow stream uses its existing 12–23 m fade and 30 m altitude gate. Outside Cinematic atmosphere, the stream uses a smaller candidate prefix and three compact knots per tuft. The short sedge fans use the existing leaf mask sample. Per-tuft triangles do not increase. More tufts can be visible near the ground. The ecological placement is inferred from land cover, slope and the same clump field as heather. Water, building, road, runway and altitude checks precede placement. Ground photography is not a source of placement data.
* The supplied 2048 × 1536 summer photograph shows olive heath in the foreground and much cooler woods across the fjord. In the middle brightness quintile, a mixed heath patch at x 880–1160 and y 1100–1210 measured approximately RGB (78,80,54). The distant woods at x 1200–1480 and y 1010–1090 measured (63,83,90). The sunlit Eikesdal reference canopy at x 1030–1140 and y 724–827 measured (67,80,59). These are displayed colour samples of mixed subjects, affected by illumination, haze and camera processing. They inform relative hue and brightness only. The shared palette keeps spruce cool, pine darker than birch and heath more olive than leafy crowns. Perfect colour reproduction cannot be verified from those pictures.

## Verification

Run `node --test tests/m56-*.test.mjs tests/m55-*.test.mjs tests/m54-*.test.mjs tests/m53-rock-plants.test.mjs`. Run `node scripts/m36-route.mjs --m56=control --timing` and `node scripts/m36-route.mjs --m56=final --timing` sequentially with the archived M42 track available locally. Reports go to separate directories under ignored `tmp/m56/`. The cockpit replay advances one recorded second per frame. It exercises terrain and weather rendering, without re-running the flight dynamics.

The later 1471 × 984 Eikesdalen photograph is the primary local colour reference. The table gives approximate channel medians within the middle fifth of pixels sorted by summed brightness. Coordinates are pixel rectangles from the top left, end exclusive.

| Subject | x | y | R, G, B |
| --- | --- | --- | --- |
| Sunlit foreground leaves | 1350–1460 | 835–960 | 153, 161, 64 |
| Sunlit near slope | 248–335 | 597–660 | 93, 101, 60 |
| Shaded near slope | 18–120 | 641–740 | 46, 57, 35 |
| Opposite forest | 945–1135 | 624–738 | 55, 78, 74 |
| Distant woods | 522–565 | 492–529 | 93, 121, 121 |

The photo shows the brightest yellows on sunlit leaves, so the close leaf tint follows direct beam visibility and position along the shoot. Terrain shadow, cloud attenuation and daylight affect the response. The blue cast in the distant woods is left to atmospheric scattering. These samples are not a colour chart or measured plant reflectance.

Standard atmosphere uses three arched sedge panels (12 triangles per tuft). Cinematic atmosphere retains the separate bent leaders. Both use the same texture and seeded placement. The Standard review with Cinematic clouds is a separate setting from Cinematic atmosphere.

## Local results

Chrome 159.0.8154.113, Apple M5 WebGPU, 1440 × 900, Standard atmosphere and Cinematic clouds. The final Bjorli–Molde replay covered 80.305 km, 2,396 poses, 160 weather updates and seven terrain levels in each version. Neither run reported rendering errors or terrain request failures. The LX9070 showed POSITION LOST in replay, so this check cannot establish navigation or live flight behaviour.

| Run | Median ms | p95 ms | p99 ms | Peak ms | Frames over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| M55 | 16.7 | 33.4 | 49.9 | 83.4 | 28 |
| M56 | 16.7 | 33.4 | 50.1 | 100.0 | 57 |

An eight-second real-time replay window around pose 92 (`--window=92`) had zero frames above 40 ms for M55 and one for M56. Timing varied across runs. The cause of the longer frames remains unresolved. A separate 46 m moving Explorer check in Eikesdal starting at 6 m AGL measured 16.7 ms median, 16.7 ms p95 and 16.8 ms peak across 209 intervals in each version.

Six matched views included woodland and rocky heath at 2 m. In the Rånåvegen woodland crop (x 300–560, y 420–515), the middle brightness quintile shifted from RGB (82,86,61) to (75,81,55). This documents the direction of the change across identical views. The Eikesdalen photo has different lighting and framing. Bark remains subtle, individual foliage panels can still be seen at 2 m and some gaps remain in the ground cover.

365 Node tests passed and `npm run build` succeeded. All 25 frozen file checksums matched.
