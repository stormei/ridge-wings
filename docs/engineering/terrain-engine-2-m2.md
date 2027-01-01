# Terrain Engine 2.0 · M2 physical relief at Bjorli

**31 December 2026 · Experimental, local only.** [Decision](adr/0007-enlb-mesh.md) · [Control and reference photographs](terrain-engine-2.md) · [Performance budget](PERFORMANCE_BUDGET.md)

See the [adaptive follow-up](terrain-engine-2-adaptive.md) for the current implementation. This page records the fixed te22 control.

## What changes

This trial covers the same kilometre square centred at ENLB. It targets bank profiles, visible depth across the verge and the transition from exposed alluvium to vegetation. The control is the working M1 build te21 at b4cfc8c4 plus earlier edits. The tracked diff and new-file inventories at the start of M2 are in ignored tmp/te2m2/control.diff and control.new, SHA-256 prefixes 3b0099922caf and 32b58b3f56f9. The production candidate is te22. Aircraft and flight parameters are frozen.

- [Offline landforms](../../scripts/te2-landforms.mjs) use the existing DTM1 slope, prominence and filtered land cover to shape valley folds, hollows, rills, hummocks and asymmetric drainage along the grass verge. Limit ordinary relief to ±0.90 m. Preserve mapped access, apron, strip and the approximate 350 × 50 m maintained landing field. Protect road crossings. Actual ditch depths and soil moisture are unknown.
- [Rauma profile](../../scripts/te2-banks.mjs) works relative to the existing graded, carved grid. It varies the low bank, depositional shelves, steep cuts and small gullies in world coordinates. It blends back into the valley over the first 14 m inland. Corrections inside wet banks keep the ground under the existing channel. The water level and course stay fixed. Shapes are inferred from the masks and terrain. They are unsuitable for hydrology or navigation.
- [Rock groups](../../src/scenery/bjorli/te2-rocks.js) use tilted, fractured plates, dark buried bases, smaller fragments and shingle bars tapering along the shore. Group selection fades over the outer 16–52 m. Retain the four batch types and redrape after terrain revisions. A controlled 32-cell fixture with a material stub changed mineral vertices from 356,406 to 299,817 and triangles from 462,586 to 392,217 while increasing contact footprints from 1,584 to 2,085. These counts describe only that fixture.
- [Offline pack](../../scripts/te2-geometry.mjs) encodes signed centimetres in 16 pages at 1 m with one sample of padding on each side. One deflated file of 796,091 bytes expands to 2,032,128 bytes. The decoded SHA-256 is 916156897a3e6b55402f725e573b76db50dec2eda15124c8209442d86913d62e. The whole field is resident and cloned once to the worker. [Source holds](regional/README.md) still apply. Keep it out of public distribution.
- [Runtime](../../src/scenery/bjorli/te2-geometry.js) requires both terrainV2=1 and terrainM2=1 on the mapped Bjorli route with relief enabled. At z18, the overlapping near ring grows from 320 to 448 segments, about 1.78 to 1.27 m spacing. Peak triangles before culling rise from 204,800 to 401,408. [Morphing](../../src/scenery/bjorli/te2-displacement.js) blends from legacy visual relief to the field relative to the stitched contact grid. Fade over 35 m around the square and 12–45 m inside the moving ring. Rebuild normals and bounds. Tree bases sample the new surface. The offsets do not feed JSBSim contact or atmospheric relief.
- Remove terrainM2 and reload to return to M1. The geometry loader checks length, digest and cancellation before initial mesh creation. Failure retains the ordinary grid. The stone variant is independent and can still appear on fallback terrain. Check the mesh counters before accepting evidence. There is no new GPU texture or render pass for displacement.

## Independent checks

An independent local audit in tmp/te2m2/qa checked all one million decoded samples, 30,000 page seam probes and 4,004 perimeter probes. All 40,565 access cells including partial coverage, 10,200 runway samples and 7,924 apron samples were neutral. All 42,148 wet cell centres in the bake were below water before fading.

The independent mesh fixture used real DTM1, mapped margins and river carving, a uniform green synthetic image, and **448 segments on both sides** near (−116, −235) m. This isolates the relief calculation from tessellation. Of 201,601 vertices, 169,028 changed height. All 24,853 guarded vertices and all contact heights matched. Among 8,037 dry vertices within 10 m of the water, the mean absolute difference from legacy relief was 0.283 m, with 5,542 over 10 cm and a peak of 2.497 m. The difference includes removal of previous relief. All 10,555 wet vertices and 15,264 interpolated wet probes stayed submerged in this fixture. Worker harness, WASM, synchronous recovery, normals and bounds agreed. This sample cannot establish coverage at every moving ring position.

## Reproduce locally

Use Node 22.12+ on line 22 and fresh labels. Follow the [M1 setup](terrain-engine-2.md) for the existing te21 control and survey1. For a new control build the current tree separately with only the survey file, omit --terrain-m2 and repeat both films, all three fixed views and the live check with the control prefix. Build and run the candidate as follows. The runway order is control, trial, trial, control. Run sessions sequentially. The timing and comparison scripts retain evidence and return a failure status when acceptance fails.

```sh
node scripts/te2-geometry.mjs field1
npm run build -- --outDir tmp/p1/te22
mkdir -p tmp/p1/te22/terrain/te2
cp tmp/te2m2/field1/enlb*.bin tmp/p1/te22/terrain/te2/
node --test tests/te2-*.test.mjs tests/terrain-flight.test.mjs tests/lowpass-pacing.test.mjs tests/bjorli-shores.test.mjs
npm run test:foundation

function run_enlb_trial() {
  local build="tmp/p1/$1" prefix="$1"
  shift
  node scripts/rendering-reference.mjs "$build" bjorli-rauma "$prefix" "$@"
  node scripts/rendering-reference.mjs "$build" bjorli-airfield "$prefix" "$@"
  node scripts/rendering-reference.mjs "$build" bjorli-bank "$prefix" --geometry-detail "$@"
  node scripts/bjorli10-lowpass.mjs "$build" "${prefix}river" river --takram "$@"
  node scripts/bjorli10-lowpass.mjs "$build" "${prefix}film" runway --takram "$@"
  node scripts/m140-validation.mjs "$build" "${prefix}live" --native "$@"
}
function time_enlb_runway() {
  local build="tmp/p1/$1" label="$2"
  shift 2
  node scripts/bjorli10-lowpass.mjs "$build" "$label" runway --takram --sustained "$@"
}
common=(--terrain-flight --probe-bands --exterior-queue --terrain-v2)
run_enlb_trial te21 "${common[@]}"
run_enlb_trial te22 "${common[@]}" --terrain-m2
time_enlb_runway te21 m2a1 "${common[@]}"
time_enlb_runway te22 te22run "${common[@]}" --terrain-m2
time_enlb_runway te22 te22return "${common[@]}" --terrain-m2
time_enlb_runway te21 m2a2 "${common[@]}"
node scripts/te2-reference.mjs te21 te22 survey1 m2-review te22return m2a2 --m2 m2a1 --seekable
node_modules/.bin/vite preview --host 127.0.0.1 --port 4193 --outDir tmp/bjorli10
```

The optional --seekable argument uses local FFmpeg to add WebM cue points to copies without re-encoding. Open /m2-review/ on the local review server. The physical relief map shows the baked offsets before spatial blending. Its metre pitch differs from the runtime mesh. The in-game preview uses /?location=bjorli&aircraft=as33me&terrainFlow=1&gpuFlow=1&terrainDetail=1&probeBands=1&exteriorQueue=1&terrainV2=1&terrainM2=1 on the separate te22 preview server.

## Browser protocol

Apple M5, 16 GiB unified memory, Darwin 25.6.0, AC, lid open, Node 22.23.5, Chrome 159.0.8154.113, WebGPU Metal 3, native 1280 × 800, AS 33 Me. Takram runway replay, ASTC 4 × 4, 640 × 400 clouds with 160 × 100 march, 832 × 520 mirror, two 1024 shadow maps. Same quality switches on both sides. Thermal state is the OS classification. No temperature sensor readings, diagnostic GPU timestamps, hour-long retention session or secondary RTX result.

Reused the existing te21 Rauma and airfield stills, films and live flight. Captured a new matched pair at the low waterline pose, all te22 views and four fresh runway timing sessions. Other work including recording and a live run separated the first two runway measurements and the two trial runs. Sky history, tile arrivals and thermal conditions can differ. Each recording targets 30 FPS for visual inspection. The four-leg, 80-second native runway measurements run separately with physics paused. The 63-second live flight has two station changes and leaves the reference square. Its average includes terrain outside the square.

## Results

| Session | Thermal | Frames | FPS | P50 / P95 / P99 / max ms | >25 / >33.33 ms | Worst 10 s FPS | Leg FPS | Gate |
| --- | --- | ---: | ---: | --- | ---: | ---: | --- | --- |
| m2a1 · M1 | nominal → fair | 4718 | 58.97 | 16.7 / 16.8 / 33.3 / 66.6 | 71 / 29 | 55.6 | 59.70 / 59.50 / 59.55 / 57.10 | Fail |
| te22run · M2 | fair → fair | 4532 | 56.64 | 16.7 / 16.8 / 33.4 / 100.0 | 214 / 103 | 53.3 | 54.81 / 56.80 / 57.45 / 57.50 | Fail |
| te22return · M2 | fair → fair | 4462 | 55.77 | 16.7 / 33.3 / 49.9 / 66.7 | 285 / 130 | 53.1 | 54.96 / 55.96 / 55.75 / 56.40 | Fail |
| m2a2 · M1 | fair → fair | 4616 | 57.69 | 16.7 / 16.8 / 33.4 / 83.4 | 161 / 54 | 56.2 | 57.45 / 57.35 / 57.60 / 58.35 | Fail |
| te21live · M1 | fair → fair | 3739 | 59.34 | 16.7 / 16.8 / 16.8 / 83.4 | 35 / 15 | 56.5 | 58.24 / 59.86 / 59.91 | Fail |
| te22live · M2 | fair → fair | 3678 | 58.37 | 16.7 / 16.8 / 33.4 / 83.3 | 88 / 39 | 52.5 | 55.72 / 59.76 / 59.62 | Fail |

The [runway comparison](../../scripts/lowpass-comparison.mjs) accepted the order, sampled paths and settings. Both trial sessions were slower, by 2.32 and 1.92 FPS respectively, mean loss 2.12 FPS versus 1.27 FPS between controls. Each M2 runway session ended with 35 of 36 staged atlas updates committed, no stage failures or fallbacks and 5,373,952 bytes outstanding. The live M2 run covered 2,324 m. Its mesh reverted to 320 segments beyond the square. The weakest ten seconds were at the start of that flight. None of these observations independently identifies the limiting operation.

**Keep M2 opt-in.** Profile grid construction, terrain uploads and GPU draw time separately. Prioritise concentrating the 1.27 m pitch around the channel and breaks in slope while preserving the bank profile, drainage and graded areas. Retest at the same settings before expanding coverage.

## Verification scope

Production bundling succeeded. The focused Node run passed 300 checks including both AS 33 variants, terrain, geometry, shoreline, imagery, performance and reference validation. The foundation runner stopped after 426 of 428 passed. It reproduced [M1's two failures](terrain-engine-2.md) in m2-render (ground shader expression) and m35-region (regional stand inventory). Ran the later groups separately. Water type checking, 42 water tests and eight LS8 tests passed. Babylon passed 185 of 188. Its ridge-light shader expression and two temporal shadow checks (256 expected versus 320 in the renderer) remain unresolved. The corresponding renderer sources and assertions are unchanged from the pre-M2 working tree. The combined foundation --webgpu runner did not run. Dedicated production WebGPU sessions supplied the visual and timing evidence.

## Visual assessment

All three matched fixed views passed the pose, weather controls, native resolution, 69° horizontal field of view and browser error checks. The waterline view reported 149,953 affected samples with maximum weighted displacement 1.72 m. At about four metres above the river, the prominent rounded boulder on the right gives way to a split ledge with smaller pieces at the waterline. Exposed shelves and an uneven crest interrupt the previously smooth ramp. The sampled 20-second Rauma low pass shows the clearest change around 6–12 seconds. On the runway pass the graded strip remains clear and the changes are subtler at the sides.

The rendered bank still shows broad stretches of similar gravel, conspicuous striping on some rock faces and simple foliage close up. No large gaps were visible in the inspected frames. Sampling does not rule out brief popping. MSFS2024 remains a qualitative target. The [comparison viewer](../../scripts/te2-review.html) was checked in Chrome with all six view pairs, drag input, four 1280 × 800 recordings, a 7.5 s cross-build river seek, six timing rows and all four map layers. Use the Vite server for byte-range requests.
