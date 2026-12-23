# M35 · Norwegian summer woodland

Normal Bjorli flight and Explorer share the same vegetation layer over the [105 km regional pack](m26-validation.md). Append `&scenery35=0` to the game URL to compare the prior appearance with the forest refresh fix still active. Other airfields and the studio retain their previous settings.

## Appearance and limits

- SR16 stand data retains priority. Keep generated stem positions, measured stand heights, dominant conifer groups and cleared areas. The inventory describes stands, not individual tree coordinates. The existing WorldCover, water, airfield, building and road exclusions still apply.
- Where the inventory is absent, use more pine inland and more mixed broadleaf stands to the west and northwest. The summer forest edge falls by up to 315 m relative to the Bjorli ceiling. Existing grove patterns, slope and aspect vary this edge and the 200 m transition below it. The gradient and species probabilities are visual estimates. They cannot resolve every sheltered fjord or exposed ridge. The original 1,080 m ceiling still applies.
- Narrower spruce, spreading open-grown pine and broader mountain birch share the same crown dimensions across meshes, atlas views and projected shadows. Each grove uses deterministic shade variation with a revised foliage palette. No extra textures, per-frame shader operations, wind simulation, tree samples or new data downloads. The visual rules have no effect on flight dynamics or soaring land classes.

## Checks

Run `node --test tests/m35-forest.test.mjs tests/m35-region.test.mjs tests/vegetation-motion.test.mjs tests/m26-region.test.mjs`. The gradient sweep covers 360 bearings at 1 km intervals. Habitat tests use controlled elevations and inventory samples. The moving camera crosses a tile boundary during overlapping refreshes and checks individual visible stems and fade timestamps. M26 independently checks the real regional pack.

The regional test compares 486 forest tiles over six sample windows using the installed WorldCover, SR16 and nearest 10 m elevation posts. It omits dynamic exclusions and renderer LOD. Both versions accepted 62,179 placements from the same 248,832 candidate seeds. The sampled windows include Bjorli, Åndalsnes, Romsdalsfjord, inland valleys and a northern site about 102 km away.

Run `node scripts/m35-forest.mjs control` then `node scripts/m35-forest.mjs current` separately. The Vite test exposes the vegetation layer in the test page only. It pins both cameras at Bjorli, 300 m above the airfield reference, heading 300°, pitch −24°. The Explorer HUD can retain the interactive camera height during replay. It disables adaptive vegetation, waits for terrain and vegetation to settle, samples 240 animation frame intervals after warmup, then records 90 frames with three forced refreshes. Finally it replays a 180-frame, approximately 269 m track and checks for abrupt single-frame losses above 20 percent. Screenshots stay under ignored `tmp/m35/`. The submitted count includes LOD overlap. Short browser runs include scenery streaming and browser scheduling noise.

## Local verification

Apple M5 on AC power, lid open, Chrome 159.0.8154.108, WebGPU, 1100 × 700 CSS pixels, default scale. AS 33 Me inspection replay with fixed tree quality. The first fixed-delay run included streaming, with Explorer median frame intervals of 16.7 ms before and 33.3 ms after and changing baseline tree counts. The comparison below waits for both terrain and the vegetation queue to finish and runs M35 first. Values are measured animation frame intervals, not GPU execution times.

| Mode | Appearance | Median / p95 (ms) | Refresh work median / p95 (ms) | Largest single-frame drop during motion |
| --- | --- | --- | --- | --- |
| Explorer | Previous | 16.7 / 16.7 | 3.1 / 3.7 | 0.46% |
| Explorer | M35 | 16.7 / 16.7 | 3.1 / 3.7 | 0.42% |
| Cockpit | Previous | 16.7 / 16.7 | 3.1 / 3.7 | 0.45% |
| Cockpit | M35 | 16.7 / 16.8 | 3.1 / 3.7 | 0.44% |

Each settled view kept its submitted instance count throughout all three refreshes, 142,956 before and 142,692 after. The moving tracks check aggregate counts. The headless motion test separately verifies individual fade times. These short runs cannot rule out local detail transitions or guarantee performance during cold streaming, long flights or on other hardware.

## M35 complete · frozen baseline

The approved M35 appearance and settled results above are frozen in [the baseline manifest](../benchmarks/m35-forest.json). It records the original M35 run, before the verification repeat. No game settings or vegetation algorithms changed during the freeze. Local full-resolution captures are kept in ignored `tmp/m35/reference/`. The two compact image signatures and the six regional fingerprints work on checkouts without the PNGs. The comparison also checks the originals for accidental changes when present.

1. Run `node --test tests/m35-forest.test.mjs tests/m35-region.test.mjs tests/vegetation-motion.test.mjs`. The regional test checks the SHA-256 of each window's packed Float32 instance data in deterministic tile order on a little-endian host, including crown dimensions and shading.
2. Run `node scripts/m35-forest.mjs candidate` followed by `node scripts/m35-compare.mjs candidate`. Use the same hardware, settings and power state, with no other benchmarks running. Candidate runs write only to a separate local directory. The comparator reads the frozen manifest and exits unsuccessfully on a failed check.
3. Inspect the matched screenshots for unexpected changes along riverbanks, forest margins and hillsides. When imagery availability, lighting or machine load differs, investigate and repeat before attributing a failure to vegetation. Preserve the M35 reference for future comparisons.

The following review thresholds allow for normal capture variation. Each 50 × 50 pixel patch stores average RGB and horizontal plus vertical RGB differences per pixel. Across those four channels the mean absolute change must stay within 3 and p95 within 10. Settled instances must stay within 2% of reference and triangles within 3%. Allow at most 1% instance variation during fixed-view refreshes and 2% loss in one moving frame. Median frame time may rise by 10%, p95 by 20% and p95 refresh work by 15% before flagging review. These are regression alarms chosen for this comparison. They do not guarantee smoothness across the region.
