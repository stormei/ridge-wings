# M103 · Native vegetation viewer and scenery editing

The Bjorli viewer and both editor modules use Babylon vectors and a shared right-handed inspection camera controller. The camera supplies a vertical field of view in degrees and a depth range of −1 to 1 before the flight renderer converts it to WebGPU reverse depth. The editor controller also accepts the flight camera. Left drag orbits, right drag pans and the wheel zooms. The editor can suspend navigation while the vegetation brush owns the pointer.

The standalone viewer keeps the original triangulated height sampler, DTM data, runway, roads, vegetation, diagnostic palettes and WGSL. Its ground now uses the native scenery submission path. SR16 adds its UV stream on demand and reads the original north-first red channel with nearest sampling. Brush and selection outlines use line primitives with an explicit active index count. Their geometry follows the same ground sampler used for painting.

## Focused checks

- Run `node --test tests/{m103-editors,viewer-vegetation,vegetation-motion,vegetation-sr16,vegetation-studio,vegetation-studio-layer,babylon-materials,babylon-camera}.test.mjs`. All 41 checks passed, including camera direction, perspective, disposal, keyboard circuit continuity, SR16 filtering and ground contact.
- With Vite, inspect `/vegetation.html?view=300` and switch to Overhead → Land cover → NIBIO SR16. Headless Chrome on macOS at 1056 × 680 showed the forest, runway, inventory cells and probe. Drag, wheel and arrow key input switched to free navigation.
- Both editor modules were exercised in a separate local WebGPU fixture with a flat ground sampler and stub weather and vegetation callbacks. Shift-click placed an area, dragging painted ten stamps with a visible outline and undo restored the original circle. Switching to the water editor removed both outlines. Orbit and zoom changed the camera and reset restored its initial pose. The authenticated studio routes, preset persistence and full in-flight scenery were outside this fixture. No endurance or profiling run was made.
