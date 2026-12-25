# M47 · Soaring daylight

Bjorli flight and Terrain Explorer share the same page-load profile. Append `&scenery47=0` to a Bjorli URL for the earlier lighting. M49 removed the M46 terrain overlays from both views. Earlier comparison switches still select their previous lighting. The M27 and M35 benchmarks remain frozen.

The [Norwegian SGP glider photograph](https://images.squarespace-cdn.com/content/v1/64ae992947c519518d98ef92/1715624872684-Q0IS0P9G7MX3IWHWZ3JL/norway-mountains2.jpg) guided the blue-grey shaded folds, bright tops and separation of successive ridges. The [MSFS 2024 mountain view](https://images.cgames.de/images/gsgp/287/microsoft-flight-simulator-2024_6323684.jpg) helped judge the contrast between illuminated ridges and shaded slopes. Both are visual references only. Exposure, weather and altitude differ.

The cloud shader reuses sunward transmission. A cubic response in broken daylight reserves the brightest values for open paths to the sun. Shaded folds receive a cooler colour, and the nearby signed erosion signal modulates the same lighting within a gain range of 0.04 to 1.48. The reflected pass shares the broad response and keeps its previous sampling pattern. Density, cloud positions, weather and shadow maps are unchanged.

On clear slopes the sun takes a larger share of the same horizontal irradiance. The existing distance and viewing-angle weights apply a cooler veil to intermediate ridges away from the sun. Close ground, opaque haze and the solar disc keep the previous airlight treatment. These are visual approximations. The simulation's solar heating and lift calculations are unchanged.

## Verification

Run `node --test tests/m47-daylight.test.mjs tests/m44-valley-air.test.mjs tests/m43-mountain-daylight.test.mjs tests/m40-cloud-groups.test.mjs` for the focused profile checks. The wider local suite in `bash tmp/m47/check.sh` covered 137 tests including M36 through M47, water-adjacent sky rendering, terrain and daylight. Build with `npm run build -- --outDir tmp/m47/verified`.

Local captures use `node tmp/m47/inspect.mjs final --crowns explorer` and the same command with `flight`. Use `before` in place of `final` for M46. The ignored harness pins cloud time and uses the AS 33 Me replay camera. The 14:00 broken-cloud view is 5,605 m west and 4,074 m north of Bjorli with a 2,550 m vertical offset, heading 331°, pitch −6°, 49% cover, 1,550 m base and 2,150 m depth. Other checks include evening light and a northwest view over Romsdalen. Captures use independently streamed terrain.

Chrome 159.0.8154.113 on Apple M5, AC power, WebGPU, 1440 × 900, scale 1, standard atmosphere and cinematic clouds at 720 × 450 with a 180 × 113 march grid. Each window measures 126 animation intervals after 30 warm-up frames with GPU profiling active. Moving views travel 0.26 m west and 0.48 m north per frame. Only one test browser ran at a time.

| View | Median ms | p95 ms | Frames over 25 ms / 126 | Median cumulus motion GPU ms |
| --- | ---: | ---: | ---: | ---: |
| Explorer M46 stationary | 16.7 | 33.3 | 7 | 1.64 |
| Explorer M47 stationary | 16.7 | 33.4 | 49 | 2.16 |
| Explorer M46 moving | 16.7 | 33.3 | 20 | 2.03 |
| Explorer M47 moving | 16.7 | 33.4 | 38 | 2.16 |
| Cockpit M46 stationary | 33.3 | 33.4 | 71 | 2.10 |
| Cockpit M47 stationary | 16.7 | 33.4 | 45 | 1.97 |
| Cockpit M46 moving | 33.3 | 33.4 | 68 | 2.03 |
| Cockpit M47 moving | 16.7 | 33.4 | 53 | 1.90 |
| Explorer M46 repeat stationary | 16.7 | 33.4 | 45 | 2.16 |
| Explorer M46 repeat moving | 16.7 | 33.4 | 41 | 2.16 |

All 137 checks and the production build passed. No page or shader errors appeared. The repeated M46 control immediately following M47 in Explorer (`before-repeat`) also had more late frames than the initial M46 control. Across the two windows it had 86 frames over 25 ms versus 87 on M47. These short samples show no consistent slowdown. They do not establish a cockpit speedup or guarantee sustained flight performance.

In the broken-cloud Explorer capture, the rectangle from (1110,500) to (1360,560) exclusive over the right bank had median display luma 208.7 on M46 and 201.5 on M47, with the 95th percentile at 236.6 and 236.4 respectively. These are weighted 8-bit screenshot values, not radiometric measurements. Shadow separation improved while the upper highlights stayed bright. Near edges remain soft and the distant cloud line still looks regular.

## Completion · Cloud detail and group variation

Use `&cloudRelief=0` to compare with opening M47. Both cameras use the completed profile by default. The [MSFS 2024 mountain reference](https://images.cgames.de/images/gsgp/287/microsoft-flight-simulator-2024_6323684.jpg) informed the distinction between small sunlit edges, larger clusters and quieter gaps.

The temporal pass brings back more contrast at nearby opaque folds and dense edges. It bounds the result by the current neighbourhood and fades to the previous reconstruction by 5.6 km. History rejection, sample count, texture reads and the shadow resolve remain unchanged.

At texture creation, the growth field places more weight on coherent regions and less on individual cells. Over 32 × 32 texel regions the standard deviation of mean growth rises from 41.0 to 52.3 byte values. The map mean falls from 126.7 to 120.3. This allows more gaps on weak days. These are map statistics, not measured sky coverage. The native RGB bytes remain unchanged. Eye, reflection and shadow passes share one field. Variation follows the weather map at all distances so a distant formation retains its shape on approach. No simulation weather or flight dynamics changed.

### Flight verification

The local ignored harness reuses the M45 route protocol. The historical `--m42` argument selects the route fixture and leaves the latest renderer active. Run sequentially with one browser at a time.

```sh
node tmp/m47finish/produce.mjs --circle --msl=2300 --m42
node tmp/m47finish/control.mjs --m42=final
node tmp/m47finish/route.mjs --m42=final
node tmp/m47finish/inspect.mjs final --crowns explorer
node tmp/m47finish/inspect.mjs final --crowns flight
bash tmp/m47finish/check.sh
npm run build -- --outDir tmp/m47finish/build
shasum -a 256 -c tmp/m47finish/start.sha
```

Archived MET Norway and Frost conditions for 11 June 2026 drove an AS 33 Me from Bjorli toward Molde. JSBSim advanced 287,398 steps at 120 Hz over 80.31 km in 39 min 55 s of simulation time. Three thermal circles gained 122 m. The glider finished airborne near Molde at 1,066 m MSL. The browser replays one simulated second per pose. Five settled stops are separate from timing. The sparse low cloud on parts of this flight makes the separate 49% cover camera checks important.

Both accelerated Chrome WebGPU replays at 1440 × 900 rendered 2,396 poses with all 160 weather updates, seven terrain levels, cinematic 720 × 450 clouds, zero failed terrain requests and no reported browser errors.

| Replay | Median ms | p95 ms | p99 ms | Peak ms | Over 25 ms | Over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Opening M47 | 16.7 | 16.8 | 33.4 | 66.7 | 64 | 8 |
| Completed M47 | 16.7 | 16.7 | 16.8 | 50.0 | 17 | 1 |

The second run had fewer stalls. Streaming, cache state and run order can affect these counts. This pair cannot establish a speedup or real-time endurance. The production build and 139 focused tests passed. M27 and M35 checksums matched.

### Dense broken cloud

The first column below refers to the earlier opening captures under the same camera settings. The Explorer repeat ran after the updated cockpit test using `node tmp/m47finish/inspect.mjs before-repeat --crowns explorer`. The local comparison viewer in `tmp/m47finish/compare.html` loaded all 13 image pairs in Chrome. The northwest view shows larger spaces between banks and smaller wisps against the ridges. Nearby forms still appear soft. Group placement also changes, so the screenshots alone cannot isolate edge sharpening.

| View | Opening median / p95 ms | Updated median / p95 ms | Opening / updated over 25 ms |
| --- | ---: | ---: | ---: |
| Explorer stationary | 16.7 / 33.4 | 16.7 / 33.4 | 49 / 60 |
| Explorer moving | 16.7 / 33.4 | 16.7 / 33.4 | 38 / 46 |
| Cockpit stationary | 16.7 / 33.4 | 33.3 / 33.4 | 45 / 105 |
| Cockpit moving | 16.7 / 33.4 | 33.3 / 50.0 | 53 / 101 |

The repeated opening Explorer control measured 16.7 / 33.4 ms in both windows with 59 and 45 late frames. The cockpit slowdown in the separate sessions warrants a closer check. The Vite-only diagnostic `node tmp/m47finish/paired.mjs growth --crowns flight` alternates opening, updated, updated and opening maps in one cockpit session. It holds the updated temporal resolve constant, waits 2.2 seconds after each upload and warms up for 30 frames before each 126-frame measurement. This isolates the cost of the changing cloud field.

All eight windows in the alternating cockpit test measured 33.3 ms median and 33.4 ms p95. The opening map had 335 of 504 intervals over 25 ms and the updated map had 316. This did not reproduce a distribution-related penalty. It also shows that dense cloud scenes can still run around 30 fps on this machine. The isolated field comparison does not explain all changes between sessions or prove identical performance of the entire renderer.

## Valley cloud silhouettes

The [Norway MSFS 2024 flight at 3:11](https://youtu.be/F-7i6U45bZQ?t=191), [3:20](https://youtu.be/F-7i6U45bZQ?t=200) and [3:39](https://youtu.be/F-7i6U45bZQ?t=219) shows bright irregular crowns above ridges, fragments and open sky between deeper cells. These are qualitative references viewed in Chrome. No video frames are distributed with the simulator.

Append `&cloudSilhouette=0` to return to completed M47. The newer shape profile reduces lateral growth of shallow banks, lets the strongest centres also contribute to the deep layer and shifts the peak of the cloud body upward within the forecast column. Both layer endpoints remain fixed. The top erosion increases around weak protrusions. A lighter colour response in broken daylight softens the grey bases. The same density function drives view, reflections and shadow rays. The early skip test uses the augmented weather field. No extra volume samples, passes or changes to the thermal model were introduced. The earlier M47 lighting-only comparison explicitly disables this later density pass.

The ignored Chrome harness uses the opening camera settings with two additional low views at the same horizontal position. The valley uses a 540 m vertical offset, heading 331°, pitch 7° and 35% cloud. The ridge view uses 1,040 m, 274°, 5° and 44%. The high view repeats the 49% broken-cloud case. The cloud base and depth are 1,550 m and 2,150 m. These fixed views are separate from the earlier flight replay.

```sh
node tmp/cloud-study/look.mjs before --crowns explorer
node tmp/cloud-study/look.mjs final --crowns explorer
node tmp/cloud-study/look.mjs final --crowns flight
bash tmp/m47finish/check.sh
npm run build -- --outDir tmp/cloud-study/build
```

All 140 focused checks passed and the production build succeeded. M27 and M35 checksums matched. Both 126-frame Explorer windows held 16.7 ms median and 33.4 ms p95 before and after. The median Cumulus motion GPU cost rose from 1.84 to 2.03 ms in the valley and from 2.13 to 2.52 ms in the dense view. The updated cockpit recorded 16.7 ms median in both views and 33.4 / 33.3 ms p95 respectively. There was no matched original cockpit timing for this pass. No reported WebGPU or page errors occurred. The ridge view shows more distinct towers above low banks. Close wisps are still soft and distant bases can align in rows.

## Fine cloud reconstruction and gaps between distant banks

Use `&cloudFine=0` in either Bjorli view to restore the valley silhouette version. The [3:39 Norway reference](https://youtu.be/F-7i6U45bZQ?t=219) shows distinct groups with large openings above the ridges. The new distribution stays anchored to the weather field at all distances so that flying toward the formation does not switch its shape.

The renderer samples the same four neighbouring rays. Cubic interpolation gives more weight to the nearest ray for both premultiplied colour and opacity-weighted depth. History confidence still uses the actual jitter phase. The existing opacity curve now contributes 58% at a strong nearby rim and reaches its previous full effect by 5.6 km. The local minimum and maximum bound the result. This recovers contrast within the existing resolution and cannot recover features smaller than the ray spacing.

At initial texture packing, a periodic shear of the existing broad pattern modulates low cloud growth. A smooth upper limit replaces the hard cap above 202. Of 262,144 growth texels, 25,588 previously saturated at 255 and none do in this pass. Mean growth changes from 120.3 to 110.2. This may open larger clear patches. These values measure a rendering input, not cloud cover percentages. The three original weather channels, forecast, glider physics and cloud sampling budget are unchanged.

### Verification

Local ignored harness on Apple M5 with AC power, Chrome 159 WebGPU at 1440 × 900, cinematic clouds at 720 × 450. The previous matched Explorer and cockpit views came from `tmp/cloud-study/views-final`. Both route replays used a fresh AS 33 Me track and archived MET Norway and Frost conditions from 11 June 2026. The aircraft flew 80.31 km in 39 min 55 s of simulated time with 287,398 JSBSim steps. Three thermal circles gained 122 m. It finished airborne near Molde at 1,066 m MSL. The browser replay uses one second of flight per rendered pose. It does not measure real-time endurance.

```sh
node tmp/cloud-fine/produce.mjs --circle --msl=2300 --m42
node tmp/cloud-fine/control.mjs --m42=final
node tmp/cloud-fine/route.mjs --m42=final
node tmp/cloud-fine/look.mjs final --crowns explorer
node tmp/cloud-fine/look.mjs final --crowns flight
bash tmp/cloud-fine/check.sh
npm run build -- --outDir tmp/cloud-fine/build
shasum -a 256 -c tmp/cloud-fine/start.sha
```

The 142 focused checks and production build passed. Both frozen benchmark files retained their hashes. Both route runs applied all 160 weather updates across 2,396 poses with seven terrain levels, zero failed terrain requests and no reported browser errors.

| Accelerated replay | Median ms | p95 ms | p99 ms | Maximum ms | Over 25 ms | Over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous silhouettes | 16.7 | 16.8 | 33.3 | 66.7 | 50 | 7 |
| Fine clouds | 16.7 | 16.8 | 33.4 | 83.3 | 51 | 6 |

The longest updated interval was at pose 164 during circling, without a weather update at that pose. The measurements do not establish the cause of that interval. The median and p95 held steady, with occasional long frames in both runs.

The comparison viewer loaded 13 pairs including all five settled flight stops. The ridge view shows wider gaps between groups and more distinct outlines on the small nearby puffs. The closest translucent wisps still soften, and distant bases sometimes line up. The cloudier comparison views show the change more clearly than the sparse route. Each timing window below contains 126 intervals with GPU profiling. The original matched views were recorded earlier. The final row pair repeats the old cockpit with `node tmp/cloud-fine/look.mjs before-repeat --crowns flight` immediately after the update check.

| Camera and setting | Median / p95 ms | Over 25 ms | Cumulus motion GPU ms |
| --- | ---: | ---: | ---: |
| Explorer valley previous | 16.7 / 33.4 | 29 | 2.03 |
| Explorer valley updated | 16.7 / 33.4 | 31 | 2.16 |
| Explorer dense previous | 16.7 / 33.4 | 43 | 2.52 |
| Explorer dense updated | 16.7 / 33.4 | 41 | 2.62 |
| Cockpit valley previous | 16.7 / 33.4 | 53 | 1.57 |
| Cockpit dense previous | 16.7 / 33.3 | 33 | 1.64 |
| Cockpit valley updated | 33.2 / 33.4 | 65 | 1.84 |
| Cockpit dense updated | 33.3 / 33.4 | 71 | 2.23 |
| Cockpit valley previous repeat | 16.8 / 33.4 | 62 | 1.90 |
| Cockpit dense previous repeat | 33.3 / 33.4 | 76 | 2.33 |

The valley repeat straddles the display refresh boundary with three fewer late frames. Across the two cockpit windows there were 136 late frames on the update and 138 on the repeated control. Both versions can drop to about 30 fps. These short tests cannot establish identical performance under all conditions.

## Cloud microstructure and atmospheric depth

Append `&cloudDepthLight=0` in Bjorli Explorer or flight to return to the fine cloud reconstruction. Earlier comparison switches also disable this pass. The previous reconstruction test pins this new option off so that it still compares the same two earlier shaders.

The [Norway video at 3:11](https://youtu.be/F-7i6U45bZQ?t=191) and [the lake view at 3:39](https://youtu.be/F-7i6U45bZQ?t=219) guided the relative brightness of sunlit cumulus, shaded ridges and the lower sky. No reference imagery enters the simulator.

The low cumulus detail lookup uses different horizontal and vertical scales, with greater distortion from the existing larger billows. A tighter response around the detail texture's median separates bright protrusions from eroded folds. Parcel motion remains the coordinate reference. Where the upper layers overlap, their native detail coordinates still take precedence. The camera and reflection share the cloud lighting response. The renderer retains the original texture count, march steps and temporal filtering.

The daylight palette raises the blue component of the shared horizon before colour conversion. The gradient retains its golden-hour response as the sun drops. Directional contrast redistributes horizontal irradiance on clear days. More forward scattering in valleys and a later transition to horizon colour separate middle and far ridges. The changes are visual approximations. Forecast data, flight physics, thermal strengths, terrain assets and vegetation settings stay unchanged.

### Matched checks

The ignored local harness uses the same poses and coverage as the fine cloud checks and adds an evening view at 20:00, 1,450 m vertical offset, heading 305°, pitch 0° and 38% coverage. The 14:00 valley and dense windows each measure 126 frame intervals following 30 warm-up frames. The tests run one Chrome WebGPU window at a time on Apple M5 with AC power, 1440 × 900, standard atmosphere and cinematic clouds. These are stationary camera checks with GPU profiling.

```sh
node tmp/cloud-depth/look.mjs before --crowns explorer
node tmp/cloud-depth/look.mjs before --crowns flight
node tmp/cloud-depth/look.mjs final --crowns flight
node tmp/cloud-depth/look.mjs final --crowns explorer
bash tmp/cloud-depth/check.sh
npm run build -- --outDir tmp/cloud-depth/build
shasum -a 256 -c tmp/cloud-depth/start.sha
```

All 144 focused tests and the production build passed. Both benchmark hashes matched. The 10 matched image pairs loaded in Chrome. The clearest differences were brighter, more irregular folds on the sunlit flank and a bluer transition from the distant ridges to the sky. The closest wisps still soften at the interleaved resolution. A single image cannot establish stability in motion.

| Profiled window | Previous median / p95 ms | Updated median / p95 ms | Frames above 25 ms before / after |
| --- | ---: | ---: | ---: |
| Explorer valley | 16.7 / 33.4 | 16.7 / 33.4 | 49 / 8 |
| Explorer dense | 16.7 / 33.3 | 33.3 / 33.4 | 15 / 69 |
| Cockpit valley | 16.7 / 33.4 | 16.7 / 33.4 | 55 / 57 |
| Cockpit dense | 16.7 / 33.4 | 33.3 / 33.4 | 58 / 64 |

The separate timing runs showed variability and a slower median in dense cloud. A Vite-only paired check (`node tmp/cloud-depth/look.mjs test --crowns flight --paired`) rendered the previous and updated cloud colour shaders in the same frames, sharing the updated sky, shadow atlas and weather. Median cloud march GPU time was 1.31 / 1.38 ms in the valley and 1.70 / 1.70 ms in dense cloud. Both history passes measured 0.13 ms. This checks the cost of cloud shading and excludes the additional offscreen pipeline from normal frame-rate comparisons.

With profiling off, the reverse-order dense cockpit test used `node tmp/cloud-depth/pace.mjs new-pace --crowns flight` followed by `node tmp/cloud-depth/pace.mjs before-pace --crowns flight`. Each version measured medians of 33.4, 33.3 and 33.3 ms with 50.1 ms p95 across three windows. The updated version had 346 of 378 intervals over 25 ms versus 361 previously. This pair did not reproduce the slowdown, but both runs show the existing dense-cloud frame pacing limit.

## Takram Vanilla cloud mode

Choose **Cloud mode → Takram Vanilla** in Terrain Explorer or open Weather with **O** and choose the same setting in flight. Press Resume after choosing. The cloud mode control moved from in-flight Settings to Weather. The selection is stored in the existing cloud mode preference. The URL parameter `cloudMode=takram` selects the mode for a session. Soaring weather remains the default. Choose it to restore the connection between simulated thermal formation and visible clouds.

The visual target is the [Takram Vanilla story](https://takram-design-engineering.github.io/three-geospatial/?path=/story/clouds-clouds--vanilla). The WGSL adaptation uses the installed MIT-licensed Takram weather channels, density profile, shape field, detail frequency and 350 m turbulence displacement. The lower and deeper layers use the proportions of the native 750–1400 m and 1000–2200 m decks inside the weather column. Their combined envelope follows the local base and thickness. Overlapping upper decks keep the existing regional mapping. The mode bypasses the custom group redistribution, forced towers and thermal and street modulation of visual cloud density. It leaves the atmospheric lift, glider physics and forecast untouched.

Babylon compiles the alternate density source for the visible volume, reflection and shadow map on demand. The weather comparison key resets temporal history on a switch. The first selection can incur shader compilation time. The regional sun, scattering, wind, temporal filter, resolution budget and terrain remain in use, so the result differs from the standalone Three.js story.

The ignored harness `node tmp/cloud-depth/vanilla.mjs vanilla --crowns explorer` and the corresponding `flight` run switch modes and restore the default. The browser game runs without any external story or asset fetch. The test in `tests/babylon-sky.test.mjs` also checks repeated switching, all three material paths, coverage and texture count. The final focused suite passed 145 checks. Production build `npm run build -- --outDir tmp/cloud-depth/verified` passed.

Vanilla medians for valley / dense views were 33.4 / 16.7 ms in Explorer and 16.7 / 33.3 ms in the cockpit. Corresponding cloud motion GPU medians were 0.82 / 1.38 ms and 0.92 / 1.44 ms. No browser or shader errors were reported on the switches. The separate windows are too variable to claim constant frame rates or a speedup.
