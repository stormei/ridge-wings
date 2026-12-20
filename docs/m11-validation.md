# M11 · Norwegian terrain and vegetation realism

M11 targets streamed Bjorli scenery. The [geography audit](m11-geography.md) checks the existing maps, the [ground report](m11-terrain.md) explains material and verge masks, and the [forest report](m11-vegetation.md) describes crown shapes, canopy layers and the treeline. The AS 33 Me, its shared flight model, physics timestep, contact terrain and atmospheric inputs remain unchanged. No new imagery or survey data was imported.

## Review the result

Open the [interactive review](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=forest) with Vite running. See the [viewer guide](m11-viewer.md) for the six viewpoints, cockpit station and independent terrain and forest switches. H hides the controls.

The standard comparison uses the M11 viewer on both sides, with both treatments disabled for the reference. This isolates the visual change from the camera work. It does not reproduce an archived M10 binary. The preceding checkpoint is 206ac39. A separate rendering specialist, vegetation specialist and viewer implementer worked on their own modules. Independent QA audited the map samples, initial defects and final standard pairs.

| Measured in the lower half of a 1440 × 900 image | Reference | M11 |
|---|---:|---:|
| Ridge pixels below 10/255 luma | 133,552 of 648,000 | 0 of 648,000 |
| Forest luma standard deviation | 22.84 | 27.24 |
| Canopy luma standard deviation | 20.83 | 23.87 |

These are Rec. 709 weights applied to encoded RGB bytes. The figures describe contrast and clipping in these particular images. They cannot establish geographic accuracy or motion quality. The first revision had angular patches on the shaded ridge. The final standard view keeps visible detail through that shadow. The slope remains soft with faint diagonal bands. In cinematic, the new rock detail replaces most of the older normal perturbation on exposed faces and the broad fold crests are rounded to reduce sharp lighting changes.

The runway remained unobstructed, the alpine view had no submitted trees, and the cockpit inspection showed the original aircraft. Close foliage can still look blocky. A patchy clearing to the right of the airfield in the valley view deserves a separate land-cover and ground-shadow review. Near geometry costs more. The canopy view reported about 2.84 million tree triangles before and 3.08 million after. The extended browser benchmarks remain paused. Frame pacing, GPU cost and long-duration stability for M11 are unmeasured.

## Reproduction

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, Node 22.23.5, Chrome 159.0.8154.108, Babylon WebGPU. Local Vite scene at 1440 × 900, device scale 1, June 21 2026 at 14:00 local time, high trees and low cloud quality. Browser checks used the working tree with concurrent UI edits. The production build was checked separately.

```sh
node scripts/m11-geography.mjs
node --test tests/m11-*.test.mjs tests/*vegetation*.test.mjs tests/terrain-grid.test.mjs tests/terrain-stream.test.mjs tests/terrain-tile-loader.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m11-production
```

The 99 focused tests passed. Foundation passed 139 simulator, 160 Babylon, 42 water and 8 LS8 tests plus water type checking. Suites overlap. The geography audit preserved 29,943 candidate positions across 160,000 samples. The production build passed.

For short static checks only, run the following with Vite already listening. Replace DIRECTORY with the paired directory printed by the first command. Keep the captures in ignored local storage.

```sh
node scripts/m11-views.mjs
node scripts/m11-compare.mjs tmp/DIRECTORY
node scripts/m11-views.mjs http://127.0.0.1:4173/ --candidate --cinematic
```

Open the generated index.html to move the divider using the mouse or keyboard. All seven standard pairs matched camera URL, station, hardware, browser and viewer settings. The final comparison reused the unchanged disabled reference images. Capture waits for four consecutive idle samples. All pairs had seven terrain rings, zero fallback or failed tiles, no outstanding loads, height updates, blends or vegetation work and no detected shader or page errors. The cinematic check exercises the candidate only. Cloud evolution, streamed images and temporal sampling may vary between runs.

All seven cinematic candidate captures passed the static WebGPU checks. The final ridge has softer shadow transitions, with some residual diagonal banding. All seven comparison controls loaded the full-resolution image pairs and the keyboard divider moved as expected.
