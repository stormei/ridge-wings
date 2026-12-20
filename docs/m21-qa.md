# M21 independent checks against M19 and M20

Run from the repository root with local commits `f27b6fc` and `979e38f`. The test glob uses Bash or Zsh brace expansion.

```sh
node --experimental-strip-types --test tests/{as33-flight,as33me-flight,babylon-cinematic-land,babylon-ridge-light,babylon-scenery-textures,bjorli-ground-material,terrain-physics,terrain-grid,terrain-morph,terrain-elevation-normals}.test.mjs tests/m{11,17,18,19,20,21}-*.test.mjs
node scripts/m21-verify.mjs
```

All 104 focused checks passed, including AS 33 Es and Me flight tests. The verifier checks the tracked AS 33 aircraft directories, JSBSim data, presets and terrain physics modules against each revision. It compares the generated standard ground functions and material body with the archived generators and their own dependencies. Disable M21 to compare with M20, and disable both M21 and M20 to compare with M19.

## Paused WebGPU comparisons

```sh
node scripts/m21-views.mjs 19
node scripts/m21-views.mjs 20
node scripts/m21-views.mjs 21
node scripts/m21-verify.mjs tmp/m21
```

The capture tool serves the archived app, scenery and rendering JavaScript with shared assets and review UI. The verifier checks matched camera settings, resolution, atmosphere, time, wind, terrain levels, hardware, browser and scan format. It also checks the recorded errors and queue counters.

Each wall measurement uses a fixed rectangle chosen on the M20 reference, excluding most sky and valley floor. Blue minus red measures mean cool channel bias. Colour spread is the mean per-pixel range across RGB channels. Contrast is the standard deviation of display luma. Both are in 8-bit display units. Changes in geometry, lighting, vegetation and streamed imagery also affect these measurements. They do not establish photographic accuracy or isolate the shader. The remaining views use the full frame. Extended browser benchmarks and uninterrupted flight were excluded.

## Regional elevation

`node --test tests/m21-qa.test.mjs` decodes the shipped PNGs in Node independently of browser canvas. All 38 hashes, byte counts, ranges and dimensions matched the manifest. No encoded voids were present. Five asymmetric interior locations agree with independently sampled source TIFF values at decimetre precision. All 44,055 pairs of adjoining samples on 55 shared edges matched exactly.

The first ten waypoints of the prior M18 audit from Bjorli through Åndalsnes to Molde airport cover 80.264 km in the simulator's local frame. Samples at intervals of at most 50 m landed inside the supplied sheets at all 1,609 points. For 1,378 points beyond the protected 8 km Bjorli half-extent and 240 m transition, the controller matched independently computed bilinear heights within 0.000001 m. The test moves a synthetic 13.6 km square z14 window about 1 km per step, serving the real decoded sheets through an injected loader. It recorded 32 requests, zero failures, 20 evictions and 12 final resident sheets. The controller skips four sheets wholly inside the local Bjorli grid. Two more sheets cover Eikesdal separately. This measures sampling and cache behavior before mesh discretization, water adjustments or the M20 crest overlay. It excludes network timing, browser decoding and flight physics.

## Observed views

The first five archived pairs come from M20. The three coastal pairs were captured from the same Git revisions for M21. Settings were AS 33 Me at Bjorli, Chrome 159.0.8154.108 WebGPU on Apple M5, standard atmosphere, 1280 × 800, 12 kt wind and six ASTC 4×4 material scans.

The Bruraskaret notch shows far less of the pale vertical streak visible in the earlier versions. Darker vertical marks and angular crest edges remain. Trollveggen has warmer patches among the cooler shadows, with clearer separation of ridges. Romsdalen retains the river and the darker left-hand gorge while the neighbouring mountain wall appears lighter. The material changes shift colour balance. They also lower the average RGB spread in the wall crops.

| Fixed crop | Mean blue minus red, M19 → M20 → M21 | Luma contrast, M19 → M20 → M21 |
|---|---:|---:|
| Bruraskaret | 0.81 → 11.65 → 6.45 | 21.87 → 18.07 → 15.62 |
| Trollveggen | 13.22 → 18.30 → 10.60 | 10.15 → 13.74 → 18.16 |
| Romsdalen | 31.07 → 33.79 → 25.42 | 18.24 → 13.60 → 14.00 |
| Eikesdal | 16.58 → 18.10 → 16.25 | 16.34 → 14.98 → 15.56 |

All eight matched triples settled with zero reported terrain failures and no recorded page or shader errors. M21 reported zero alpine load failures. Bruraskaret used 224, 288, 256 and 384 segments at zooms 17 through 14. Bjorli stayed at 128, 160, 144 and 320 respectively. The runway, river, Åndalsnes harbour, Romsdalsfjord shore and Moldefjord islands remained visible with no obvious open seams in these views. Changes to distant imagery around Bjorli and water reflections at Molde limit pixel-level attribution. None of the stills tests terrain continuity during motion.
