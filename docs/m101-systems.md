# M101 · AS 33 flight systems and cockpit

The Es, earlier electric model and Revision 15 Me retain their GLB assets, fitted controls, animation names, control signs, airspeed scales, wheel radii, ballast stations and flight parameters.

## Pose and controls

The flight controllers bind each independently authored track once. Babylon vectors interpolate translations and scales, quaternions interpolate rotations, and scalar weights preserve the morph targets. Wheel turns still wrap in the controller. The powerplant still takes seconds of travel. The current exports use independent LINEAR channels. Overlapping targets are rejected. Future STEP, CUBICSPLINE or blended clips need their own sampler before deployment.

Babylon math now drives switch pivots, instrument placement, inspection sightlines, yarn contact on the acrylic, and the detached pilot’s grip and heel transforms. The fitted pilot packs its authored normalized streams in order and uses one indexed draw for compatible outfits. A different layout leaves the parts separate.

## Rendering

Cockpit canvases use Babylon raw textures with sRGB mipmaps and unflipped rows. The renderer updates a screen only when its paint version changes. Keep the unflipped setting on subsequent uploads. The compass atlas, UV crops and independent mechanical needle cadence remain intact. The same native material library owns the live screens, optical covers, canopy, window mouldings and motor mirror. The mirror uses a right-handed FlightView and the original 320 × 460 target. Daylight uses the supplied half-float map and normalized directional and contact streams, with the floor and sill return computed in model space.

Imported scene nodes, GLB loading, fallback batching and some other aircraft systems still depend on Three.js. Examples include legacy gaiter skinning, exterior livery loading and inspection tooling. Legacy shader callbacks remain available for optical regression checks. The control sampler is specific to these models. These changes do not remove the package.

## Verification

Run from the repository root on Node 22.

```sh
node --test --test-concurrency=4 tests/{m101-systems,as33*,babylon-as33-*,babylon-geometry,lx-navigation,lx-cockpit-interaction,m77-deck,m78-panel,m79-submission,m80-rendering,showcase-as33}.test.mjs
```

The reference comparison uses the original mixer on a separate copy of each GLB. All 223 tracks had distinct targets and LINEAR interpolation. Eleven samples per clip included exact endpoints, small offsets and reverse seeks. In 9,075 scalar comparisons the largest absolute difference was 2.86 × 10⁻⁷ or less. The check also exercises wheel wrap, pivot travel, LCD upload orientation, crop, caching and disposal. The motor-mirror test projects both deployed propeller blades through the actual mirror view and checks the direction of parallax with head movement. These checks do not measure flight performance or establish pixel equivalence.

All 172 focused checks passed on Node 22.23.5. Independent WebGPU inspection of the Me cockpit after the mirror conversion confirmed the LX, radio, dials and glazing remained visible. Flaps and gear responded to input. The inspection reported no page or GPU errors. Es verification was headless. The pilot-fit HTML harness was not opened.

## Wing deformation

Babylon matrices compose each moving hinge relative to its model, avoiding loss of precision from large world translations. The native colour and shadow passes read the same two transforms and pair of tip deflections. The CPU path retains inverse-transpose normal handling for nonuniform scale. The old WebGL shader injection and duplicate depth materials have been retired. The source geometry and GLB material owners still use the existing model graph.

Run `node --test tests/*wing-flex.test.mjs tests/babylon-lighting.test.mjs tests/babylon-temporal.test.mjs`. Chrome WebGPU at 1280 × 800 at Bjorli showed matching Es and Me cockpit and chase views against M95, including flap and gear changes. The final Me check included the motor mirror and logged one elevation timeout warning. No performance comparison was run.
