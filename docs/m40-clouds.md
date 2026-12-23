# M40 · Cumulus groups over Romsdalen

The visual reference is the Norway MSFS 2024 flight at [0:32](https://www.youtube.com/watch?v=F-7i6U45bZQ&t=32s) and [8:16](https://www.youtube.com/watch?v=F-7i6U45bZQ&t=496s). Look for gaps between groups, a dominant crown and smaller clouds nearby. All imagery and code in the renderer come from the existing RidgeWings assets and implementation. No reference footage is shipped.

## What changed

The Bjorli region uses the same cloud field in Explorer and flight, including reflections and cloud shadows. Add `&scenery40=0` to a Bjorli URL and reload to see [M39](m39-clouds.md). Older inspection switches and the water and vegetation editors retain their previous paths. The setting stays fixed across terrain tile boundaries.

At sky initialization, [cloud-groups.js](../src/rendering/babylon/cloud-groups.js) makes one copy of the 512 × 512 RGBA weather map. It packs a blend of three spatial scales into the spare alpha channel. Wrapped offsets and quarter turns retain tile continuity. The original RGB bytes and source data stay intact. The existing wind displacement and texture filtering apply equally to the group pattern and the local weather.

[The shared density shader](../src/rendering/babylon/clouds-wgsl.js) opens spaces between weak low clouds and strengthens coherent groups, with a larger response in the deeper channel. This happens before the conservative empty-space test. Within each layer, stronger columns can grow taller while weaker neighbours flatten. The vertical remap preserves the endpoints and stays monotone. The effect fades out in a closed deck. Elevated layers retain their weather and height rules. Forecast inputs, the street and thermal guide, flight dynamics and simulated lift are unchanged. A taller visual crown does not guarantee a stronger climb.

The change adds arithmetic and can change the number of occupied samples. Texture reads per density evaluation, pass count, texture dimensions, march limits, resolution and scaling rules stay the same. No new per-frame CPU work is needed.

## Checks

Use Node 22 and run the Chrome checks serially. Use fresh build directories and new scenery labels for subsequent runs. The capture tools use ignored local storage.

```sh
node --test tests/m40-cloud-groups.test.mjs
npm run test:foundation
node scripts/m36-views.mjs control --m40
node scripts/m36-views.mjs final --m40
node scripts/m38-compare.mjs final --m40
node scripts/m36-views.mjs final --m40 --timing
node scripts/m36-views.mjs control --m40 --timing
node scripts/m36-views.mjs control --m40 --gpu
node scripts/m36-views.mjs final --m40 --gpu
npm run build -- --outDir tmp/m40/production
node scripts/m27-visual.mjs tmp/m40/production m40-groups
node scripts/m27-compare.mjs m40-groups
node scripts/m35-forest.mjs m40-groups
node scripts/m35-compare.mjs m40-groups
FLIGHTLINE_BUILD_DIR=tmp/m40/production FLIGHTLINE_SMOKE_DIR=tmp/m40/flight npm run test:flight-webgpu
FLIGHTLINE_BUILD_DIR=tmp/m40/production FLIGHTLINE_SMOKE_DIR=tmp/m40/cinema npm run test:flight-webgpu -- --atmosphere=cinematic
```

With `npm run dev` running, [compare all eight views](http://127.0.0.1:4173/tmp/m40/views-final/compare.html). The visual runs pin the cloud clock to 30 seconds for repeatability. The moving view translates 151 m over 270 frames. The LX9070 may show position lost during paused inspection. These short comparisons do not establish long-flight performance or stability through live weather updates.

## Observations

The combined low-channel map sum at full grouping was 98.9% of M39 before regional weather, height filtering and ray marching. This checks for excessive thinning at the input. Actual sky cover depends on the weather and view.

In the 2,000 m daylight view, the 10th to 90th percentile range of the first sustained bright cloud pixels grew from 92 to 136 px in Explorer and 148 to 157 px in the cockpit. Both used the same 1,116 sampled columns, excluding the yaw string. These are screen distances for one framing. There is more open sky between the dominant towers, though some distant bases still merge and close wisps can look soft.

The backlit strip's temporal RMS fell from 0.59 to 0.55 in Explorer and 0.55 to 0.53 in the cockpit. The horizontal ripple metric rose from 0.38 to 0.42 and 0.31 to 0.33 respectively. The outlines moved within this crop, so the measurement includes different edges. It cannot isolate banding. Both versions had zero bright leaks in the cliff mask.

## Performance

Apple M5 MacBook Air on AC with lid open, macOS 26.6.2, Chrome 159.0.8154.113 WebGPU, AS 33 Me, 1440 × 900, standard atmosphere, cinematic clouds, 1.00 scale, 720 × 450 resolve, 180 × 113 march. Each view used 30 warmup and 240 measured animation frame intervals.

The median was 16.7 ms throughout. The table shows p95 frame intervals in ms. The first run captured strips between timing windows. The repeat ran M40 first and omitted the strips.

| View | First M39 | First M40 | Repeat M39 | Repeat M40 |
| --- | ---: | ---: | ---: | ---: |
| Explorer 2,000 m | 16.7 | 33.3 | 16.7 | 16.7 |
| Explorer backlit | 16.7 | 33.3 | 16.8 | 16.7 |
| Explorer near | 16.8 | 16.7 | 16.7 | 16.7 |
| Explorer moving | 16.7 | 16.8 | 16.7 | 16.7 |
| Cockpit 2,000 m | 33.4 | 33.3 | 16.7 | 16.7 |
| Cockpit backlit | 33.4 | 33.4 | 16.8 | 16.7 |
| Cockpit near | 33.3 | 33.3 | 16.7 | 16.7 |
| Cockpit moving | 16.8 | 33.4 | 16.7 | 16.7 |

Three views had worse tail latency in the first comparison. The repeat recorded one interval above 25 ms in 1,920 M40 intervals (backlit Explorer) and zero for M39. The first result did not persist, but the source of the variation remains uncertain.

Separate Explorer GPU timestamps for the cumulus pass measured 3.01 / 2.23 / 3.15 / 3.80 ms with M39 and 1.90 / 2.10 / 2.79 / 2.69 ms with M40 in daylight, backlit, near and moving order. The corresponding shadow cascade medians were 0.52 / 1.18 / 0.52 / 0.72 and 0.33 / 1.05 / 0.52 / 0.52 ms. Clock speeds and the amount of visible cloud vary. These samples cannot establish a general speedup.

## Regression results

Node 22.23.5 passed all 615 foundation tests with none skipped, including the new map, shader and profile tests. The production build passed with a chunk size advisory. Standard and cinematic Bjorli WebGPU flights both verified the new shader and passed the instrument atlas comparison with zero changed pixels.

All six M27 views passed. Sjoa's detail ratio of 1.1188 was close to the 1.12 upper limit. Both M35 views passed appearance, geometry, motion, frame and refresh checks. Median / p95 frame times were 16.7 / 16.7 ms in Explorer and 16.7 / 16.8 ms in flight at the original M35 settings. SHA-256 checks confirmed that both frozen manifests stayed unchanged.

## M40 completion · Edges, openings and sunlit crowns

The following comparisons use **opening M40** as the control. Add `&cloudCrowns=0` to keep the opening grouping with the previous erosion and reconstruction. The earlier `&scenery40=0` still restores M39. Both cameras use the same regional selection. No new assets, render passes, textures or additional samples were introduced.

- Low cloud groups respond more strongly to weak patches of the wind-driven weather map. Growth remains capped in the denser patches. The combined map sum is 97.6% of the original RGB input at full strength, compared with 98.9% for opening M40. Gaps are fixed in the moving field so a change in camera distance cannot open or close a gap by itself.
- A steeper cutoff uses the existing detail volume to carve folds. The common condensation level and forecast ceiling stay fixed. Cloud lighting, reflections and shadows sample the same density.
- In the interleaved colour pass, the existing four margin samples provide both opacity and colour. A difference measured at equal opacity restores local contrast only when the whole footprint is nearly opaque. Clamping to the observed bounds limits overshoot. The final composite treats shaft-only opacity up to 0.22 as before and preserves the depth calculation.
- The first trial left small detached fragments on the illuminated edges and visibly amplified horizontal lines. Its backlit Explorer temporal RMS rose from 0.55 to 1.03. That version was discarded.

### Reproduction

Use the local June 11 MET Norway forecast and observation archive. The route producer runs JSBSim at 120 Hz and writes the aircraft track and weather samples. Each WebGPU run renders one pose per simulated second. Capture at the five stops happens separately after the timed replay. Use the same archive for both renderers.

```sh
node scripts/m31-cross-country.mjs --circle --msl=2300 --m40
node scripts/m36-views.mjs control --crowns
node scripts/m36-views.mjs final --crowns
node scripts/m36-views.mjs control --crowns --gpu
node scripts/m36-views.mjs final --crowns --gpu
node scripts/m36-route.mjs --m40=control
node scripts/m36-route.mjs --m40=final
node scripts/m38-compare.mjs final --crowns --route
```

[Open the local comparison](http://127.0.0.1:4173/tmp/m40/finish/views-final/compare.html) with Vite running. The two magnified crops show a single frame each. The edge and detail diagnostics average eight frames and exclude the yaw string. The gap measurement counts pixels where blue exceeds red by at least 16 in a fixed 182 × 38 px valley strip. The interior measurement compares each pixel to four neighbours five pixels away on the central crown. These are framing-specific proxies for visible separation and local contrast. They cannot identify individual clouds, infer cloud depth or measure real sky coverage.

### Bjorli to Molde

The AS 33 Me air start used 2,300 m MSL and the archived 11 June 2026 weather from 12:00 UTC. The aircraft flew 80.31 km in 39 min 55 s, including three circles gaining 122 m in a thermal. It reached within 500 m of Molde Årø at 1,066 m MSL, with a minimum terrain clearance of 696 m. No landing was attempted. The route sampled 160 weather fields and 2,396 poses. Local low cloud cover ranged from 0.024% to 16.41%. Middle cloud cover reached 70.6% at the final weather sample. The denser daylight, backlit and near-cloud tests above complement this relatively clear flight. This is an accelerated flight and cockpit replay, with no real-time endurance measurement.

### Matched visual checks

The final filter corrects colour and opacity before temporal blending. The screen-space edge correction activates when the local opacity span exceeds 0.22. Reducing the blue-noise offset range from 0.26 to 0.13 of a step keeps lighting samples centred. The temporal filter trades a little responsiveness for less variation on the bright rim. With valid unclipped history, 43–48% of a static pixel's original weight remains after a 16-frame cycle.

| Metric | Explorer opening | Explorer final | Cockpit opening | Cockpit final |
| --- | ---: | ---: | ---: | ---: |
| Median central transition, px | 5.91 | 3.70 | 4.66 | 4.34 |
| Blue fraction of gap strip | 22.0% | 29.1% | 14.9% | 22.3% |
| Crown interior contrast RMS | 2.23 | 3.06 | 2.02 | 3.00 |
| Daylight temporal RMS | 0.429 | 0.465 | 0.391 | 0.436 |
| Backlit temporal RMS | 0.555 | 0.490 | 0.530 | 0.473 |
| Backlit horizontal ripple RMS | 0.417 | 0.464 | 0.337 | 0.389 |

The 206-column transition measures the first blue-to-neutral crossing on the central crown. Contrast and temporal measurements are in display luma units on a 0–255 scale. Both builds passed the shadowed cliff check. Small horizontal traces are still visible in very thin wisps. The backlit crops include moved edges, and some distant formations still share a base. An extensive mid-level forecast deck near Molde remains continuous.

### Performance and regression checks

The machine and quality settings match the opening tests above. The eight ordinary frame-time samples per version had 16.7 ms medians, p95 at 16.7–16.8 ms and no interval above 25 ms in 1,920 intervals. The accelerated WebGPU route retained seven terrain levels with no failed loads or browser errors. Each run had 2,395 intervals.

| Route | Median ms | p95 ms | p99 ms | Peak ms | Over 25 ms | Over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Opening M40 | 16.7 | 16.8 | 16.8 | 33.4 | 23 | 0 |
| Final M40 | 16.7 | 16.7 | 16.8 | 50.0 | 19 | 1 |

The 50 ms interval was at 62.16 km, pose 1829, between weather updates. The final replay recorded one 33.3 ms interval on an update at pose 90. An intermediate filter produced two 50 ms intervals on its replay. There is no evidence tying the longest interval to a particular shader.

### GPU diagnostic and repeat commands

Separate GPU timestamp captures were sensitive to run order. In the first moving Explorer view, the cloud march measured 1.51 ms in the control and 4.92 ms in the final. The landscape pass moved from 2.85 ms to 8.95 ms at the same time. Reversing the order gave 1.51 ms and 3.80 ms for the two marches. These captures do not isolate the cloud change.

The optional [paired diagnostic](../scripts/m40-cloud-pair.mjs) uses a test-only Vite transform to run the other colour march and its two alternating history buffers immediately after the active ones. Both use the same camera, time, weather and active shadow atlas. The second output stays offscreen. Changing the active version reverses submission order and determines which shadow atlas both use. The duplicate work makes frame rate in this test unsuitable for comparison to normal flight. Timestamps are rolling GPU pass medians, not total frame time.

| View | Opening / final ms, opening first | Opening / final ms, final first |
| --- | ---: | ---: |
| Daylight march | 2.62 / 2.75 | 3.74 / 3.60 |
| Sunward march | 2.56 / 2.75 | 2.49 / 2.42 |
| Nearby march | 3.21 / 3.01 | 2.62 / 3.05 |
| Moving march | 2.82 / 2.85 | 2.92 / 3.08 |

The march varied by up to 0.43 ms in the pair. History timings varied more than in the single-pipeline runs. In the nearby view, the two alternating history buffers were 0.79 / 1.21 ms for opening and 1.18 / 1.41 ms for final with opening first. With final first they were 0.82 / 0.92 ms and 1.31 / 1.31 ms respectively. The additional reconstruction arithmetic can cost GPU time, especially near clouds. The short ordinary camera tests do not establish identical performance on every device.

```sh
node scripts/m36-views.mjs final --crowns --paired
node scripts/m36-views.mjs control --crowns --paired
node scripts/m36-route.mjs --m40=final --window=1829
node scripts/m36-route.mjs --m40=control --window=1829
npm run test:foundation
npm run build -- --outDir tmp/m40/finish/production
node scripts/m27-visual.mjs tmp/m40/finish/production m40-crowns
node scripts/m27-compare.mjs m40-crowns
node scripts/m35-forest.mjs m40-crowns
node scripts/m35-compare.mjs m40-crowns
FLIGHTLINE_BUILD_DIR=tmp/m40/finish/production FLIGHTLINE_SMOKE_DIR=tmp/m40/finish/flight npm run test:flight-webgpu
FLIGHTLINE_BUILD_DIR=tmp/m40/finish/production FLIGHTLINE_SMOKE_DIR=tmp/m40/finish/cinema npm run test:flight-webgpu -- --atmosphere=cinematic
```

Node 22.23.5 passed 619 foundation tests, none skipped. Production bundling passed with the chunk size advisory. Both standard and cinematic flights verified the new shader markers and recorded zero changed pixels in the 2560 × 2560 instrument atlas test. All six M27 comparisons passed, with Sjoa at 1.1170 against the 1.12 upper limit.

### Normal-speed checks around 62.16 km

The window probe follows interpolated poses for eight seconds at wall-clock speed around pose 1829. The start is allowed to settle before timing. The separate readback around the next weather update at 1830 s reported history reuse throughout in all four checks. Both versions suffered slow frames during this later test session. System load varied, and the two comparisons disagree about which version is faster. The second set followed a 160-second pause and a repeat of the M35 check.

| Run | Intervals | Median ms | p95 ms | Peak ms | Over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| First final | 188 | 33.4 | 83.3 | 133.3 | 73 |
| First opening | 150 | 50.0 | 100.0 | 166.7 | 105 |
| Second final | 146 | 50.0 | 99.9 | 183.3 | 105 |
| Second opening | 203 | 33.3 | 66.7 | 100.1 | 62 |

### Frozen vegetation check

All runs use the existing M35 scene at 1100 × 700. For the opening comparison an ignored local copy of the M35 capture tool added `&cloudCrowns=0` to the URL and adjusted relative import paths. The capture timing and frozen comparison script stayed unchanged. These intervals are median / p95 in ms.

| Run | Explorer | Cockpit |
| --- | ---: | ---: |
| Final, first check | 16.7 / 16.8 | 16.7 / 33.4 |
| Final, repeat | 16.7 / 33.3 | 33.3 / 33.4 |
| Opening | 16.7 / 16.8 | 16.7 / 16.8 |
| Final, after idle period | 16.7 / 33.4 | 33.3 / 50.0 |
| Opening, reverse order | 16.7 / 33.4 | 50.0 / 66.8 |
| Final, reverse order | 33.3 / 33.4 | 33.3 / 50.0 |

All six runs passed appearance, instance count, triangle count, motion and refresh checks. The final renderer missed the cockpit frame limit on all four attempts. Opening M40 passed on its first capture and missed both frame limits on the later comparison. The one-minute system load average ranged from 2.56 after the pause to 23.03 during the last check. The results do not identify a single cause or rule out a rendering regression. Performance acceptance remains open. The final renderer is active in both Bjorli cameras with the opening comparison available using `&cloudCrowns=0`. SHA-256 verification confirmed both frozen benchmark manifests are unchanged.

## Close cumulus follow-up

The [motor glider photograph over western Norway](https://limanovember.aero/post/2021/04/first-time-in-glider/prop_stopped_2.jpg) shows diffuse grey undersides and thin irregular fringes. The [fjord photograph](https://stunningoutdoors.com/wp-content/uploads/2018/08/75A7418.jpg) shows compact sunlit lobes beside darker recesses. These are qualitative references with different weather and exposure. No photograph is bundled or used as a texture.

- The M40 close adjustment is strongest up to 1.6 km and fades out at 5.6 km. It uses sample distance in the cloud field and opacity-weighted distance during reconstruction and compositing. The original far response remains in place. A pixel that combines several depths can show intermediate behaviour.
- The existing wind-advected 32³ detail volume controls erosion of nearby low clouds. Its lower and upper deciles are about 0.57 and 0.82. Thinner pockets break up more near the base. Light rays use the same function. The adjustment does not move the noise coordinates, change simulated lift or modify forecast coverage.
- For nearby view rays, spread the existing blue-noise offset over more of each step to suppress visible bands across sloping faces. Preserve the step sequence, count, texture reads and lighting jitter. This trades some fine grain for smoother gradients. Recover less contrast on translucent edges and retain near-neutral skylight under dark clouds. Fully transparent sky, shafts alone and the distant silhouette keep their previous response.
- Run `node --test tests/m{36,37,38,39,40}-*.test.mjs` and `npm run build -- --outDir tmp/cloud-edge/production`. The shader tests check the fade, opacity response, interval bounds, shared density and sampling budgets. These checks do not measure GPU cost.

For visual review, use the M40 pinned scene with a 30 s cloud clock in Explorer and AS 33 Me cockpit, 1440 × 900. The local capture uses the daylight, low sun and near shots from `scripts/m36-views.mjs --crowns` plus the following poses at 14:00 on 21 June, 49% low cover, 1,550 m base and 2,150 m depth. Positions are relative to Bjorli in metres with heights relative to its 583 m datum. Compare the clouds independently of terrain streaming.

| View | X | Z | Height | Heading | Pitch |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flank | -23700 | -25710 | 1460 | 116° | -5° |
| Below base | -23200 | -25450 | 1070 | 116° | 14° |
| Across ridge | -24648 | -26160 | 1720 | 305° | 0° |

Chrome 159 WebGPU captured the six poses above and in the M40 sequence with the original and revised shaders in both modes. The local slider is in `tmp/cloud-edge/compare.html`. The underside showed substantially less horizontal striping. In the below-base image, average green over columns 580–819 per row for rows 235–345. The mean absolute second difference of those row averages at a four-pixel spacing fell from 1.49 to 0.39 in Explorer and 1.04 to 0.30 in the cockpit. This is a local banding diagnostic sensitive to both shading and real detail. It is not a photographic similarity score. Very close bright lobes can still look smoother than photographs, and these pinned views do not certify temporal stability in a moving flight.

## Fine detail on nearby sunlit cumulus

The two Norwegian photographs above guided the contrast between small illuminated tufts and sheltered folds. The existing 3D erosion texture moves with the cloud. Its filtered value also supplies a signed lighting signal, attenuated by local growth, detail level and camera distance. This is a visual approximation of small-scale self-shading. The camera march weights it by daylight and sunward transmission. The detail term cannot affect extinction, the shadow atlas, the reflected march, the weather model or flight dynamics. Overlapping elevated layers suppress the extra fold lighting.

The interleaved colour filter recovers more of the existing neighbouring colour contrast inside opaque nearby clouds, bounded by the sampled colour range. It keeps the previous edge opacity and depth calculations. Both effects fade between 1.6 and 5.6 km. A pixel containing both near and far cloud uses its opacity-weighted range for filtering. No texture, additional texture lookup, render pass, change of resolution or change to the number of ray steps is required.

Run `node --test tests/m{36,37,38,39,40}-*.test.mjs tests/babylon-cloud*.test.mjs tests/babylon-sky.test.mjs` and `npm run build -- --outDir tmp/cloud-turbulence/production`. For routine browser checks use `node scripts/m36-views.mjs sunlit --crowns` with a fresh label. The local comparison in `tmp/cloud-turbulence/compare.html` uses the six poses described above and copies of the shaders from immediately before this change. The older `cloudCrowns=0` switch also removes other M40 work and cannot isolate this change.

Chrome 159.0.8154.113 WebGPU, Apple M5, 1440 × 900, cinematic clouds, scale 1, 720 × 450 history and 180 × 113 interleaved march. The following timings are measured milliseconds. Each pair shows original → revised. The GPU columns use a diagnostic Vite server running both passes on the same frame and shadow atlas. The frame columns use separate single-view launches with GPU timestamps enabled, 30 warm-up frames and 126 measured frames per pose. Moving replays advance 0.50 m east and 0.25 m south per frame. These short replays do not simulate a full cross-country flight.

| Mode | Paired march median | Frame median | Frame p95 |
| --- | --- | --- | --- |
| Explorer fixed | 3.15 → 3.15 | 16.7 → 16.7 | 33.4 → 16.8 |
| Explorer moving | 4.06 → 4.00 | 16.7 → 16.7 | 16.7 → 33.4 |
| Cockpit fixed | 1.61 → 1.64 | 16.7 → 33.3 | 33.3 → 33.4 |
| Cockpit moving | 3.08 → 3.08 | 33.3 → 16.7 | 33.4 → 33.4 |

The initial version showed up to 0.17 ms extra march cost with reversed draw order. The final version skips calculations at zero near weight. The paired march differences were within 0.06 ms. History pass differences reached 0.07 ms in either direction. Full-frame intervals were variable, so frame pacing parity is unconfirmed.

In the below-base photo comparison pose, green-channel RMS contrast against four neighbours six pixels away rose from 1.12 to 1.88 in Explorer and 0.98 to 1.82 in flight (columns 548–909, rows 236–351). At a one-pixel offset it rose by only 0.04 and 0.03 respectively. The fixed-camera eight-capture strip across the same face showed a p95 change of two green levels between presentations in both modes, up from one in the original. Fine grain remains possible. These local measures describe detail and stability, not photographic fidelity.

### Nearby lighting grain

The shared Explorer and flight colour resolve now gives clipped history up to 52% of the incoming lighting contribution. It matches opacity before blending. The normal alpha, range, edge response, sunlit detail and shadow calculations stay in place. No extra texture reads, render passes or spatial blur are used. The extra weight fades from 1.6 to 5.6 km using the reconstructed cloud range. It vanishes when either the footprint minimum or history opacity falls to 0.76, reprojected movement reaches 2.5 history pixels per frame, or range disagreement reaches 22% (250 m reference minimum). Newly exposed strips still start with the current rays. Slow lighting changes in dense cloud can take longer to settle. Fast pans and thin wisps can retain the original noise.

Use the focused Node suite above and `npm run build -- --outDir tmp/cloud-grain/production-final`. For the local comparison, `node tmp/cloud-grain/pair.mjs guard --crowns --paired` and the same command with `reverse` exchange the active and offscreen pre-edit passes. `node tmp/cloud-grain/strip.mjs paired-reverse paired-guard` measures the eight pinned below-base captures per camera. These temporary Vite diagnostics use the same Chrome, M5 and cinematic settings as above. The original is the preceding sunlit fold shader with all M40 features enabled.

| Camera | Temporal RMS before → after | Six-pixel contrast before → after | Twelve-pixel contrast before → after |
| --- | --- | --- | --- |
| Explorer | 0.720 → 0.464 | 1.69 → 1.67 | 3.91 → 3.87 |
| Cockpit | 0.633 → 0.421 | 1.75 → 1.72 | 4.05 → 3.99 |

Temporal RMS measures deviations from each pixel’s eight-capture mean in 8-bit green levels across a 380 × 124 cloud patch at (540, 232). Contrast compares the mean image with four axial neighbours inside that patch. The captures are separate presentations with variable cadence. These measurements isolate a dense sunlit face and do not predict grain everywhere along the route. Paired median GPU times for history buffer 0 were 0.13–0.20 ms in both versions. The final paired medians matched at reported precision in stationary and moving views for both cameras. The local viewer uses the final filter for sample playback. Its full-frame stills predate the zero-weight optimization.

For Bjorli to Molde, `node scripts/m31-cross-country.mjs --circle --msl=2300 --m42` and `node scripts/m36-route.mjs --m42=final` are the source protocols. Local copies in `tmp/cloud-grain/` isolate outputs and substitute the saved pre-edit temporal shader for control runs. The AS 33 Me flew 80.31 km from a 2,300 m MSL air start with archived 11 June MET Norway and Frost weather. Three thermal turns gained 122 m. JSBSim ran 287,398 steps at 120 Hz, finishing within 500 m of Molde after 39 min 55 s at 1,066 m MSL. No landing was attempted. Chrome replayed 2,396 one-second poses with 160 weather fields, accelerated to one pose per rendered frame. This stresses scenery streaming and is unsuitable for measuring normal-speed grain. The five settled stops were outside timing.

| Run order | Median ms | p95 ms | p99 ms | Peak ms | Frames over 40 ms |
| --- | --- | --- | --- | --- | --- |
| Original 1 | 16.7 | 33.3 | 33.4 | 100 | 9 |
| Revised 1 | 16.7 | 33.4 | 50.1 | 100 | 99 |
| Revised 2 | 16.7 | 33.4 | 50.0 | 83.4 | 64 |
| Original 2 | 16.7 | 33.4 | 50.0 | 83.3 | 42 |
| Final with early exclusion | 16.7 | 33.4 | 50.0 | 100.1 | 27 |

The two initial revisions evaluated the filter even when its contribution was zero. After these runs, the shader skips that arithmetic entirely outside the eligible footprint. The final replay (`node tmp/cloud-grain/guard.mjs --m42=final --timing`) fell within the controls’ range for frames over 40 ms. All five runs kept seven terrain levels, applied all weather updates and reported zero failed terrain loads and browser errors. Streaming workload varied between runs. One final replay cannot establish frame-time parity under all conditions. The M27 visual and M35 vegetation manifest checksums matched the pre-edit files. No baselines were regenerated.
