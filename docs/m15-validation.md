# M15 · Norwegian lake and river rendering

Run `npm run dev`, then open the [Lake inspection](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=mirror). The Lake preset places the eye 7 m above Lesjaskogsvatnet facing 025°. The Wind slider drives the simulator weather control from 0 to 30 knots in this paused viewer. H toggles the controls. The M15 water button reloads the same pose. Leave M12 through M14 enabled to retain the mapped channel, lake surfaces, vegetation and regional data. Setting `scenery15=0` selects the previous treatment.

## Implementation

The lead integrated the renderer, mirror camera, material bindings, game and viewer. Three specialists implemented [lake optics](m15-optics.md), [shoreline distances](m15-shore.md) and [river currents](m15-river.md). A separate verifier checked the [geographic data, camera transforms and imagery](m15-qa.md). Existing OSM, WorldCover and NVE data supply geometry and flow direction. No new source assets or dependencies were added.

The [mirror camera](../src/rendering/babylon/lake-mirror.js) samples near water within about 3.8 km. It scores visible samples by projected area, then mirrors the absolute world camera across one selected water level. The camera reflects position and orientation while reversing horizontal handedness. An oblique near plane clips submerged terrain before the conversion to reversed WebGPU depth. A 16 percent projection margin gives distorted rays room beyond the flight viewport. The shader projects each water point with the last capture matrix. Points near the texture edge or away from the selected plane blend into sky and ridge estimates.

The [renderer](../src/rendering/babylon/renderer.js) gathers current terrain rings, forest batches, sky and reflected clouds into one 800 × 500 half-float target. The second index range of compacted terrain meshes serves the reflected camera. The scheduler skips outdoor aircraft probe refreshes so those ranges cannot conflict. It allows at least 80 ms between captures and 240 ms for an essentially stationary eye and heading. These are configured intervals. Actual frame rate and latency are unmeasured. The render target is unregistered after each submission and disposed with the camera and shore texture when the water system shuts down.

Camera diagnostics in `#game.dataset.lakeMirror` give capture submissions, selected scene height and current draw counts. The hydro dataset records shore updates and failures. The viewer's M14 side uses the same application build with M15 disabled. M14 commit `cd98bd7` is the source checkpoint. The existing local interface and default aircraft selection edits were retained during testing.

## Reproduction

Use Node 22 and the previously pinned M14 terrain fixtures. First-time fixture retrieval is described in [M14 QA](m14-qa.md). For the gallery, replace DIRECTORY with the folder printed by the view script.

```sh
node --test tests/m15-*.test.mjs
npm run test:foundation
node scripts/m14-verify.mjs
npm run build -- --outDir tmp/m15-production
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m15
node scripts/m11-compare.mjs tmp/DIRECTORY --m15
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m15 --candidate --cinematic --views=mirror --time=20.5 --wind=0
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m15 --candidate --cinematic --views=mirror --time=20.5 --wind=24
```

The production build passed. Foundation passed 202 simulator, 160 Babylon, 42 water and 8 LS8 checks plus water type checking. These include the 17 M15 checks. The repeated M14 headless audit passed all 28,808 positions and 1,516 lake probes on eight simulated routes. It permits the streams to settle. The aircraft directories, JSBSim data and simulation modules have no changes against M14.

## Scope and limits

- The mirror represents one dominant lake elevation. Small or distant lakes may receive only the approximation. Terrain and tree detail depends on loaded scenery. The reflected view excludes vehicles, buildings and aircraft. Rapid changes of view can expose stale reflections. The river uses an approximate sky and wooded horizon.
- Shore distances describe the mapped outlines. The optical depth, submerged gravel, waves, channel speeds and foam are estimates. Water displacement, physical rapids, surveyed bathymetry and interaction with aircraft are outside this visual change. M14's angular shore sections and discrepancies with photography remain possible.
- The implementation is enabled for the normal Bjorli stream. Other airports keep their previous materials. The regional scope and offline limits in [M14](m14-validation.md) still apply. No extended browser benchmarks, continuous flight validation, resource endurance tests or new performance claims.

## Visual inspection

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108, WebGPU, 1440 × 900 at scale 1, 21 June, high trees and low clouds. In a separate cinematic Lake inspection at 20:30, the wind slider changed the weather control from 0 to 24 knots. The reflected ridge was continuous at 0 knots and broken by waves at 24 knots. Each capture reported 45 terrain draws and 27 forest batches in the reflection list. Both had zero recorded shader or page errors. The commands above reproduce the two settings in separate sessions. The original check changed wind within a single paused view.

At low altitude, the first calm test showed fading at both sides of the reflected image. Increasing the target from 640 × 360 to 800 × 500 and expanding the projection removed the pronounced edge bands in the final calm check. The spatial resolution is still lower than the main camera. The regular schedule limits captures to the selected lake and skips frames when the aircraft outdoor probe is refreshing.

All seven matched 14:00 views passed at 12 knots. Lake and Shore show the reflected landscape. Basin, Tarn and Upland show the shallow margins around banks and islands. Upland selected 185.06 m above the 583 m origin, about 198 km from Bjorli. River and Bend show broken foam. Independent review confirmed the visual changes and residual angular edges. All seven comparison pairs decoded in Chrome. The side selector buttons and keyboard slider worked.
