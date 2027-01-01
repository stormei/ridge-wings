# Lighting and shadows · One incident light field

[Fuentes](TERRAIN_RENDERING.md) describes aircraft-scale cascades, long terrain shadows and small screen-space shadows. These solve different visibility questions. [Filament materials](https://google.github.io/filament/main/materials.html) documents the separation of roughness, dielectric response and occlusion. [Hillaire's atmospheric work](ATMOSPHERIC_SCATTERING.md) motivates using a common solar transmittance and sky radiance at the shading point. The [2024 interview](https://gamesbeat.com/getting-systems-to-simulate-flight-behavior-in-microsoft-flight-simulator-2024-sebastian-wloch-interview/) describes the effect of solar path length on cloud colour.

## Current assets to reuse

- [Daylight balance](../../../src/rendering/babylon/daylight-balance.js) uses relative HDR quantities. [Directional sky](../../../src/rendering/babylon/sky-irradiance.js) and [aircraft inputs](../../../src/rendering/babylon/aircraft-light-inputs.js) supply existing lighting integration points. Relative simulator values do not establish measured lux.
- [Scenery shadows](../../m139-lighting.md) document filtered reverse-depth comparisons, sun snapping, near/far blending and tree invalidation. [Cloud shadow](../../../src/rendering/babylon/cloud-shadow.js), [inland lighting](../../../src/rendering/babylon/inland-light.js) and [render ordering](../../m128-render-graph.md) expose separate consumers and update cadences.
- Existing [ground lighting checks](../../bjorli-ground-lighting-test.md) and [daylight tests](../../bjorli-daylight-lighting-test.md) are starting points. Reproduce their configurations before using old image ratios as a baseline.

## Proposed contract and tests

Publish a time-stamped sample with a normalized direction **toward** the sun, beam irradiance or a declared relative equivalent, sky irradiance basis, atmospheric transmittance, cloud visibility, local horizon visibility and exposure metadata. Use linear RGB with an explicit white point and consistent units. Readers must know whether transmittance is already applied. Keep sky, aircraft, canopy, buildings, forest, ground, water and environment probes on compatible revisions.

For a matte reference plane the first-order prediction is diffuse reflectance divided by π times the sum of projected direct, sky and bounce irradiance. Multiply the direct term by sun visibility and cloud transmission once. Integrate the visible sky separately. Apply contact occlusion to local indirect contributions at the scale it represents. A leaf canopy, baked AO and a ground darkening mask can describe the same loss three times. Treat missing indirect light as a hypothesis to measure. Keep reflected radiance directional and use filtered roughness for distant roofs and water. Composite atmospheric in-scattering once per path before tone mapping.

Use matched grey surfaces in clear sun and cloud shade, plus a canopy interior, rough roof, glass pane, lake and cockpit. Measure pre-exposure direct, diffuse and reflected terms, post-exposure luminance ratios, shadow width and edge velocity separately. Hold sun and weather fixed for camera tests. For a moving-cloud test vary only weather time. Compare to paired calibrated observations at known sun height and cloud cover if available. Single JPEGs with unknown exposure support shape and relative appearance only. Reject disconnected shadow direction, floating contact, a visible cascade line, detached cloud motion, bright leaks through ridges or full extinction of diffuse sky under ordinary broken cloud.

Prototype a horizon field from the regional DEM only where low-angle tests reveal missing mountain shadow. Compare its memory and update cost against cascades. Limit screen-space contact tests to visible near surfaces with stable depth and an off-screen fallback. Measure the cost of the extra depth samples before enabling them on the M5.

## M7 experiment

[ADR 0023](../adr/0023-environment-light.md) and the [M7 report](../m7-environment.md) test the sky probe's first angular moment on scenery diffuse light, separate crown visibility for sun and sky, and near receiver bias. The sky fit is shared with rough reflections. It estimates the directional distribution of sky light, without a new radiance measurement. Crown-scale exposure and ground return remain model assumptions. Further calibration needs matched low sun, cloud shade and open-sky data.

## M7 screen-space experiment

[ADR 0024](../adr/0024-screen-occlusion.md) and the [depth profile and flight checks](../m7-occlusion.md) cover paired horizon samples and the native MSAA depth resolve. This test estimates small contact losses in the visible image. Under canopy the material still needs its own separate sky and ground estimates. The kernel cannot see beyond the viewport or behind the nearest depth sample.
