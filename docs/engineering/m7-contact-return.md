# M7 · Contact lighting and runway pipeline preparation

[Decision](adr/0025-contact-return.md) · [Previous observations](m7-occlusion.md) · [Reproduction commands and flags](m7-environment.md)

## Scope

The two supported WebGPU paths now estimate diffuse return from nearby surfaces during the existing contact pass. The Me uses linear scenery before temporal accumulation. Other supported flights use resolved depth before tone mapping. No exposure change. Local tree shadows now have a distinct trunk and asymmetric crown for spruce, pine and birch. These changes use shared rendering code. Only the standing-wave preparation is specific to the mapped Bjorli river.

## Isolation

Two separate 20 s te53 runway probes logged shader creation and the single-sample RGBA16Float pipeline with two depth samplers at 13.048 s and 13.028 s. This matches the 13.066 s location of the prior 250 and 300 ms gaps. Neither instrumented probe reproduced the full stall. There was no substantial main-thread GC there. The second trace identified the local standing-wave shader via its vertex layout and reflection bindings. These are diagnostic observations, not proof that compilation alone explains all missed frames.

The intermediate te54 build moved shader creation to briefing but still created a pipeline at 13.028 s. The async and live descriptors used identical shader modules. Only the live fragment target had alpha blending enabled. The final te55 build holds the requested blend mode while constructing each group.

## Checks

- Run the focused tests in the previous note and add `node --test tests/*pipeline*.test.mjs tests/*rapid*.test.mjs`. 146 and 26 tests passed. Coverage includes matching the worker's layout, lifetime of the hidden triangle, sampler bindings, cached geometry and overflow.
- `node scripts/m7-occlusion-webgpu.mjs http://127.0.0.1:4173/` measured 0.14583 occlusion for the raised neighbour. All eight rejection cases stayed at zero. The coloured fixture returned RGB 0.09451, 0.08845, 0.08542 after shading. This verifies direction and energy bounds, not calibrated scene radiance.
- Separate te54 AS 33 Es Chrome probe observed 355 four-sample R32Float depth resolves and no reported errors. This is an activation check only.
- The te55 diagnostic captured the matching blended async descriptor 17.475 s before the pass. There was no corresponding pipeline creation at 13 s and intervals across 12.949–13.183 s were 16.6–16.8 ms. Other river pipelines appeared at 16.2, 17.5 and 19.1 s. Raw probes are under ignored tmp/qa13.
- `npm run test:foundation` stopped after 430 passes and two failures. Both appear in the older foundation.log and gfoundation.log too. The M2 ground shader regex and M35 regional tree inventory snapshot remain unresolved. Later stages of that command and its optional --webgpu mode did not run.
- Production bundle via Vite build API with copyPublicDir disabled and a separate APFS clone of public, plus the same local ENLB geometry and field binaries as te53. Existing chunk size warnings. The separate copy avoids duplicating the full public tree on a nearly full disk.

## Five-metre visual comparison

Independent forest capture at 1280 × 800 with cinematic clouds. Compare the matched poses in tmp/bjorli10/m7cand53visual and m7cand55visual. These are mean 8-bit display luma values using the same crops as te53.

| Subject | Frame | te53 | te55 |
| --- | ---: | ---: | ---: |
| Spruce | 195 | 77.03 | 77.45 |
| Roots | 195 | 55.11 | 55.06 |
| Birch | 450 | 91.96 | 92.23 |
| Open ground | 450 | 76.78 | 76.86 |
| Sky | 450 | 139.73 | 139.69 |

The changes around trunks and foliage are subtle in these views. No obvious new sky halos. Motion and animation differ slightly between runs, so small changes in the means cannot establish the contribution of individual effects. Some sprays still look flat and bright, especially in the centre of frame 195. This does not establish parity with MSFS 2024.

## Timing

Apple M5 MacBook Air, 16 GB, Darwin 25.6.0, Chrome 159.0.8154.113 WebGPU Metal, AC, lid open. Native 1280 × 800. Timings are Chrome animation frame intervals. Use the te53 thresholds unchanged. Forest and runway are 80 s scripted replays at five metres with flight physics paused. Live is a 63 s AS 33 Me flight including camera cuts. Local labels under tmp/bjorli10 and tmp/m140 use the m7cand prefix.

| Session | FPS | P99 ms | Max ms | Over 25 ms | Lowest 10 s FPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| 55forest | 60.002 | 16.8 | 16.8 | 0 | 60.0 |
| 55runway, interrupted | 55.453 | 49.9 | 183.4 | 237 | 35.2 |
| 55runway2 | 59.890 | 16.8 | 50.1 | 8 | 59.6 |
| 55live | 59.669 | 16.8 | 66.7 | 16 | 58.3 |
| 55runway3 | 59.940 | 16.8 | 33.4 | 5 | 59.8 |

The first runway test included a recorded 300 s macOS sleep and cannot represent continuous performance. The second woke during setup, then missed only the maximum by 0.1 ms at 2.667 s. The third used temporary sleep inhibition through setup and timing. It passed, with 16.6 ms at 13.066 s and the first slow interval at 13.500 s.

Live 55 missed the maximum at 1.183 s. Thirteen of 16 missed intervals occurred in the first 3.47 s. Native imagery grew from two layers to five in the first three seconds. The camera cuts at about 21 and 42 seconds took 50 and 33.4 ms. The measured flight distance was 2.32 km.

## Final candidate te56

The only production difference from te55 is bounded departure preparation. `node --test tests/departure-prime.test.mjs tests/terrain-flight.test.mjs` passed six checks. Live time to ready increased from 7.85 to 9.94 s. Preparation used 2.64 s, including 1.90 s waiting after other work. All requested zooms (18, 14, 17, 13) were resident without timeout. Five rings were present at the first live sample. Slow frames fell from 16 to eight. The largest interval occurred at the first camera cut, 21.033 s into the 2.323 km live flight.

| Session | FPS | P99 ms | Max ms | Over 25 ms | Lowest 10 s FPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| 56live | 59.860 | 16.8 | 49.9 | 8 | 59.5 |
| 56forest | 60.002 | 16.8 | 16.8 | 0 | 60.0 |
| 56runway | 59.977 | 16.8 | 33.3 | 2 | 59.9 |

All three passed the existing native gates (mean ≥59.5, P99 ≤17.5 ms, ≤0.5% over 25 ms, maximum ≤50 ms, worst 10 s ≥58 fps). Nominal thermal state throughout. Runway slow frames were at 12.516 and 53.115 s. At 13.066 s the interval was 16.7 ms. No quality settings, terrain distances or tree counts were reduced. The live maximum is close to the limit. These individual runs do not guarantee uninterrupted 60 Hz, thermal endurance or results on other hardware. No separate RTX test or broad cross-region inspection was performed.

Reproduce the previous commands with build=tmp/p1/te56 and separate labels m7cand56forest, m7cand56runway, m7cand56live and m7cand56visual. Prevent sleep for the duration of the measurement and allow at least 65 s cooldown between timing runs. The live URL includes bjorli10=native, terrainFlow=1, gpuFlow=1, terrainDetail=1, probeBands=1, exteriorQueue=1, terrainV2=1 and terrainM2 through terrainM6 set to 1.

Final te56 visual recording and five matched frames completed without browser errors. Corresponding te56 luma for spruce, roots, birch, open ground and sky was 77.28, 54.91, 92.32, 76.81 and 139.59. The small te53 differences persist. The four additional checks in `node --test tests/crown-packing.test.mjs` passed.
