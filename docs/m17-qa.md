# M17 independent visual checks

Run `node scripts/m17-qa.mjs` with Node 22, Chrome and WebGPU. The script starts a local Vite server and prints an ignored capture directory under `tmp/`. Run `node scripts/m17-qa.mjs compare DIRECTORY` on the result. For separate runs, pass `15,16` and `17` respectively to the capture script, then use `compare REFERENCE_DIRECTORY CANDIDATE_DIRECTORY`. Optional comma-separated station names follow the modes or both directories.

The M15 configuration disables M16 and M17. M16 disables M17. M17 uses defaults. These are feature comparisons including the earlier lake depth bias and paused trail fixes. They do not recreate historical release binaries. The comparison checks camera poses and settings, then measures mean absolute full-frame luma changes on an 8-bit scale. These differences include moving ripples and clouds. They do not indicate image quality on their own.

The static review uses an Apple M5 with 16 GiB RAM, Chrome 159.0.8154.108 WebGPU at 1440 × 900 and device scale 1. The AS 33 Me is behind the landscape camera at Bjorli. The settings are 21 June 2026, 14:00, wind 12 knots, high trees and low cloud quality. The checks wait for terrain and vegetation to settle, verify WebGPU and hydrography telemetry, and capture one image per pose. No uninterrupted flight, endurance test or performance comparison is included.

## Findings

The initial terrain variant exceeded the default 16 sampled textures per fragment stage. The replacement packed the local shore field into the terrain mask atlas and passed Chrome WebGPU validation. A first visual pass showed a conspicuous pale strip under shoreline trees and around the tarn. The four lake views were repeated after the mineral colour, width and wetness were revised. The river captures precede that last lake-only adjustment. The capture series used separate Vite starts during development, so it also exercises different streaming and animation phases.

M15 shows a narrow angular ribbon between mostly exposed banks at Rapids and Chute. M16 fills more of the channel and reflects the landscape. M17 retains the wider channel and the river reflection plane. Variable edge froth is visible at Rapids and water near the bank looks darker at Chute. Broad patches of whitewater and steep, smooth banks still stand out at low altitude. The captures cannot establish flow speed or surveyed water depth.

At Tarn the revised fringe is narrower and darker, although angular sections of the mapped outline remain visible. At Eikesdalsvatnet the mountain reflection and clouds remain continuous across the lake interior. At 1,600 m this mostly exercises the distant treatment. It gives little evidence about near-shore detail. None of these comparisons establishes regional coverage.

| View | M17 vs M15 luma change | M17 vs M16 luma change |
| --- | ---: | ---: |
| Rapids | 16.08 | 9.37 |
| Chute | 21.07 | 11.69 |
| Tarn | 0.25 | 0.27 |
| Eikesdalsvatnet | 0.89 | 0.90 |
| Shore | 5.00 | 5.71 |
| Mirror | 7.46 | 7.05 |

The revised Lesjaskogsvatnet views retain a thin mineral edge with shade under the trees. Both views reflect the wooded shore and sky. Ripples still fragment tree silhouettes. The 896 × 560 mirror used 25.44% more pixels than M16 at this viewport. This is a target size comparison only. One concurrent Shore inspection failed the 30-second settling check. The isolated rerun passed with a 48-second ceiling and unchanged acceptance criteria. All 18 retained captures had zero reported terrain failures, fallback tiles, shoreline failures and captured WebGPU validation errors.
