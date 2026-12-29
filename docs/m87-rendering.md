# M87 · Babylon clouds and shadow cascades

M87 builds on [M86](m86-rendering.md) at `a79e601` and the [atmosphere migration](babylon-atmosphere-dependencies.md). The flight sky, the cloud volume worker and the standalone [Cloud Lab](../clouds.html) now use Babylon and numeric data throughout their local JavaScript import trees.

## Camera and lighting

- [CloudView](../src/rendering/babylon/camera.js) snapshots absolute camera matrices from the simulator after the world transform update. The east/up/south coordinates, asymmetric projection, FOV in degrees and symmetric clip depth are kept separate from cockpit rebasing and WebGPU reverse depth. The shared engine requests high precision matrices.
- [Cloud motion](../src/rendering/babylon/cloud-resolve.js) removes translation only for rays. Previous view-projection and both previous shadow transforms are saved before updating the current frame. The 16-phase sequence, history rejection criteria and cloud resolution limits are unchanged.
- [Shadow cascades](../src/rendering/babylon/cascades/CascadedShadowMaps.js) use Babylon vectors and matrices for the light basis, bounds and projection. The two slices retain the 30 km cap, practical split weight of 0.65, fade padding, texture sizes, overhead sun convention and snapping in light space. The scenery passes retain the 176 m and 704 m radii and reverse depth convention.
- The thermal guide supplies half-float data and world bounds directly to the sky pass. GPU ownership stays with Babylon. Sky swatches use the exact sRGB transfer option and linear interpolation. Cloud coverage, ray steps, noise, optical constants and shadow sampling remain at their previous settings.
- The [lab preview](../src/rendering/babylon/cloud-preview.js) uses the shared WebGPU engine setup, flight camera, sun optics, four-sample HDR output, AgX and GPU timing. It supplies its own Babylon view instead of creating an empty simulator source scene.

## Dependency boundary

Static inspection found no Three.js, Takram JavaScript or postprocessing package imports along the local paths from `sky.js`, `cumulus-worker.js` or `cloud-lab.js`. This includes the shared scenery shadow shader and the Bjorli feature flags. The full flight renderer still reads source camera and geometry data from the Three.js scene. Takram atmosphere binary assets remain build inputs. The development comparisons use the installed reference packages. Direct Three.js imports in the Babylon directory decreased from 19 files immediately before this step to 15. This count does not measure the emitted bundle or the entire app.

## Verification and limits

Source inspection, `node --check` on changed modules and `git diff --check` were performed. Runtime checks remain paused at the user's request. The following commands document the outstanding checks.

```sh
node --test tests/m87-cloud-rendering.test.mjs tests/babylon-atmosphere-probe.test.mjs tests/babylon-temporal.test.mjs tests/babylon-cloud-resolution.test.mjs
node --test tests/babylon-sky.test.mjs tests/babylon-scenery-shadows.test.mjs tests/babylon-sun-optics.test.mjs tests/thermal-cloud-field.test.mjs tests/daylight-lighting-trial.test.mjs
npm run build
```

The M87 reference comparisons cover an asymmetric cockpit lens, an exterior perspective, an orthographic view, large world coordinates and three sun directions. Matched WebGPU views at Bjorli and Molde and both panels of the Cloud Lab remain unverified. No performance or visual parity result is claimed.
