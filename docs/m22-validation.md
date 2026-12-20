# M22 · Bjorli in every direction

The default Bjorli flight now has a continuous 50 km radius of 10 m visual elevation samples in the simulator's east/south frame. This covers about 7,854 km². The exporter includes every sheet touching a 51 km disk to leave space for blending and normals. The union with the [M21 Molde corridor](m21-validation.md) contains 168 whole 8 km squares (10,752 km²). All 38 original PNG hashes are unchanged. The additional 130 sheets add 78,403,341 bytes. Total PNG size is 99,484,947 bytes.

## Delivery and limits

Serve the manifest and PNGs together from /terrain/alpine/ on the same origin. Revalidate the manifest on deployment. The browser requests the preprocessed sheets around the moving terrain rings, with two concurrent decodes and up to 12 resident sheets (14.69 MiB per thread). The full pack stays on the server. Kartverket exports are only needed at build time. The central Bjorli grid and finer Trollveggen data retain priority. The existing scenery21=0 comparison disables the alpine layer including M22.

Grid spacing describes the resampled source. Mesh resolution varies with slope and viewing distance. Imagery availability, contact elevation and atmospheric relief are unchanged. Contact can diverge from visible relief. Missing requests can temporarily expose the coarser regional surface.

## Reproduce

Use Python with the terrain dependencies in scripts/requirements-terrain.txt. Run from the repository root.

```sh
python3 scripts/m21-pack.py
node --test tests/m21-*.test.mjs tests/m11-viewer.test.mjs
npm run test:foundation -- --webgpu
node scripts/m21-views.mjs 22
```

The exporter caches source TIFFs in ignored tmp/m21-nhm. Three adjoining sheets near x = −48 km, z = 24 km use a single 1601 × 1601 export. Separate exports disagreed by up to 9.5 m along one edge. A combined export preserves the shared nodes without changing the one-decimetre rejection threshold.

The headless audit decodes all PNGs, checks their hashes, dimensions, elevation ranges, nine TIFF reference samples and all 243,504 shared sample pairs across 304 edges. It checks the disk by square intersection, runs the 80.264 km Molde route and exercises a moving 13.6 km window out to 50 km on 16 bearings. These checks passed with zero failed sheet loads. The injected loader excludes network and browser timing.

In scenery review choose **50 km N**, **50 km E**, **50 km S** or **50 km W**. Each looks back into the region with an eye 1,100 m above a fixed Kartverket datum. The capture script writes paused reviews and diagnostics under ignored tmp/m22 and ends at Moldefjord.

## Observations

All 496 headless foundation, Babylon, water and LS8 tests passed with no skips. The water type check passed. Chrome 159.0.8154.108 on Apple M5, WebGPU ASTC, 1280 × 800 at scale 1, standard atmosphere and 12 kt wind settled at all five views with zero alpine errors and at most 12 resident sheets. The first session covered north, east and south. After concurrent browser runs stalled, a separate session covered west and Moldefjord. No open terrain gaps were apparent in these stills. A rectangular colour transition remains at the lower right of the southern view despite matching source elevations along every sheet boundary. The cause is unconfirmed. These are paused inspections, not continuous cross-country or frame-rate measurements.

The production build passed. The initial concurrent flight check timed out capturing the cockpit. A standalone retry of scripts/babylon-flight-smoke.mjs passed against a fresh production bundle with public assets linked from the workspace to conserve disk space.

## Terrain Explorer

Select **Terrain Explorer** on the landing page or open [the local preview](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=explorer). The Bjorli scenery replay keeps flight dynamics paused while the camera moves. The shared flight runtime and aircraft still load at startup. No flight is added to history.

Drag the landscape with the left mouse button. Right-drag or Shift-drag to look around. Scroll up to descend and down to climb. **Move forward** follows the horizontal heading until **Stop**, left click, Escape or loss of focus. H toggles the panel. Escape restores it. Reset view returns to the selected viewpoint, and Exit opens the home page.

The camera follows loaded terrain with a target clearance of 30–6,000 m. The readout shows target height and straight-line distance from Bjorli. Large jumps use a temporary elevation until terrain arrives. Terrain smoothing, mesh detail and streaming delays can change actual clearance. Movement is bounded at ±200 km on each simulator axis. M22 detail coverage remains as described above.

Run `node --test tests/terrain-explorer.test.mjs tests/m11-viewer.test.mjs tests/aircraft-selection.test.mjs tests/simulator-presentation.test.mjs` and `npm run build`. In Chrome WebGPU, exercise both drag buttons, wheel height, forward travel and stop, H, the 50 km east shortcut and Exit.
