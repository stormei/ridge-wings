# M60 · Thermal plumes

Start Vite with `npm run dev` and open [/clouds.html](/clouds.html) in Chrome with WebGPU. In Bjorli flight or Explorer choose **M60 · Thermal plumes** in Cloud mode. A direct flight link is `/?location=bjorli&aircraft=as33me&preview=cockpit&cloudMode=plumes`. Normal Bjorli flight and Explorer now start on **Takram Vanilla** unless a new Bjorli preference or explicit URL overrides it. M59 remains available as Soaring weather. Historical scenery overrides can suppress the experimental selection.

## Visual goal and model

The [AS 33 Me footage at 0:06](https://youtu.be/NfgJzPyXHTs?t=6) guides the grey, softly mottled underside, uneven shoulders and bright transmitting edges. The simulator generates the clouds procedurally. No footage or aircraft assets were imported.

The atmosphere still determines source positions, amount, supply, drift, shear and top. At the existing update cadence, a source-relative seed generates four to eight overlapping plumes with independently displaced crowns. The renderer uses the existing 192² guide and its 19 km span. RG hold crown and base moisture, B the tallest local plume as a fraction of the forecast column, A replenishment. The union is bounded. Changing profiles repacks the guide. The shader blends ambient and guided formation, with a common condensation level and variable top. The regional weather texture contributes spatially varying growth. Tilted 3D noise breaks up the volume before integration. The camera, mirror and cloud shadows share the function. M60 retains the M59 ray budget. Its depth sampling and colour reconstruction are described below.

This is an approximation of volumetric density. It interpolates between two moisture samples and varies the density in three dimensions. It does not solve fluid dynamics. At overlapping source locations the strongest ceiling can dominate. Source heights are relative to the forecast column, whose base can vary across weather fronts. Nearby broken edges can look soft and distant banks can merge. Visible cloud alone does not guarantee climb.

## Cloud Lab

The viewer uses two synchronized synthetic weather fixtures when comparing, one per renderer. Both use the same inputs. Drag to orbit, scroll to change range and use the view menu to inspect the base, profile, crown or sunward side. A single cell uses 1% background cover to isolate the guide. The M59 weather threshold can leave very little visible cloud in this setting. Use scattered cumulus to compare regional behaviour. Play advances a synthetic lifecycle, with the camera and wind displacement held fixed for inspection. Wind shear changes the horizontal displacement between the base and crown. The slider values are illustrative.

The badges show fresh rays per frame and the rolling median of the Cumulus motion GPU pass when the adapter supports timestamps. The footer shows viewer frame rate. Comparison draws two skies. Full sampling traces every cloud history pixel each frame instead of one in sixteen, only in the lab. Neither mode represents flight frame cost.

## Verification

Use Node 22 and the local M42 route archive. Run each timing check separately without a second rendering window.

```sh
node --test tests/m{39,40,43,47,48,49,50,51,52,53,57,58,59,60}*.test.mjs tests/*cloud*.test.mjs tests/babylon-{sky,temporal}.test.mjs tests/*thermal*.test.mjs
node scripts/m36-route.mjs --m60=control --timing
node scripts/m36-route.mjs --m60=final --timing
npm run build -- --outDir tmp/m59/build
```

The timing harness verifies the selected shader and active guide. The 80.3 km Bjorli–Molde route replays 2,396 poses with 160 weather fields. This is a rendering check, separate from a real-time flight or airborne lift validation. Outputs stay under ignored `tmp/m60/`. Fixed views cover three angles in Explorer and the AS 33 Me cockpit at 38% and 52% cover.

### Initial results

Apple M5, Chrome 159 WebGPU, 1440 × 900 cinematic with 720 × 450 history. Each run had active guide coupling and zero reported browser errors. Timing in milliseconds.

| Run | Mode | Median | p95 | p99 | Peak | Over 40 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | M59 | 16.7 | 33.3 | 33.4 | 66.7 | 18 |
| 2 | M60 initial | 16.7 | 33.3 | 49.9 | 116.7 | 25 |
| 3 | M60 optimized | 16.7 | 33.3 | 33.5 | 83.3 | 23 |
| 4 | M59 | 16.7 | 33.4 | 50.0 | 83.4 | 38 |

The reverse pair followed a CPU change to transform wind once per plume and an early exit above the greatest possible crown displacement. The typical frame intervals were stable, while the long tail varied in both directions. The viewer's isolated synthetic single-cell test showed a 1.51 ms march at 157 × 68 fresh rays and 7.21 ms at 625 × 272 with full sampling. These numbers cover only the march, exclude terrain and are not game performance predictions. At equal half-window size the initial two-panel street measured 2.16 ms for M59 and 2.49 ms for M60. Different occupied volumes affect ray cost. Performance parity across hardware and weather remains unproven.

The production build and 219 focused tests passed. The 22 atmosphere files and two frozen benchmark files matched the M51 hash list.

## Distant formations, detail and visible-cue crossing

The final M60 shader uses the existing advected weather alpha to thin quiet regions and vary the height of neighbouring banks. This effect fades out toward overcast. The existing fine volume sample follows the broad folds and modulates both the water density and crown boundary. Its contribution still falls with the ray footprint. The empty-column test includes the maximum combined displacement. No new guide channels, 3D reads, shadow cascades or march iterations were added.

The first moving run exposed horizontal bands across near towers. The M60 camera now places samples within each actual integration interval, using a rotating phase from the existing blue noise. The lighting jitter keeps its original range. The mirror and shadow passes still share the revised density. M59 and the other sampling modes retain their original camera steps. This trades coherent bands for some residual grain. Fixed poses alone do not reproduce all moving artefacts.

Run `node scripts/bjorli-molde-realtime.mjs --m60` for an uninterrupted 1× JSBSim crossing from a 2,280 m MSL air start. The script asserts the M60 selector, disables the lift guide and reads ordinary cockpit PNGs for target selection. It projects visible shaded bases using preset cloud height and wind. The field of view tilts higher during descent. The M60 scan window is 130–1,750 m below the nominal base. Instruments and waypoints steer the aircraft, with a terrain veto on diversions. No thermal coordinates or sampled updrafts select a target. The run ends in flight within 500 m of Molde. It does not fly an approach.

Chrome 159 on Apple M5, WebGPU at 1440 × 900. Both runs used the strong atmosphere, 48% cover and wind from 140° at 8 kt. Both reached the endpoint without hidden frames or browser errors.

| Shader | Distance | Simulated seconds | Scans | Attempts | Climbs | Median / p95 / p99 ms | Worst ms |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Regional and fine detail, original sampling | 86.41 km | 2071.7 | 52 | 3 | 0 | 16.7 / 50.0 / 66.6 | 716.6 |
| Revised camera sampling | 90.20 km | 2154.9 | 48 | 5 | 2 | 16.7 / 16.8 / 33.4 | 200.0 |

The second run took 2154.1 wall seconds. Of six candidates, one was rejected for terrain. Two completed two-circle climbs gained 30.3 and 61.1 m. Three attempts ended near the 22 m loss cutoff. The sum of the five turning segments was +25.3 m altitude (+71.4 m energy height), excluding travel to the targets. Minimum simulated clearance was 337 m. The final LX glide solution flagged terrain conflict even though the aircraft remained airborne. Of 125,286 intervals, 127 exceeded 40 ms. Different scan timing, paths and system load preclude attributing the difference in performance or lift to the sampling change. Cockpit captures still show canopy reflections and some grain. Neither crossing establishes reliable lift prediction.

### Final matched replay

The timing harness used a local Vite transform for the earlier M60 density and camera shaders, captured before this change. Both variants ran with the plumes profile at cinematic quality, 720 × 450 history and 2,390 guide updates. Each replay completed without a browser error.

| Order | Version | Median ms | p95 ms | p99 ms | Intervals over 40 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| First pair, first | Original M60 | 16.7 | 33.4 | 50.0 | 54 |
| First pair, second | Revised M60 | 16.8 | 50.0 | 66.6 | 143 |
| Reverse pair, first | Revised M60 | 16.7 | 33.4 | 50.0 | 72 |
| Reverse pair, second | Original M60 | 33.3 | 50.0 | 66.6 | 159 |

The slower p95 followed the second run in each pair. Frame pacing varied too much to guarantee performance parity. The new sampling remained opt-in with the M60 profile. Three fixed views in both Explorer and cockpit were inspected. A separate replay of the original problematic heading and position did not reproduce the same weather evolution. The second live run turned earlier, so the in-flight images are qualitative comparisons. The final build and 220 focused tests passed. The atmosphere and frozen benchmark hashes remained unchanged.

## M60 cloud edge and grain refinement

Only the M60 interleaved colour pass changes. A tighter opacity curve restores the silhouette within the local opacity bounds. A signed diagonal difference across the four existing green channel samples cancels a linear brightness ramp. Large differences reduce local contrast enhancement. In nearly opaque regions they also increase the weight of clipped history in the existing blend when depth agrees within 12% (250 m minimum reference distance) and reprojection moves less than two history pixels. A genuine small feature can also produce a large difference. This heuristic trades some interior detail for stability. The sample count, guide, atmospheric inputs, shadow shader and other profiles are unchanged.

For a local A/B, serve the previous M60 sky, cloud-resolve and cloud-temporal modules through a Vite transform for the control. Keep both runs on plumes. The ordinary route script's control uses a different profile. In Chrome at 1240 × 760 open Cloud Lab, keep the default still mature side view at 3200 m, wait three seconds and capture six PNGs per version. In the rectangle [595,780) × [290,420), the square root of mean per-pixel green-channel temporal variance fell from 0.686 to 0.543 on a 0–255 scale. In the same columns, the mean strongest downward three-pixel increase in green between rows 110 and 199 rose from 35.25 to 36.24. These are local indicators of shimmer and rim contrast only. They cannot measure photographic realism or in-flight readability.

The first two experimental versions performed a second colour blend. The initial route pair showed 16.7 vs 49.9 ms median and the reversed pair 33.3 vs 33.4 ms (previous vs candidate). The final version removes that blend. In separate Cloud Lab GPU probes, medians of ten rolling medians per variant for alternating history buffers were 0.21/0.275 ms before and 0.33/0.215 ms after. The unchanged march varied from 2.035 to 1.84 ms. This variation limits precision.

Final check on Apple M5 with Chrome 159 WebGPU, cinematic 1440 × 900 and 720 × 450 history. The 80.3 km replay used 2,396 poses and 160 weather fields. The final filter ran first at 16.7/33.4/50 ms median/p95/p99 with 82 intervals above 40 ms. The previous filter ran second at 50.1/100.1/133.4 ms with 1,761 above 40 ms. Terrain work differed (232,757 vs 451,093 reported cliff vertices). The large order effect prevents a parity or speedup claim. Checked base, crown and sunward views in cockpit and Explorer. Fine edges still appear soft.

The separate 1× M60 JSBSim run with the above strong preset reached the Molde 500 m gate airborne after 88.74 km and 2,141.3 wall seconds. Minimum clearance was 283 m. Across 69,937 frames the median/p95/p99 were 33.3/50/66.7 ms with 489 intervals over 75 ms and a 650 ms maximum. No hidden frames or browser errors. From 46 cockpit scans the visual pilot made five attempts. The first lost 0.8 m over two circles and gained 13.1 m equivalent energy height. Four stopped after losing about 22 m each. This run provides no evidence for improved climb success. The production build, 221 focused tests and 24 atmosphere and benchmark hash checks passed.

## Contour stability follow-up

The previous M60 opacity curve made thin wisps alternately solid and transparent as the Bayer phase changed. The M60 colour resolve now uses the local opacity difference from the four surrounding samples, weighted by a(1−a) for opacity a. The maximum gain is 0.4125 and reconstructed opacity stays within the observed neighbourhood. The earlier depth threshold is superseded by a continuous fade from 3.5% to 18% relative depth error and 0.6 to 2 pixels of motion. Clipped history at mixed-coverage edges receives up to 56% less fresh weight. Clear history gets no extra retention. Shadow reconstruction, density, ray count and thermals are unchanged.

For the fixed Chrome WebGPU comparison use the Cloud Lab setup above with the immediately preceding M60 filter as control. Capture 24 PNGs per version. For each column from 480 through 989, locate the first row from 116 through 359 where mean green exceeds the same row at column 420 by 28 levels in the control. Across the 460 matching columns, use the same ±7 pixel band for both versions. The square root of mean temporal variance fell from 1.95 to 0.97 green levels. The average peak three-pixel gradient fell from 26.74 to 20.45. This trades some silhouette contrast for steadier translucent edges. This fixed-camera check cannot establish behaviour during weather changes or fast cockpit movement. Inspect the orbit view and cockpit separately. The earlier crossing predates this adjustment.

## Moving contour and final composite

The final composite still applied a second, distance-dependent contrast curve after the temporal pass. Above 5.6 km it held coverage close to 0.22 before a steep rise between 0.31 and 0.66, making a pale outline possible. Soaring weather and M60 now use reconstructed coverage directly with the existing underside lighting. Other profiles retain the original curve. Only M60 reduces phase-dependent changes in update weight at reprojected, partly transparent edges. The blend approaches 0.018 plus 12% of the original response when tracking is reliable. Camera jumps and depth changes reduce this contribution. No extra samples are taken.

Moving check on Chrome WebGPU at 1240 × 760 in Cloud Lab with the single mature cell at 5700 m. Through a local Vite transform, advance the camera projection horizontally by one display pixel per rendered frame for 32 frames. Align captures by the known shift. Use the previous contour metric over columns 520–829 and rows 190–384, with 265 columns meeting the threshold. Temporal deviation was 1.96 levels before, 1.88 with only the composite change and 1.56 with both changes. Mean peak three-pixel contrast was 22.67 before and 19.72 after. A trial widening history bounds did not improve this result and was dropped. This test isolates slow lateral movement and does not reproduce an arbitrary bank, cloud evolution or changes in weather. The screenshot alone does not identify the profile or camera trajectory.

## M60 in-game cloud groups and temporal stability

The automatic profile remains Soaring weather. Select M60 explicitly for these changes. The previous generator always started each source with the same centred, full-height plume. The new source-relative profile varies its width and height and gives one offset shoulder a complementary height. The source stays anchored at the condensation level. A small moisture fringe no longer contributes a half-height ceiling. In the background weather, advected channels vary moisture, height and the coordinates of the repeated 3D field. Dry gaps are confined to broken cover and background drying does not change the simulated supply.

The display follows ordinary moisture changes directly. When named sources arrive between updates it limits the rise in displayed amount by a seeded 0.38–0.76 per second. A missing source can leave a short residual at its last location, with zero fresh supply and a decay of 0.72 per second. Changes of mode, time discontinuities and kilometre-scale jumps discard this state. The flight model and weather objects receive no writes. This display lag can make a fading cloud visible after lift ends.

The primary march samples the middle 60% of each step and retains the same ray and lookup counts. Fine erosion fades in at the density cutoff. In the temporal pass an edge can retain clipped history below three pixels of displacement with the same depth check. Local contrast uses a maximum gain of 0.775, limited by the measured opacity range. The extra tolerance fades with tracking confidence. The changes do not enlarge either render target.

### Browser evaluation

Chrome 159 WebGPU on Apple M5. In the development server, use the AS 33 Me at Bjorli with cloudMode=plumes. For the local comparison a temporary Vite transform allowed the existing inspector pose replay in chase view, with a 0.33 rad bank, eye 1200 m above the field datum, 9° pitch, headings every 45°, x −5604.71 m, z −4074.31 m and fixed cloud clock. June 21 at 14:00, 48% low cover, 1550 m base setting, 2150 m depth. The initial test without the chase replay override showed the same heading repeatedly and was discarded. Examined eight headings at 1440 × 900. The west view showed more gaps. The southeast still had a broad bank. Some detached fragments and soft edges remain.

At heading 225° take 32 successive 1280 × 440 crops starting at (80,35) after five seconds of settling. On alternate columns 40–1238 with initial green below 190, find the first four-pixel green rise of at least 16 levels in the time-averaged crop, scanning even rows 18–418. Over ±9 rows, RMS temporal variation was 1.125 before and 0.704 after, and mean absolute change between captures was 0.640 and 0.481 on a 0–255 scale. Mean peak three-pixel edge contrast was 20.92 and 20.79. The detected columns differed (352 vs 274) as the geometry changed. This is a static camera sample, not a temporal guarantee or evidence of an overall sharpness increase. Earlier Cloud Lab pan candidates showed slightly worse variation. Single-cell lab views do not assess horizon repetition.

Run `node scripts/bjorli-molde-realtime.mjs --m60` for the separate real-time air start under the strong preset. The simulator covered 92.25 km in 2218.96 wall seconds (2218.29 simulated), arriving 499 m from Molde airborne. Minimum clearance was 396 m. At 1440 × 900 over 127805 frames, median/p95/p99 were 16.7/16.8/33.4 ms. 135 intervals exceeded 40 ms, seven exceeded 75 ms, maximum 200 ms. Zero hidden frames or browser errors. Of 44 cockpit scans, six led to attempts. One double circle gained 118 m and five stopped at the 22 m loss threshold. The flight checks do not certify the reliability of cloud cues. Cockpit images sampled during flight cannot rule out all flicker in motion.

For matched timing, replay the 80.3 km route with the local M60 harness in both orders. Substitute the previous M60 sky, plume guide, density, march and temporal modules in the control transform and keep both selections on plumes. The control then revised pair measured median/p95/p99 of 16.7/33.4/50.1 and 16.7/49.9/50.1 ms respectively (88 and 129 intervals above 40 ms). Reversed, revised then control measured 16.7/49.9/50.1 and 33.3/50/66.7 ms (120 and 241 above 40 ms). Varying terrain work and pacing prevent a performance parity guarantee. The production build and 224 focused tests passed. The 22 atmosphere and two frozen benchmark checksums matched.

## Moving camera verification

Cloud Lab starts with one synthetic source at a 44° vertical field of view. It offers an optional full-sampling mode. Flight has a wider chase lens (58°), terrain, evolving source fields and adaptive quality. The previous default Soaring mode and the Lab's M60 plumes also use different density functions. The full-sampling switch remains viewer-only. Both thermal profiles now use the same motion filter. The source field, density functions, sun march, shadow filter, and flight physics remain unchanged.

At a cloud rim the nearest of four rays can change with the 4×4 Bayer phase. The old resolve applied that ray's velocity to the whole pixel. It also dropped extra history retention by three history pixels per frame. The new resolve interpolates velocity at the projected pixel on the shifted grid, retains coherent motion through faster turns and bounds each phase's contribution. A small subpixel correction uses the existing four neighbourhood samples to limit progressive softening. Unchanged thermal grids retain history when only the quality preset changes. Camera cuts, actual grid changes and weather discontinuities still reset it. Interpolated velocities can mix depths where cloud layers overlap.

Run `node scripts/cloud-motion.mjs` and `node scripts/cloud-motion.mjs --soaring` with local Chrome WebGPU. The Vite inspection harness pauses between draws to save 49 consecutive sky crops and a JSON report in a fresh ignored folder. The isolated camera path turns 8° with pitch and roll over 32 frames, then translates 1 m along each horizontal axis per frame for 16 frames. The comparison uses green-channel RMS in 8-bit levels at gradients above eight over four pixels. It reprojects rotation using the recorded camera orientation. Translation includes actual parallax. This measures temporal instability plus resampling error and is unsuitable for measuring FPS.

In the matched M60 inspection (starting Bayer phase 4), turn RMS fell from 0.738 to 0.609 and p95 from 1.253 to 0.897. Translation RMS fell from 1.192 to 1.064, with p95 unchanged at 2. Mean edge gradients were 13.545 versus 13.490 in the turn and 12.761 versus 12.832 in translation. A stronger sharpening trial increased turn RMS to 0.807 and was discarded. No claim of zero flicker follows from these samples.

Chrome 159.0.8154.113 on Apple M5 WebGPU, AC, lid open, 1440 × 900, standard atmosphere, cinematic cloud quality, 720 × 450 history and 180 × 113 march. The archived Bjorli–Molde M60 cockpit replay covered 80.305 km in 2,396 poses with 160 fields and 2,390 guide updates. Local Vite substitutions restored the pre-edit shader and resolve for controls. The same track ran in both orders with no reported browser errors. These are accelerated replay intervals in milliseconds. They do not measure an uninterrupted 1× flight.

| Run | Median | p95 | p99 | Final cliff vertices |
| --- | ---: | ---: | ---: | ---: |
| Earlier | 16.7 | 50.0 | 50.1 | 273938 |
| Updated | 33.3 | 66.7 | 83.3 | 410841 |
| Updated | 33.3 | 50.0 | 66.7 | 293637 |
| Earlier | 33.3 | 66.6 | 83.4 | 340479 |

Terrain workloads varied. The two orders gave inconsistent route results. A separate Cloud Lab field probe rendered both temporal filters against identical current and previous buffers at 720 × 450 with moving camera, swapping submission order between runs. GPU medians for the earlier filter were 0.33 and 0.26 ms versus 0.33 and 0.33 ms for the update. This does not establish performance parity or compare total M59 against M60 cost. The frozen reference files were untouched. Check the shader tests with `node --test tests/m60-plumes.test.mjs tests/babylon-cloud-resolution.test.mjs` and bundle with `npm run build`.

## Flight camera follow-up

For a matched comparison use `/clouds.html?cloudMode=plumes` and `/?location=bjorli&aircraft=as33me&preview=cockpit&cloudMode=plumes`. These links override a stored profile for this launch. Both use the same Babylon sky, M60 moisture guide, density, lighting, ray budget and temporal reconstruction. Keep Full sampling off in Cloud Lab. That optional diagnostic traces every history pixel each frame, which costs sixteen times as many primary rays as normal interleaving. Lab holds the wind clock still and supplies synthetic cells. Flight supplies evolving thermals, wind and regional weather. A flight camera can pan, switch projection and move relative to the cloud while the landscape changes resolution.

M60 limits the distance of small turrets from their source according to their width and the width of the shared shelf. The roots merge through the existing bounded union. In the middle of a sheared column, the shader gives slightly more weight to the wetter of the two endpoints. Noise can erode the shape but requires positive moisture to create opacity. All changes are downstream of the atmosphere. No change to lift, source generation, JSBSim, the M61 density grid or the frozen files is required.

The previous resolve cleared all cloud history on any field of view, near plane or landscape size change. M60 checks the actual cloud buffer dimensions. The previous view-projection matrix maps overlapping rays when zoom changes moderately. Reprojection still rejects out-of-frame samples. Large turns, extreme zooms, teleports, changed cloud buffer sizes and discontinuous weather can still require new samples. The M60 filter weights motion by opacity with a small contribution from clear rays. This keeps rotation continuous across gaps. It limits replacement of history on moving silhouettes and steepens the final opacity curve above the shaft-only range. It uses the same texture reads and radiance samples. The associated motion checks are independent of the GPU timing runs.

### Reproduction

Run `node scripts/cloud-motion.mjs --projections` for M60. The extra check uses the AS 33 Me cockpit and chase cameras at a fixed sight line before measuring a turn and translation. Run `node scripts/cloud-motion.mjs --near` for the close view. These checks capture 49 consecutive draws with weather fixed, 32 turn steps and 16 diagonal travel steps. Rotation is compensated for turn error. Travel includes physical parallax. Reversal RMS measures how far the middle green sample in three consecutive frames falls outside the other two. A change in shape, visible edge population or contrast can change all of these measures.


### M60 comparison in flight

When M60 is the comparison in the M61 Lab, **Fly M60 from Bjorli** opens its own explicit profile. Previously the single flight link always selected M61 in that layout. In a fresh Chrome session with a stored M61 preference, the M60 link opened the AS 33 Me with the plume selector active. With a 1440 × 900 window the Lab canvas below the controls measured 1440 × 724. Its history was 720 × 362 with 180 × 91 fresh rays. The cockpit canvas measured 1440 × 900 with 720 × 450 history and 180 × 113 fresh rays. Both reported 4 × 4 Bayer sampling and reprojection.

The connected-base fixture in `node --test tests/m60-plumes.test.mjs` checks 64 source seeds at a basal moisture threshold of 64/255. Eight original seeds had isolated pixels and none did after the change. This tests guide connectivity. Erosion and perspective can still leave visible gaps, particularly above the base. In the browser, four alternating cockpit and chase switches with overlapping views went from four full resets to zero. This test isolates projection changes from rotation. A hard cut still clears history.

Matched M60 WebGPU crops at Bjorli, before and after, use 8-bit green channel units. Turn error includes resampling. Smaller error can also come from softer edges.

| Measurement | Wide before | Wide after | Close before | Close after |
|---|---:|---:|---:|---:|
| Turn RMS | 0.603 | 0.516 | 0.636 | 0.416 |
| Mean turn edge gradient | 13.10 | 14.23 | 12.07 | 9.99 |
| Travel RMS including parallax | 0.920 | 1.166 | 4.843 | 4.833 |
| Travel reversal RMS | 0.128 | 0.125 | 0.307 | 0.295 |
| Reversals over two levels in 1,566,000 samples | 9 | 4 | 1,740 | 2,134 |

Inspect both the contour and the moving image. Wide edges gained contrast. The close backlit view was softer and had more isolated large reversals. The southeast view still showed a partly separated crown. The archived crossing had mostly clear air in the middle and a dark flat-bottomed bank near Molde. The weather replay alone cannot establish flicker elimination or uniform improvement in sharpness.

### Route timing

Run `node scripts/m36-route.mjs --m60=final --timing` for the M60 replay. Omit `--timing` for extra cockpit views. For the local comparison the replay loaded a snapshot of the previous M60 rendering modules in the control and explicitly selected `cloudMode=plumes` in both runs. The standard M60 control flag selects M59, so it would compare different cloud models.

Apple M5, AC power, lid open, Chrome 159.0.8154.113 WebGPU, 1440 × 900, standard atmosphere and cinematic clouds. The AS 33 Me cockpit replay covered 80.305 km from Bjorli to Molde, one archived second per displayed frame, 2,396 poses and 160 weather fields. No real-time piloting or live weather retrieval was involved.

| Sequential timing runs | Median ms | p95 ms | p99 ms | Peak ms | Frames over 40 ms | History resets |
|---|---:|---:|---:|---:|---:|---:|
| Previous M60 | 33.4 | 83.4 | 133.4 | 350.1 | 983 | 0 |
| Revised M60 | 33.3 | 66.6 | 83.3 | 166.7 | 613 | 0 |

Both runs reported zero renderer errors and zero failed terrain requests. End-of-route cliff geometry differed at 418,278 and 463,104 vertices. A separate revised visual replay recorded 16.7 ms median and only 199,409 end-of-route cliff vertices. The timing pair shows no measured slowdown. The run-to-run variation prevents attributing a speedup to this shader. No changes were made to the atmospheric solver or frozen benchmarks.


## Return to Takram Vanilla

The comparison used the existing RidgeWings Babylon WebGPU adaptation of Takram. The custom M60 view still showed a separated crown at 130° and repeated clumps at 0°. Vanilla formed more continuous banks in these views. This is a visual judgement. No matched MSFS capture was available for a numerical comparison.

Normal Bjorli flight and Explorer share the new storage key `flightline-bjorli-cloud-mode`. Older experiments saved under `flightline-cloud-mode` remain untouched. Cloud Lab links with an explicit mode apply to that launch. The old selection rules still apply to pilot trials, scripted captures, cloud films and historical scenery profiles. Vanilla responds to regional weather. Individual thermal sources have zero weight in the camera, reflection and cloud-shadow density passes, so these clouds cannot identify individual updrafts. The atmospheric solver and flight dynamics are unchanged.

Run `node --test tests/babylon-sky.test.mjs`, `node scripts/cloud-motion.mjs --takram` and `node scripts/cloud-motion.mjs --takram --base-edge`. In Chrome 159.0.8154.113 on Apple M5 at 1440 × 900, verify that `#game.dataset.cloudProfile` reports `vanilla` in free flight and Explorer without a mode parameter, including after saving an old M61 preference. Switching to M60 in Explorer should report `plumes`. Restoring Vanilla and opening the Lab's M60 flight link should leave the saved Vanilla choice intact. These checks passed with 720 × 450 history and 180 × 113 fresh rays.

Each motion test used 32 turn steps and 16 travel steps. The 225° turn gave 0.686 green-channel RMS for Vanilla and 0.516 for M60. The models put cloud edges in different places. Vanilla still softened in motion. The 217° M60 close view showed too little cloud in Vanilla to measure, so the separate Vanilla base test looked toward 130° at 14° pitch and measured 0.784. These are motion checks, not frame-time benchmarks.
