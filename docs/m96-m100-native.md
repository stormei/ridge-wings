# Native rendering from the M95 baseline

The local `m95-baseline` tag pins c45bc2c92e7f4229764f555feabbacc7fe4f8a50. These changes preserve the existing aircraft models, JSBSim definitions, terrain samples and flight entry points.

## Scenery and inland water

M96 moves the Bjorli primary and secondary landmark batches, Kyllingbrua, Mardalsfossen, equipment, windsock and [club facilities](m96-facilities.md) onto the Babylon surface layer. The [Molde migration](m96-molde.md) covers the airport, city, quays and ferry details. The bridge uses the existing baked GLB. Ground geometry keeps site coordinates until submission. Visible arrival groups supply their site matrix to the shadow packer. The hidden source pieces retained for shadow thresholds stay out of the pipeline preparation queue.

During a Bjorli to Kyllingbrua camera jump, an old terrain eviction path tried to detach a Three mesh. Moving horizon tiles now retire through the same native terrain layer as focus tiles. The elevation cache and GPU holder have distinct lifetimes.

M97 moves Rauma, local channels, regional ELVIS strips, standing waves and coast masks to typed CPU streams and native Babylon uploads. RGBA wake data keeps all four components. Rapids workers receive plain coordinates and partial patches refresh after 105 metres. A refit releases the previous GPU geometry after the final reference retires. The regional water transform applies once, including during an inbound flight. The water studio, independent wave lab and aircraft spray have separate rendering paths.

## Terrain, controls and aircraft

See [M98 terrain and airflow](m98-terrain.md) and [M99 control picking](m99-picking.md). Camera tracking, solar direction, airflow colours, Me ground contact and tow force transforms use Babylon math. The rope retains its four substeps and 24 iterations at the existing 120 Hz physics boundary. Tow hook positions and force signs are checked on the coupled Eurofox and ASK21.

M100 adds the matching Babylon 9.40 glTF loader. The five Discus companions are the first flight consumer. A shared asset container owns the materials and static buffers. Each pilot has an independent transform and mutable wing geometry. The gear uses the supplied hinge metadata and the aircraft is centred on PHYSICS_CG. The native PBR materials use flight exposure, clearcoat, IOR and Fresnel canopy coverage. The player aircraft still use their individual importers and controllers.

The three atmosphere tables under src/rendering/babylon/fields are byte copies of the M95 lookup data. They no longer resolve through node_modules at runtime. See [attribution](../ATTRIBUTION.md). Three.js and the Takram reference packages remain installed while other consumers and reference tests use them.

## Reproduction

Run on Node 22.23.5 from the project root.

```sh
node --test tests/{m96-*,m97-*,m98-*,m99-*,m100-*,aerotow,soaring-companions,airfield-windsock,bjorli-secondary,bjorli-landmarks,m14-elevation,m18-terrain}.test.mjs
npm run test:foundation
npm run build
```

Chrome WebGPU, 1280 × 800, AS 33 Me at Bjorli. Fixed poses showed the clubhouse and vehicles, Rauma, Bjorli station, Kyllingbrua and Mardalsfossen without page or shader exceptions. The river preview in tests/river-water-preview.html rendered animated glints at 960 × 600 and resized to 720 × 480. These are targeted visual checks. No endurance flight, frame-rate claim or exhaustive pixel equivalence is implied.
