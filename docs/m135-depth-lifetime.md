# M135 — Cockpit depth attachment lifetime

The AS 33 Me cockpit writes linear eye distance to an R16F colour target for contact shading and reconstruction. Its hardware depth attachment is needed only while drawing that pass. At matching resolutions the WebGPU flight graph uses the landscape's single-sample depth32float attachment for this work.

1. Scenery visibility reads the previous landscape depth before the graph binds.
2. The eye pass clears the borrowed attachment and writes its independent colour target.
3. An explicit graph edge places the landscape after eye depth. Landscape clears depth again and publishes its own result to the temporal resolve and next frame's visibility pass.

Babylon `RenderTargetWrapper.shareDepth` releases the eye's private allocation and acquires a reference to the landscape attachment. The wrappers keep independent ownership of their colour targets. No cockpit colour, multisample, reflection, transmission or temporal history texture is pooled. The shared depth remains referenced across ordinary frames. Target ownership is unchanged on resize and disposal. The graph checks actual wrappers again when binding after a resize or rebuild.

Only registered eye and landscape targets that clear every frame, use the same dimensions and depth format, and use one sample can share. A scheduled eye pass detaches from the landscape if the landscape is absent or cached. If submission aborts before landscape unbind, the graph replaces the landscape depth attachment. Its new view invalidates occlusion history for the following frame. The graph bypass `?renderGraph=0` leaves private allocations in place.

## Validation

Run `node --test tests/m135-depth-lifetime.test.mjs tests/m128-graph.test.mjs tests/m125-depth.test.mjs tests/babylon-pmrem.test.mjs`. The 22 checks passed. The lifetime fixture uses Babylon WebGPU wrappers with counted CPU stand-ins for the underlying depth textures. It checks reference counts through resize and disposal, recovery from an aborted frame, preservation of valid history and exclusion of incompatible layouts.

For the integrated browser run inspect `JSON.parse(document.querySelector('#game').dataset.renderGraph)`. The counter `depthAliases` counts newly established pairs. `sharedDepthBytes` reports the current frame's logical storage shared between scheduled passes. At 1280 × 800 the expected amount is 4,096,000 bytes, or 3.91 MiB. This excludes driver overhead and does not estimate a frame-time improvement. In exterior views and at differing landscape and display sizes the current frame reports zero. `depthRecoveries` should stay zero during uninterrupted flight.
