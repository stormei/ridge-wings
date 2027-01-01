# Bjorli M3 · Conifers, foliage and river gravel

**31 December 2026 · Opt-in** · [ADR 0010](adr/0010-enlb-bank-atlas.md) · [Original M3](terrain-engine-2-m3.md) · [Rendering criteria](VISUAL_QUALITY_CRITERIA.md) · [Performance budget](PERFORMANCE_BUDGET.md)

## What changed

The review square spans ±500 m in ENLB east and south coordinates. Te25 is the archived M3 production build. The control inventory was frozen under tmp/m3finish before editing on b4cfc8c4. The tracked diff digest begins 2717e920 and the untracked list digest begins 45dffe7f. Te26 failed Chrome validation due to a duplicate shader identifier. Te27 corrects the conflict and is the candidate. The previews use the original AS 33 Me, contact and atmospheric terrain, survey, mesh and mapped river. The desired realism is informed by the existing [terrain](research/TERRAIN_MATERIALS.md) and [vegetation](research/VEGETATION.md) work. There is no matched MSFS 2024 measurement.

- [Spruce and pine](../../src/rendering/babylon/bjorli-forest.js) now recover diffuse sky light where the shaded result falls below an estimate based on pigment, ambient occlusion and the existing sky response. The shader preserves brighter pixels, bark treatment, directional shadow and daylight. The response fades between 452 and 500 m on the stem coordinates. No scene-wide exposure change.
- [River plants](../../src/scenery/bjorli/te3-riparian.js) use tapered sedge groups, folded willow branches with raised midribs and alternating secondary shoots. [Near ground](../../src/scenery/terrain/clutter-templates.js) uses rolled grass blades and staggered fern leaves. The revised meadow uses 105 vertices and 65 triangles per instance, previously 148 and 68. Ferns use 86 vertices and 55 triangles, previously 90 and 55. Alpha-tested textures still represent groups of leaves.
- [Gravel geometry](../../src/scenery/bjorli/te3-gravel.js) redistributes stone geometry into exposed ledges, mixed-size rubble spills and patches of fine material near water. The original contact rings and mapped exclusions remain. These features are procedural estimates. Their placement does not establish real geology.
- [Surface response](../../src/rendering/babylon/te3-ground.js) uses a rotated projection about 10.1 m wide for sediment groups and a finer projection about 2.8 m wide at close range. Together with the existing three-axis gravel scan these drive exposed stone, damp fines, moss, roughness and bounded normal relief. Before wrapping, the shader supplies explicit UV gradients. The response fades across the last 35 m and coarser pixel footprints. This is optical relief only.

## Scan library

The [ENLB atlas](../bjorli-ktx2.md#enlb-survey-trial) adds River Small Rocks, Sandy Gravel 02 and Mossy Rock. Each derived signal blends normalized diffuse luminance and displacement. The corresponding height weights are 0.61, 0.54 and 0.46. The source widths are approximately 2.9, 2.53 and 3.0 m. The shared projection approximates their native scale. These [CC0 sources](../../ATTRIBUTION.md#enlb-m3-six-scan-atlas) have no verified Norwegian acquisition locations. Mapped Bjorli data determines the setting.

The KTX2 file is 10,303,391 bytes on disk with SHA-256 e987aee8d4d5b01824576a1f6850bd59d13170efcba3340523e2edcbf9a7f908. The complete ASTC or BC7 chain occupies 11,184,848 bytes. The fallback is a 2048 × 1024 JPEG. A failed image request falls back to the standard square map, disabling the bank scan. Existing derived data and source files remain separate. The 64 px periodic gutter is 32 px in the JPEG. The two finest blocks either side of the repeat agree through mip 3. Coarser levels may show mixing at oblique angles.

## Visual review and independent checks

Both production builds use the same 1280 × 800 capture poses and tracks. The three fixed views use 21 June, 14:00 local, fair atmosphere, cinematic volumetric clouds, high trees, wind 12 kt and 69° horizontal FOV. The 20 s river pass goes from 31 m to 5 m above the mapped water and back, moving 404 m east. The 660 m runway pass reaches 5 m above airport datum. Both camera tracks stay in the square. The exterior and cockpit flight is measured separately.

The matched bank view shows clearer crown boundaries above the cut and a less uniform slope at the water. The river recording shows rock groups of different sizes descending to finer deposits. Around 10.2 s the nearest willow silhouettes still look like fans and some conifers remain dark on the right bank. The mower lines and flower heads remain visible in the runway pass. WebM streams target 30 FPS and are suitable for visual inspection only. Te27 captured 535 river and 583 runway video packets with maximum gaps of 107 and 110 ms. The first river recording was set aside because the last published near mesh lacked a main draw sample. The repeat recorded 77 main frames for its final selection. Te25 captured 462 and 498.

[Fixed image regions](../../scripts/te3-light-audit.mjs) use linearized sRGB relative luminance after tone mapping. Coordinates in pixels exclude the upper bound. The 0.004 diagnostic threshold describes dark screen pixels. It is not an exposure target. The regions include background and moving foliage.

| View and region | Median te25 → te27 | Pixels below 0.004 |
| --- | ---: | ---: |
| Bank, (60,221) to (76,274) | 0.00172 → 0.00577 | 97.4% → 23.9% |
| Rauma, (868,212) to (880,247) | 0.00204 → 0.00711 | 97.4% → 8.1% |
| Rauma, brighter crowns (1056,54) to (1120,118) | 0.14506 → 0.16147 | 0% → 0% |
| Rauma, water (433,345) to (488,401) | 0.10701 → 0.10701 | 0% → 0% |

A 32-cell nearest-metre DTM1 fixture with channel carving and the M2 displacement reduced mineral triangles from 364,602 to 342,907. It retained 2,178 contact rings. Independent Node checks over 17 adaptive river cells measured 224,064 combined triangles, with no degenerate faces. The 32 m AGL clutter fixture retained 77 instances and used 5,945 triangles, previously 6,047. These counts exclude GPU culling, overdraw and time. The independent NullEngine audit covered 120 compositions. It found the same sampler and varying lists, two additional static texture reads in the bank variant and unchanged arrival layout. The ignored local fixture notes are under tmp/m3finish/qa.

## Reproduction

Use the Node 22 line, Chrome with hardware WebGPU and the [M3 control](terrain-engine-2-m3.md) inventory including survey1, field1 and te25. Keep all generated builds, frames, profiles and recordings in ignored storage. Rebuild the [scan atlas](../bjorli-ktx2.md#enlb-survey-trial) only if the two published files are missing. Use fresh labels for repeats.

```sh
npm run build -- --outDir tmp/p1/te27
mkdir -p tmp/p1/te27/terrain/te2
cp tmp/te2m2/field1/enlb*.bin tmp/p1/te27/terrain/te2/
node --test --test-concurrency=3 tests/{departure-prime,exterior-queue,probe-bands,babylon-pmrem,babylon-as33-performance,babylon-frame-budget,lowpass-pacing,gpu-flow,terrain-flight,tree-survey,as33-flight,as33me-flight,stall-profile}.test.mjs tests/*terrain*.test.mjs tests/bjorli10*.test.mjs tests/te2-*.test.mjs tests/regional-manifest.test.mjs tests/babylon-scenery-textures.test.mjs tests/foundation-sim.test.mjs tests/m3-visual-ground.test.mjs tests/ground-relief.test.mjs tests/bjorli-shores.test.mjs tests/ground-clutter.test.mjs tests/m17-river.test.mjs tests/te3-*.test.mjs tests/{bjorli-forest,bjorli-vegetation-budget,m126-forest,m131-forest-output,vegetation-species,vegetation-lod,vegetation-batches,vegetation-colour,vegetation-motion,vegetation-spacing,vegetation-sr16}.test.mjs tests/relief-detail.test.mjs
npm run test:foundation -- --webgpu
npm run test:babylon
npm run typecheck:water
npm run test:water
npm run test:ls8
```

For the recorded production build Vite used copyPublicDir=false and macOS cp -cR public/. tmp/p1/te27/ to clone the public files on the local volume. This saves disk space. The default build command above copies them normally.

Collect unrecorded sessions separately from the recordings. A failed pacing check exits nonzero after writing evidence. Continue collecting all legs. Use FFmpeg for indexed gallery copies. Each candidate report must show the active 4096 × 2048 map. The order and host checks in the comparison script remain active.

```sh
flags=(--terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3)
function time_m3_runway() {
  caffeinate -s node scripts/bjorli10-lowpass.mjs "tmp/p1/$1" "$2" runway --takram --sustained "${flags[@]}"
}
time_m3_runway te25 finishctrl1
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te27 bjorli-bank te27 --geometry-detail "${flags[@]}"
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te27 bjorli-rauma te27 "${flags[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te27 te27river river --takram "${flags[@]}"
caffeinate -s node scripts/bjorli10-lowpass.mjs tmp/p1/te27 te27film runway --takram "${flags[@]}"
caffeinate -s node scripts/rendering-reference.mjs tmp/p1/te27 bjorli-airfield te27 "${flags[@]}"
node scripts/te3-light-audit.mjs te25 te27
time_m3_runway te27 te27run
time_m3_runway te27 te27return
time_m3_runway te25 finishctrl2
caffeinate -s node scripts/m140-validation.mjs tmp/p1/te27 te27live --native "${flags[@]}"
node scripts/te2-reference.mjs te25 te27 survey1 m3-finish te27return finishctrl2 --atlas finishctrl1 --seekable
node_modules/.bin/vite preview --host 127.0.0.1 --port 4193 --strictPort --outDir tmp/bjorli10
```

## Native frame delivery

Apple M5 with 16 GiB unified memory, AC, lid open, Darwin 25.6.0, Chrome 159.0.8154.113 and Node 22.23.5. The runway camera follows four 20 s legs. Live flight uses three 21 s legs alternating exterior, cockpit and exterior and continues out of the square. Te25 live snapshots and metrics come from the archived run. All native sessions retain 1280 × 800, 640 × 400 clouds, 160 × 100 marching, 832 × 520 reflection and two 1024 shadow maps. The [normal threshold](PERFORMANCE_BUDGET.md) requires mean ≥59.5 FPS, P99 ≤17.5 ms, at most 0.5% above 25 ms, maximum ≤50 ms and all complete ten-second windows ≥58 FPS. No discrete RTX 5070 Ti or hour-long battery and residency measurements were made.

| Run | Thermal state | Intervals | FPS | Median / P95 / P99 / max ms | Above 25 / 33.33 ms | Worst 10 s FPS | Leg FPS | Gate |
| --- | --- | ---: | ---: | --- | --- | ---: | --- | --- |
| finishctrl1 | nominal → nominal | 4780 | 59.74 | 16.7 / 16.7 / 16.8 / 50.0 | 20 / 8 | 59.3 | 59.90 / 59.75 / 59.70 / 59.60 | Pass |
| te27run | fair → fair | 4648 | 58.09 | 16.7 / 16.8 / 33.4 / 66.7 | 131 / 53 | 55.1 | 58.70 / 58.70 / 57.70 / 57.25 | Fail |
| te27return | fair → fair | 4659 | 58.23 | 16.7 / 16.8 / 33.4 / 66.6 | 126 / 49 | 56.3 | 57.45 / 58.75 / 58.45 / 58.25 | Fail |
| finishctrl2 | fair → fair | 4666 | 58.32 | 16.7 / 16.8 / 33.4 / 66.6 | 123 / 56 | 57.0 | 57.70 / 58.75 / 58.70 / 58.10 | Fail |
| te25live | fair → fair | 3622 | 57.48 | 16.7 / 16.8 / 33.4 / 83.3 | 142 / 60 | 51.3 | 54.58 / 59.34 / 58.53 | Fail |
| te27live | fair → fair | 3723 | 59.08 | 16.7 / 16.8 / 33.3 / 66.7 | 49 / 18 | 55.9 | 57.67 / 59.81 / 59.76 | Fail |

The revised runway mean was 58.16 FPS compared with 59.03 FPS for the controls. The paired changes were −1.65 and −0.09 FPS. The 1.42 FPS spread between controls exceeds the mean difference of −0.87 FPS. The warmer runs give no evidence that the visual changes alone account for the frame loss. Only the first control met all checks. The 2,324 m live flight averaged 59.08 FPS with its slowest window in the opening exterior leg. Neither the live flight nor the repeated runway trial met the sustained target.

The new runway reports have 36/37 and 36/36 terrain atlas stages committed and zero recorded staging failures or fallbacks. Live flight ended with 22/30 committed, also with no reported failures. The last nonempty runway draw used 42,113 of the adaptive near mesh's 178,536 triangles. Peak JavaScript heap samples reached 2,243 and 2,194 decimal MB. The short run does not establish a memory plateau or attribute delays to any particular GPU pass.

## Decision and limitations

The revised production build and 376 focused tests passed, including all 13 atlas levels for both native texture formats and the finest four compressed wrap checks. An independent re-encode produced byte-identical KTX2 and JPEG files. Chrome reported the 4096 × 2048 atlas on every candidate route with ASTC 4×4. The comparison command validated both evidence sets, wrote the [gallery](../../scripts/te2-review.html) and exited nonzero on frame pacing. Chrome exercised eight image pairs, four clips, a 7.5 s cross-build seek, divider drag, four map layers and six timing rows. The software fallback path was tested with fixtures. Only the compressed texture path was flown.

The wider foundation suite stopped before its browser stage with 426/428 passed. The standalone Babylon suite passed 185/188. The failures match the five original M3 failures in m2-render, m35-region, babylon-ridge-light and two babylon-temporal checks. Water type checking, 42 water tests and eight LS8 tests passed. The separate production WebGPU runs above are independent of the interrupted foundation suite.

**Keep the revised M3 opt-in.** Visual work is implemented in the reference square. Frame pacing and the remaining close foliage limitations prevent declaring full visual and performance acceptance. The next useful measurements would isolate terrain publication at the tail of each leg and the opening live exterior view, with matched starting thermals and GPU submission timing.
