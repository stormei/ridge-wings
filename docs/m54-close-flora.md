# M54 · Close vegetation at Eikesdal

The Eikesdal image guides the contrast between dark, low scrub and sunlit leaf tips. The distribution and height of plants remain the procedural M53 estimates. The image is not used as a texture.

Select **Eikesdal · heath** for the ground-level view. Use **Rånåvegen bridge** for woodland. The streamed Bjorli forest uses M54 on nearby meshes in Explorer and flight. Append `&scenery54=0` before loading to recover M53. Disabling M53 also disables M54. The separate experimental valley lighting still needs `&scenery53=1`.

- Heather uses four arching stems and four secondary shoots, keeping 24 triangles per clump. Shrubs vary the height of each fork and the tilt of opposing sprays. Staggered spruce boughs, hanging birch shoots and upward pine tips give the close trees different silhouettes.
- The two-channel needle and broadleaf mask leaves more space between twigs. Close meshes use a fractional mip bias to keep the gaps visible. Both profiles bind a single 256 × 256 RG mask with automatic mipmaps. The renderer keeps the existing alpha test and shared instancing batches.
- The change leaves height sampling, slope masks, habitat, streaming budgets, middle-distance crowns, far atlases, weather and flight dynamics alone. Leaf sprays are textured surfaces. They can still look thin edge-on or flicker at subpixel scale.

## Reproduction

`node scripts/m54-sprays.mjs` regenerates only the M54 texture. Run `node --test tests/m54-*.test.mjs tests/m53-*.test.mjs tests/m35-*.test.mjs tests/*veget*.test.mjs`. The checks compare the packed assets, filtered coverage, mesh sizes, finite positions and normals, and unchanged intermediate meshes. Build with `npm run build -- --outDir tmp/m54/build`.

The recorded M42 Bjorli–Molde flight and weather are required under `tmp/m42/finish/route-06-11-2300/`. Run `node scripts/m36-route.mjs --m54=control --timing` and `node scripts/m36-route.mjs --m54=final --timing` sequentially. Both use full cliff geometry. The reports go into separate directories under ignored `tmp/m54/`. One browser frame advances one second of recorded flight. The replay exercises the cockpit renderer and terrain streaming with archived weather. It does not measure real-time piloting.

## Initial M54 verification

On Apple M5, Chrome 159.0.8154.113 with WebGPU at 1440 × 900, Explorer followed a 46 m pass at Eikesdal starting 6 m above ground. Across 209 intervals, M53 and M54 both measured 33.3 ms median and 50 ms p95. The last frame reported 50,370 submitted plants in M53 and 43,172 in M54. Streaming completion differed, limiting the comparison. Both runs fetched their intended mask and rendered the Rånåvegen woodland at 16 m above ground. Moving the semicolon onto the end of the river shader expression fixed a Babylon compilation error seen during that check. The rapids calculation is unchanged.

The cinematic cockpit replay used 720 × 450 clouds. M54 completed 80.305 km across 2,396 frames with 160 weather updates, seven terrain levels throughout, zero failed terrain requests and no reported browser or shader errors. Most of the flight is high above the close meshes. The LX9070 showed POSITION LOST in the Molde inspection capture. This test covers rendering, without live navigation verification.

Node 22.23.5 passed 355 focused tests covering vegetation, rendering, weather, terrain and water, including the standalone terminator regression in tests/m16-rapids.test.mjs. The Vite production build passed. All 25 files in the local M51 checksum manifest matched, including the frozen M27 and M35 references.

The repeat runs for M53 and M54 each measured 16.7 ms median, 33.4 ms p95, 50 ms p99 and 116.7 ms maximum. Frames over 40 ms rose from 38 to 68. Initial runs varied considerably (M53 50/100.1 ms median/p95, M54 16.7/49.9 ms). Other simulator tabs were not isolated. The repeat percentile match does not establish identical frame pacing or a speedup.

## Close vegetation refinement

The Eikesdal reference shows low, spreading vegetation on rocky ground and directional lighting through tree crowns. Near branches now stagger the side shoots along each bough and rotate them into different planes. Leaf bases receive less light, and tips have a warmer tint. Backlit broad leaves transmit more direct sunlight than needles, with the existing sun, cloud and terrain attenuation. This is a shading approximation. The shader uses the existing leaf sample and adds no new texture fetches.

Each shrub reuses four inner fans as low shoots. Heather has eight separate root points across a wider mat, each seated on the local slope. Density increases within clumps only. The number of planted instances and the habitat exclusions stay the same. The mesh tests check the distribution of root points as well as the 98 and 24 triangle budgets. The original M54 checks and the refinement measurements are separate. The standard control switch above returns to M53.

The completion comparison used saved initial M54 source files in a local Vite transform, with the M54 mask active in both profiles. At 1440 × 900 on the same Mac and Chrome WebGPU setup, the 209 Eikesdal intervals measured 33.3 ms median, 50 ms p95 and 50.1 ms peak in both passes. The final frame had 39,731 submitted plants before and 39,596 after. Captures at the Rånåvegen bridge show more gaps between tree branches. The wider mats still show thin edges at grazing angles.

The accelerated 80.305 km Bjorli–Molde cockpit replay completed twice with 2,396 poses, 160 weather updates, all seven terrain levels and zero reported shader, browser or terrain request failures. Initial M54 measured 66.6 ms median and 116.6 ms p95, with 1,932 intervals over 40 ms. The refinement measured 50 ms median and 83.4 ms p95, with 1,911 intervals over 40 ms and a 299.9 ms peak. High and variable system load prevents an isolated performance conclusion. No new live flight was performed. The production build and 356 focused tests passed. All 25 recorded reference checksums matched.
