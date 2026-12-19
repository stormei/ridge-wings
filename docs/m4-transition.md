# M4 terrain transition diagnosis

## Rapid return to Bjorli

The straight boundary across the hillside and trees at the end of the accelerated return is tied to the AS 33 Me pane composite. In a temporary archived M3 bundle only, we suppressed the pane submissions to the final composite, then restored them at the same stationary cockpit pose. The line disappeared with the panes off and returned with them on. This localizes the artifact to the glass rendering path. Its exact material, mesh or shading cause remains unresolved. The aircraft freeze keeps this pass unchanged in production.

The [isolation runner](../scripts/m4-transition-isolate.mjs) packages this diagnostic. It replays one round trip using the pinned M3 route and build recipe, leaving glass.png and bare.png under a new ignored tmp/regional-* directory. Real imagery requires network access. The instrumented bundle exists only under tmp and is removed after the run. The original paired captures are in tmp/regional-mq1gHv. Apple M5, 16 GiB, Chrome 159.0.8154.108 WebGPU, standard 1280 × 720, 21 June at 14:00, soaring preset, high trees and low clouds. Concurrent work makes these timings unsuitable for performance comparisons.

The independent [edge probe](../scripts/m4-verify-edge.mjs) measured mean luma at x = 650 minus x = 649, y = 150 through 230 inclusive, on a 0–255 scale.

| Capture | M0 | M1 | M2 | M3 | Paired glass | Paired bare |
|---|---:|---:|---:|---:|---:|---:|
| Mean step | 9.59 | 9.55 | 9.59 | 8.72 | 9.67 | 1.90 |

The controls were 400 ms apart and differ slightly in weather or temporal history. The earlier M0–M3 captures are normal glass-on views. None establish the absence of cracks elsewhere.

## Parent coverage during a photo fade

A separate problem arose when a visible parent was still centred on the previous camera position. Selecting the first coarser level could leave part of an arriving ring without parent imagery, immediately exposing full child detail there. The existing sampler avoided out-of-range reads, producing a hard change of blend weight at the parent edge.

The [transition controller](../src/scenery/terrain/terrain-transition.js) now maximizes overlap, preferring the highest available resolution for equal coverage and the preview source z16 on tied preview replacements. It reevaluates on publication of new selected-parent bounds during the 360 ms fade. If the parent is hidden or all candidates are disjoint the fade ends. The [terrain shader](../src/rendering/babylon/flight-shaders.js) brings the child to full weight within the existing feather width at a partial parent's limits. Heights, mesh stitching, depth writes and flight contact are unchanged. Switching between different photographs can still change color mid-fade.

The independent [comparison](../scripts/m4-verify.mjs) uses a 100 m square child, a z17 parent covering only one quadrant and a z16 parent covering the whole child. One case starts with incomplete coverage. Another moves z17 halfway through the fade. At M0–M3 the selected parent missed 7,500 of 10,000 one-metre cell centres in both cases. At M4 it missed zero and the moving case preserved its half-time blend. This measures parent coverage on synthetic bounds. It cannot quantify perceived smoothness under all stream timings.

## Commands

```sh
node --test tests/m4-transition* tests/terrain-*.mjs tests/m3-visual* tests/babylon*.test.mjs
node scripts/m4-verify.mjs
node scripts/m4-transition-isolate.mjs
node scripts/m4-verify-edge.mjs tmp/regional-mq1gHv/{glass,bare}.png tmp/regional-{lclsZw,P4Yzd2,99ZbEm,P1D5Ej}/2-1.png
```

Replace the first pair with the newly printed directory when repeating the probe. The focused test selection passed 230 checks.
