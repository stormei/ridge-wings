# M104 secondary aircraft and authoring

The secondary aircraft now use the shared right-handed Babylon flight hierarchy and glTF stream loader. The flight renderer owns GPU uploads. Flight materials own colour, finish and UV state, while the loader retains decoded images shared across linear and sRGB bindings. Anisotropy and animated UV updates reach Babylon textures. No source aircraft, launch menu, flight parameters or JSBSim models were changed.

- Discus 2b keeps the supplied revision 41 files intact and binds its controls with Babylon quaternions. The rebuilt Discus 2c inspection and comparison pages use Babylon cameras, mesh materials, and a WGSL surface inspection pass. The local imported cockpit uses the shared track sampler and the original MSFS-derived material metadata.
- Arcus keeps the three detail levels, moving canopy, crew, instruments, contact bakes and yaw strings. Surface projection and fixed sill decimation operate in model coordinates. The refined close model has 99,737 triangles before the 36 triangles of moving yarn and tape. The two seat optics matched the previous V28 vertex and fragment hashes with the original shader test inputs. The fixture also records the hashes for the smaller source-hook test inputs. These cover material source changes independently of the WebGPU shader compilation.
- ASK 21 and LS8 instrument optics and seals, Eurofox displays and mechanisms, aerotow, staged landing tow, PA-18 and P-51 preparations use the same native transforms and material records. The retained authored transmission inspection callback has its own eye-space sheet refraction and depth rejection. The existing flight compositor owns the live WebGPU transmission pass.
- The historical AS 33 hardware and cockpit fitting tools use Babylon vertex streams, profile and bend construction, and earcut for rolled sheet caps. The checked-in models already contain these fittings. The two in-place hardware commands were run only against isolated copies of both exports. Both files retained their original SHA-256 after those runs. This checks the existing fitted state. A full photo or geometry refit from an earlier unfitted master has not been validated.

## Verification

All 214 focused tests passed on Node 22. Run the suite from the repository root.

```sh
node --test tests/arcus-*.test.mjs tests/discus*.test.mjs tests/ask21-*.test.mjs tests/ls8-airspeed-finish.test.mjs tests/airspeed-contact.test.mjs tests/aircraft-{surface-materials,exterior}.test.mjs tests/authored-transmission.test.mjs tests/flightgear-interior.test.mjs tests/cockpit-matte-finish.test.mjs tests/eurofox-{materials,aircraft}.test.mjs tests/pa18-{preview,flight,effects}.test.mjs tests/p51-flight.test.mjs tests/m101-systems.test.mjs tests/m102-powered.test.mjs tests/m104-secondary.test.mjs
```

M101 compares optimized pose tracks with a separate scalar interpolation of the glTF animation accessors. The three AS 33 exports produced 9,075 component comparisons and a maximum absolute difference of 1.79e-7. Native PA-18 and P-51 tests load actual model geometry with placeholder image decoders, verify inside and outside panes, and check decoded image and transform release. The dashboard contact exporter completed with an explicit temporary JSON path.

Chrome WebGPU inspection covered exterior and panel views of Arcus, Eurofox and Discus 2b at 1024 by 640, plus the rebuilt Discus 2c whole-aircraft, cockpit, surface stripe and wireframe views. The rebuilt model retained the 17.8108 m span. These checks do not establish pixel equality or flight performance. No cross-country run or profiling was performed.

The private Discus 2c full import and reference comparison GLB were unavailable. The local imported viewer, end-to-end cockpit audit, and synchronized reference comparison still require those local assets. The private aircraft preset remains outside the public launch options. The direct-routing assertion in the old test assumed a public menu entry and now checks the actual private import contract.
