# M12 · Norwegian scenery and landscape integration

Bjorli is the reference area. The four implementation notes cover [scanned ground and alpine minerals](m12-ground.md), [woodland understory](m12-floor.md), [settlements and roads](m12-settlement.md) and [lake and river shading](m12-water.md). These changes reuse the local imagery, terrain, map extracts and material scans. Roof profiles, paintwork, meadow colours and plant groupings are inferred. The [water extraction note](../ATTRIBUTION.md) identifies the new derived file.

## Inspect

With `npm run dev` running, open [the village](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=village). Select Landscape above the sliders to move the camera outside the cockpit. The Landscape switch below the sliders toggles M12 and reloads the current view. Leave Terrain detail and Forest detail on for the M11 comparison. The H key hides the controls.

| New view | East, south in metres | Eye height AGL | Inspect |
|---|---|---:|---|
| Village | −36, −435 | 22 m | Timber boarding, roof seams, doors, windows and road crown |
| Shore | 6800, 839 | 22 m | Lesjaskogsvatnet, near-bank colour, wind ripples |
| River | −155, −258 | 54 m | Water and gravel shading in a valley reach |
| Grove | −1556, −126 | 3 m | Low heather groups and grass below the canopy |
| Verge | −306, −178 | 3 m | Cut grass and aggregate alongside the runway |
| Marsh | −339, −207 | 54 m | Peat and dark imprints near the northwest threshold |

The [six M11 views](m11-viewer.md) and cockpit station remain available. Compare at the same zoom, date, time, and atmosphere profile. The static capture tool selects presets directly and records the camera URL, settings, terrain activity, vegetation statistics and detected browser errors alongside each PNG. All imagery stays local.

## Reproduction

```sh
node scripts/m11-geography.mjs
node --test tests/m12-*.test.mjs tests/m11-*.test.mjs tests/bjorli-*.test.mjs tests/*vegetation*.test.mjs tests/terrain-grid.test.mjs tests/terrain-stream.test.mjs tests/terrain-tile-loader.test.mjs tests/scenery-polish.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m12-production
```

For short visual checks, with Vite running, use the paired capture directory printed by the first command in place of DIRECTORY.

```sh
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m12
node scripts/m11-compare.mjs tmp/DIRECTORY --m12
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m12 --candidate --cinematic --views=shore,ridge,river,village,grove,cockpit
```

Open the generated index.html. Use the slider to compare full-resolution views. The comparison generator checks camera state, hardware, browser, image dimensions, scenery switches, seven terrain levels, vegetation readiness, tile failures and outstanding work. The baseline uses the same working tree with `scenery12=0` and both M11 treatments enabled. This isolates the visual work from the additional viewer controls. The previous checkpoint is 6f51f93. Browser captures use the development server with the existing unrelated UI work present. The production bundle is checked separately.

## Verification and limits

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, Node 22.23.5, Chrome 159.0.8154.108 with Babylon WebGPU at 1440 × 900, scale 1. The viewer used 21 June 2026 at 14:00 local time with high trees and low clouds. All measurements below refer to static captures or headless fixtures. Extended performance and endurance benchmarks remain paused.

The production build passed. The focused run passed 153 tests. Foundation passed 156 simulator, 160 Babylon, 42 water and 8 LS8 tests plus water type checking. These groups overlap the focused tests. The water integration test now expects the camera argument and still checks that the retired water renderer switch is absent. A separate camera regression test moves the world eye while leaving the renderer's local camera at zero. The [M11 geography audit](m11-geography.md) still returned 29,943 accepted tree samples from 160,000 points. Neither aircraft files nor validated flight model data changed.

Independent QA verified 13 paired standard views with no recorded shader or page errors, no tile failures or fallbacks and no pending terrain or vegetation work. The final gallery uses refreshed Shore, Ridge and Alpine images after the water and mineral refinements. The remaining views come from the earlier paired capture with the same viewer settings. The standalone shore refresh had a small change in submitted vegetation counts. Streaming, wind and temporal history prevent pixel identity across runs. Six candidate-only cinematic views passed WebGPU inspection. All 13 gallery buttons loaded both images and the keyboard divider moved.

In the lower half of the images, standard deviation of Rec. 709 weighted RGB bytes increased from 0.00 to 9.85 at the shore and from 9.17 to 10.05 on the ridge. These figures describe visible variation at fixed viewpoints. They do not establish realism across the region. The first lake pass showed a regular grid of highlights. Correcting the eye coordinates and varying the wave phase broke up that grid. The river retained an isolated conifer near the water. Some local road edges still clip and the rock shading remains mottled. The next visual priority is matching bank and roadside vegetation to detailed mapped boundaries and improving photographic transitions near buildings.
