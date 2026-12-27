# M61 · Convective volumes

Select **M61 · Convective volumes** under Weather → Cloud mode in a Bjorli flight or Explorer. For a one-off flight use `/?location=bjorli&aircraft=as33me&preview=cockpit&cloudMode=convection`. Open `/clouds.html?cloudMode=convection` for a synthetic formation with an M60 comparison. M61 remains optional. See the [Takram Vanilla default and saved preferences](m60-thermal-plumes.md#return-to-takram-vanilla) for normal Bjorli flight and Explorer.

## Density and illumination

M60 interpolates between moisture at two heights with one ceiling per column. M61 accumulates overlapping moisture columns in a world-aligned 192 × 192 × 20 R8 volume over 19 km. More slices are allocated near condensation. Supply, cloud amount, source depth, orientation and shear drive the volumes. A deterministic source seed controls asymmetry. The same moving parcel stays coherent across grid shifts. The shader adds oblique folds and erodes the surface, blending into the regional weather field near the grid boundary. Upper layers retain the existing weather model.

The camera, sun, shadow atlas and reflection share this density. Direct attenuation, the broad scattering order and transmission before the shadow atlas determine the balance of sunlight and cooler diffuse fill. The first short solar interval can reuse extinction from the camera march. No new render pass or increase in ray count is required. The volume does require 720 KiB per upload versus 144 KiB for the M60 guide. Only choosing M61 allocates the new texture.

These are visual approximations for summer soaring. They do not calculate liquid water in physical units. Lift, flight dynamics, condensation sources and weather cadence are unchanged. Residual moisture can outlive lift. Thermal positions cannot be recovered exactly from a cloud outline. The local grid shares the regional condensation level. Fine breakup below the grid spacing comes from filtered noise.

## Reproduction

Use Node 22, Vite and Chrome with WebGPU. The route commands consume the archived M42 track and weather under `tmp/m42/finish/route-06-11-2300/`. Run sequentially. Captures and measurements are local under `tmp/m61/` and `tmp/cloud-motion-*/`.

```sh
node --test tests/m{39,40,43,47,48,49,50,51,52,53,57,58,59,60,61}*.test.mjs tests/*cloud*.test.mjs tests/babylon-{sky,temporal}.test.mjs tests/*thermal*.test.mjs
npm run build -- --outDir tmp/m59/build
node scripts/m36-route.mjs --m61=control
node scripts/m36-route.mjs --m61=final
node scripts/m36-route.mjs --m61=final --timing
node scripts/m36-route.mjs --m61=control --timing
node scripts/cloud-motion.mjs --m61
node scripts/m36-route.mjs --m61=control --window=15
node scripts/m36-route.mjs --m61=final --window=15
node scripts/m61-cloud-gpu.mjs
```

## In-game review

Apple M5, AC power, lid open, Chrome 159.0.8154.113 WebGPU, 1440 × 900, standard atmosphere and cinematic clouds. Both modes retain the 720 × 450 history and 180 × 113 interleaved march. The cockpit replay renders the AS 33 Me over 80.305 km from Bjorli to Molde with 2,396 archived poses and 160 weather fields. It advances a second per displayed frame with JSBSim paused. This stresses the upload path on almost every frame. Normal flight refreshes sources at 2 Hz and Explorer at 1 Hz.

The external backlit view shows a less regular crown, distinct side growth and a broad, still overly smooth shaded face. The cockpit views show distinct banks at Bjorli, a mostly clear middle section, thin layers approaching the coast and a soft dark cloud over Molde. These views do not establish photographic parity or freedom from flicker.

| Accelerated run in order | Median ms | p95 ms | p99 ms | Frames over 40 ms | Final cliff vertices |
| --- | ---: | ---: | ---: | ---: | ---: |
| M60 | 16.7 | 33.3 | 49.9 | 27 | 216,304 |
| M61 | 33.3 | 50.0 | 66.7 | 243 | 352,475 |
| M61 timing | 16.7 | 33.4 | 50.0 | 47 | 229,615 |
| M60 timing | 33.3 | 50.0 | 66.7 | 202 | 338,929 |

All four runs reached Molde with zero reported browser errors. In both pairs the second run was slower and finished with more streamed cliff geometry. The vertex counts are an endpoint observation, insufficient to identify the cause. Both M61 runs also had more frames over 40 ms than the M60 run at the corresponding median. Keep M61 optional pending repeatable whole-scene performance.

The separate 49-draw chase inspection checked all 16 interleave phases under a fixed sky. Edge RMS after rotation compensation was 0.699 green levels during a turn and 1.133 during translation. Earlier M60 results were 0.583 and 0.925. The masks differ with shape and translation includes parallax. This test gives no evidence of reduced flicker. Shader work still needs to be assessed in motion, especially near bright edges.

22 atmosphere source files and the M27 and M35 benchmark files matched their previously recorded SHA-256 checksums.

The 8-second real-time cockpit window centered on track second 15 measured 16.7 ms median and 33.4 ms p95 for both modes. M60 recorded 401 frames with three over 40 ms and a peak of 100.1 ms. M61 recorded 389 frames with six over 40 ms and a peak of 66.7 ms. The separate sky strip readback across that weather boundary gave luminance RMS of 0.283 for M60 and 0.292 for M61 at the update, both below their respective median frame differences. The window uses the replay's 1 Hz source refresh. This is a short check, separate from the accelerated full route.

In the isolated moving 19-source Cloud Lab field, Chrome's reported median cumulus GPU time was 3.41, 2.42, 2.42 and 3.28 ms in M60 / M61 / M61 / M60 order after at least 360 frames per pass. An earlier run yielded 3.34, 2.42, 2.42 and 3.34 ms. This measures a synthetic cloud pass only. It excludes the extra CPU cost of rebuilding and transferring the 3D field, and different clouds can cover different pixel counts.

## M61 follow-up · Cloud bases and movement

The changes apply to **M61 · Convective volumes**. The new lighting input carries signed relief from the same large and small eddies that erode the cloud. Weaker margins open up near the condensation shelf. The underside receives a diffuse contribution modulated by local transmission and the water content of the column. These are shading approximations. They do not add moisture, lift or new thermal markers to the atmosphere model.

M61 uses linear phase weights for the shifted ray grid, narrows the depth jitter to the central 42% of each interval and varies the refresh weight less during coherent rotation. When four neighbouring ray velocities disagree, their average can pull a background cloud into a foreground edge. The filter gives the current colour and range more weight across those boundaries. There are no extra texture lookups, history buffers, ray steps or render passes. The history reset and adaptive resolution rules stay unchanged.

### Turn check

Run `node scripts/cloud-motion.mjs --m61` and repeat with `--near`. The fixed-sky AS 33 Me chase test uses 49 consecutive draws per view. The camera turns 8 degrees with simultaneous pitch and roll, then moves 1 m east and 1 m south per frame. The near view uses a 29° starting pitch over the local point (−6768, 101) m, with the original inspection at 9°. Checks require consecutive phases and valid history. Motion captures are separate from timing.

| View | Turn RMS before / after | Turn p95 before / after | Mean edge gradient before / after | Translation RMS before / after |
| --- | ---: | ---: | ---: | ---: |
| Wider view | 0.699 / 0.571 | 0.988 / 0.848 | 12.89 / 12.94 | 1.133 / 1.107 |
| Near base | 0.768 / 0.430 | 1.159 / 0.797 | 13.71 / 12.75 | 10.752 / 8.257 |

Values are 8-bit green-channel differences on visible edges after compensating for camera rotation. Near-base edge sample counts changed from 204,103 to 143,051 with the new silhouette. Near edges are slightly softer in this test. Physical parallax still contributes to the translation result. The measurements show smaller residuals and do not establish zero shimmer. Fine transparent edges can still look grainy in rapid translation.

For the moving Cloud Lab GPU check the local Vite control supplied the pre-edit M61 versions of sky, cloud-resolve, cloud-temporal, clouds-wgsl and plume-density. Both sides used convection with the same moving field as `scripts/m61-cloud-gpu.mjs`. Median cumulus GPU milliseconds were 1.74 / 1.64 / 1.31 / 2.36 in original / updated / updated / original order. Hardware timing varied considerably. This is a cloud-only check.

### Real-time AS 33 Me flight

Use Chrome WebGPU on the same Apple M5 Mac with AC power, 1440 × 900, standard atmosphere and the ordinary adaptive controller. Each run starts a fresh JSBSim flight with automated stick inputs at 1×. The controller captures cockpit images every five minutes and during turns. This can add stalls. Every frame with absolute bank above 0.25 rad counts as banked. A history reset discards accumulated samples. Its absence alone cannot rule out flicker.

- `node scripts/bjorli-molde-realtime.mjs --m61` uses the M60 visual pilot and strong preset. The first attempt from 2,280 m MSL did not finish. The last minute report at 962 s had 40.29 km remaining, 7,697 banked frames, zero banked resets and a terrain conflict warning on the navigation display. A terrain veto at 994 s preceded a flight-progress assertion. That assertion did not distinguish a stopped simulation from ground contact. The first two circles gained 43.3 m. The next attempted climb lost 22.0 m.
- `node scripts/bjorli-molde-realtime.mjs --m61 --crossing` uses the standard 4,000 m MSL, 95 kt air start with the soaring preset, adding 32-second S-turns at 360 and 750 seconds. It steers to the Molde gate without choosing thermals. The normal flight model, weather and terrain run throughout. Arrival is airborne within 500 m of the goal.

The second flight reached 499.7 m from Molde after 75.793 km in 1,107.2 simulated seconds and 1,107.0 elapsed seconds on the flight clock. The external poll ended at 1,109.95 seconds. Minimum simulated clearance was 2,084 m. The LX solution displayed a terrain conflict at the end. There was no approach or landing. Both S-turns were captured. Across 65,369 frame intervals the median, p95 and p99 were 16.7, 16.8 and 33.3 ms. There were 113 intervals over 40 ms and 24 over 75 ms with a 433.3 ms maximum. No hidden frames or browser errors. The controller sampled the 720 × 450 history 1,093 times and the 547 × 342 history 15 times. Three history resets occurred in total, zero during 3,107 banked frames. Inspecting the coastal captures revealed soft bright tops and a fan of streaks over the canopy at 900 s. The origin of the streaks was not isolated. Neither flight establishes equal whole-scene performance or zero flicker. The opt-in selector remains in place.

The 232 focused tests passed and the production build succeeded. SHA-256 verification matched the 22 atmosphere files and both frozen benchmark files. No benchmark was regenerated.

## M61 follow-up · Near detail, motion and canopy

The AS 33 Me had two separate sources of visible motion. The cloud resolve interpolated velocities from clear and cloudy rays even at a silhouette. A large velocity difference could replace 72% of an otherwise usable history sample. M61 now follows the opacity-weighted cloud motion as coverage increases, checks for a depth mismatch before releasing that much history and narrows jitter to the central 34% of each step. A bounded correction counters subpixel diffusion. The final composite steepens partial coverage once, after accumulation, with a fade from 1.4 to 3.2 km. This leaves shaft-only alpha up to 0.22, opaque cores and depth unchanged. Ray count, volume size, texture fetch count and source cadence are unchanged.

Separately, the cockpit reflected a narrow patch of the outdoor probe across the curved interior pane. The static replay at the previous coastal position did not reproduce the severe flare. A false-colour capture at Bjorli isolated the radial fan in the outdoor term. The interior canopy now uses the broadest filtered outdoor band. This trades away distinct reflected sky detail inside the canopy. It preserves the transmitted view, cabin and instrument reflections, direct sunlight and exterior glass. This optical correction applies across cloud modes on the AS 33 Me. The cloud changes require M61. No aircraft asset, thermal or flight model edits were required.

### Verification

Chrome 159.0.8154.113 on Apple M5, AC power, 1440 × 900 WebGPU. The comparison uses the previous M61 implementation in both views as control. For the archived cockpit run a local Vite harness served the saved shader sources before the normal measurement hooks and selected convection on both sides. The stock `--m61=control` flag compares against M60. Run `node scripts/m36-route.mjs --m61=final` for the new M61 route. An initial control with the hooks bypassed failed the guide counter and was excluded. The isolated runs were sequential.

The controlled motion captures use `node scripts/cloud-motion.mjs --m61` and the same command with `--near`. Each measures 32 turn steps and 16 diagonal translation steps. The figures below use the saved prior M61 strips and the updated game in the same camera sequence. Each pair lists previous then updated. RMS values are green-channel levels on edges. A larger gradient means a sharper average edge. Different edges can cross the measurement threshold.

| Camera | Turn RMS | Turn p95 | Gradient | Translation RMS |
| --- | ---: | ---: | ---: | ---: |
| Near base | 0.430 / 0.418 | 0.797 / 0.776 | 12.75 / 12.84 | 8.26 / 7.93 |
| Wider bank | 0.571 / 0.533 | 0.848 / 0.825 | 12.94 / 12.99 | 1.11 / 1.16 |

The turn calculation removes rotation. Translation includes physical parallax and was slightly worse in the wide view. The images still have soft interiors. These tests do not establish flicker-free motion on every weather profile.

To separate continuous brightness ramps from short oscillations, `scripts/cloud-motion.mjs` also measures how far the middle green sample of each three-frame sequence falls outside the range of the two surrounding samples. Use the fixed-orientation portion only, from frame 32 through 48. The same 1,566,000 sample locations per run include clear sky and all gradients. RMS reversals fell from 0.841 to 0.630 nearby and from 0.141 to 0.129 wide. Reversals over two levels fell from 24,983 to 15,799 nearby and 85 to 46 wide. A passing wisp can cause a real reversal too. Results were computed from the saved strips with the same function.

The two isolated 80.305 km cockpit replays each completed 2,396 poses and all 160 weather fields with seven terrain levels, zero failed terrain loads and no reported browser errors. Standard atmosphere, cinematic clouds, 720 × 450 history. Median / p95 / p99 frame times were 33.3 / 50 / 66.7 ms before and 16.7 / 50 / 66.6 ms after. Intervals over 40 ms numbered 269 and 146 respectively. Streaming work differed between runs. This is a single comparison, with one simulated second per frame. It cannot predict real-time frame rate. The 1× results earlier in this document predate this follow-up.

The five settled route captures include the clear middle leg, thin coastal layers and the still soft, dark bank over Molde. The initial Bjorli capture shows the near cloud and the unobstructed forward pane. In a separate diagnostic, the outdoor contribution was routed to red, cabin return to green and direct highlight to blue, with 6× gain on the interior pane. The fan appeared in red. The RMS horizontal difference eight pixels apart over the upper centre region dropped from 25.33 to 0.48 in the amplified red channel. That measurement concerns reflected light only.

The focused command above with `tests/babylon-as33-*.test.mjs` added passed 259 checks with zero skips. The production build passed. The recorded SHA-256 checks for the 22 atmosphere sources and two frozen benchmarks all passed.

### GPU timing limits

Cloud Lab tests ran separately with a single 1440 × 900 field view, matching the previous M61 sources through the Vite control. In short runs the median of eight GPU march medians increased from 1.785 to 2.230 ms. The unchanged cascade motion also increased from 0.675 to 0.790 ms. That harness rotates with elapsed time and retains 120 samples, so runs can cover different views.

For a second comparison, advance the lab camera yaw by frame index using `0.32 * Math.sin(frame * (1000 / 60) * 0.0009)`, discard the first 120 frames and retain up to 600 GPU samples through frame 720. Run in original, updated, updated, original order and repeat with the order reversed. The four march medians were 1.70, 1.97, 2.36, 2.36 ms before and 1.97, 1.64, 2.03, 2.42 ms after. The median of these medians fell from 2.165 to 2.000 ms. The corresponding history medians increased from 0.230 to 0.295 ms for each alternating buffer. The results are consistent with a small reconstruction cost. No end-to-end slowdown was observed on the replay, but these measurements cannot guarantee GPU parity across devices.

## M61 follow-up · Connected cumulus

Cloud Lab and ordinary Bjorli flight both started in **M60** in a clean Chrome profile. A saved mode can override the flight default. Use the two M61 links at the top of this note to force the same renderer. Lab's Fly from Bjorli link carries the selected model. It does not transfer the synthetic thermal, camera or lighting. Flight uses the active atmospheric sources, regional weather and sun.

Chrome 159.0.8154.113 WebGPU at 1440 × 900 with standard atmosphere traced 180 × 113 rays into 720 × 450 history in flight. Lab's 1440 × 724 canvas traced 180 × 91 into 720 × 362. Both used the same 4 × 4 interleave with Full sampling off. Turning that Lab control on traced 720 × 362 every frame. Use the default sampling for visual comparisons.

The earlier M61 source accumulated many individually rounded pockets. Small noise peaks could also condense outside the moist region. A single source now feeds a broad shelf with an asymmetric crest and a lower secondary ridge. They tilt together with the supplied shear. Each unsheared column has non-increasing water content with height before shader erosion. The shader requires positive water and reduces erosion near the base, keeping deeper folds in local towers. Regional moisture falls with relative height. The visual model still allows detached wisps. The edits leave thermal generation and the upper weather layers alone.

### Checks

* Run `node --test tests/m61-convection.test.mjs` for the five-seed column regression and related volume checks. The expanded cloud, thermal and AS 33 rendering selection passed 260 tests with zero skips. The Vite build and 24 recorded atmosphere and frozen benchmark hashes passed.
* Fixed AS 33 Me chase captures used 21 June at 14:00, 48% cover, 1550 m base, 2150 m depth, no upper cloud and cloud time 31 s. Headings were 0°, 130°, 225°, 275° and 217° near the base. In the north image, count four-connected bright regions of at least 24 pixels in x [184,1360), y [115,520), using red > 170 and blue minus red < 26. The count fell from 22 to 2, covering 206030 and 199862 pixels respectively. This measures fragmentation in one image. Other headings still show rounded towers and the underside remains soft.
* Run `node scripts/cloud-motion.mjs --m61` and repeat with `--base-edge`. This additional view keeps the near position and points up 14° to include the sky boundary. The original `--near` angle remains 29°. At 14° the old and new turn RMS were 0.413 and 0.362 green levels. Translation RMS went from 6.145 to 3.105 and reversal RMS from 0.496 to 0.170. Wide turn RMS went from 0.533 to 0.381 and wide reversal RMS rose from 0.129 to 0.133. The 14° mean turn gradient dropped from 13.31 to 9.53 and fewer edges qualified. Smoother edges can lower these errors. These captures do not establish flicker-free flight or replace a new route replay.

In an intermediate run at 29° the cloud filled most of the measured strip. The selected version also failed the minimum visible edge count at 29°. No motion score is claimed at that steep angle. The additional 14° comparison used the same 10000-edge minimum on both versions.

The separate fixed-frame Cloud Lab comparison used the field preset and normal temporal sampling in Chrome 159 on Apple M5. The selected version took 3.34 and 3.41 ms per cloud march against two 2.62 ms controls. Two drier alternatives took 2.82 and 2.56 ms between 2.69 ms controls, but retained only 57% and 22% of the original bright area in the north view and left holes in the bank. The selected version retained 97%. Its lab GPU cost is higher despite the same ray budget. These measurements cover the cloud pass alone. No new end-to-end route timing was performed for this revision.
