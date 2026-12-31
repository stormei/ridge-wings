# Bjorli 10 km · visual baseline and frame pacing

See the [implementation plan](bjorli-10km-plan.md) for the acceptance thresholds. The baseline is d40636e4, retaining M140. The local reference bundle was copied from that checkpoint before the old build directory was cleaned. All new captures, traces and builds belong under ignored `tmp/`. Use different labels for every run.

## Static reference

Chrome 159.0.8154.113 headless WebGPU on Apple M5 with 16 GiB, macOS 26.6.2, AC power and lid open. Node 22.23.5. AS 33 Me at ENLB, 1280 × 800 at DPR 1. The paused scenery viewer uses high trees, cinematic clouds and 12 kt wind on June 21. The three cases are 14:00 at 38% cloud, 20:30 at 38% and 14:00 at 75%. The file suffix “noon” names the 14:00 daytime preset. Use the recorded pose and actual settings in each views.json for comparisons. These are live imagery sessions. Identical camera placement does not freeze moving clouds, passing traffic, temporal history or provider content.

The reference produced 36 lossless PNGs. Every pose reported native output and landscape, seven photographic rings and zero cumulative terrain fetch failures at the final sample. The gallery was visually inspected. Prioritize the near grass and apron transition in Verge, tree repetition in Canopy and Bend, the road-to-photo transition in Village and the shaded rock face in Ridge for later work. Tarn looks down onto high ground with little visible forest. A low tree count alone is insufficient evidence of a loading failure. No matched MSFS captures or independent reviewer scores were available.

```sh
# Build each revision in its own clean output directory.
npm run build -- --outDir tmp/b10/c2
node scripts/bjorli10-views.mjs tmp/b10/base m0
node scripts/bjorli10-gallery.mjs m0
B10_TRIAL=combined node scripts/bjorli10-views.mjs tmp/b10/c2 m1
node scripts/bjorli10-compare.mjs m0 m1
```

Open `tmp/bjorli10/m0/index.html` for the gallery or `tmp/bjorli10/m1/compare.html` for the split view. The comparator rejects mismatched poses, quality settings, resolution or rings. It sorts pairs by absolute RGB error to guide inspection. It does not grade realism. To inspect fewer locations append preset names to the views command.

The first combined trial matched the reference settings in all 36 pairs, with equal reported vegetation counts and no reported tile failures. Counts are upstream of GPU compaction. In the two most divergent locations, Bend had small shading changes and Forest showed a temporary difference in foreground trees. Forest daylight RGB mean absolute error was 7.91 on the 0–255 scale. Later Forest images were closer, down to 0.15 in broken cloud. The capture script now requires a longer idle window after moving. Repeat captures on the same final bundle with and without the combined trial showed foreground trees in both views, with daylight error 4.27. This demonstrates sensitivity to settling and lighting. Pixel identity and absence of motion artifacts remain unproven. Use the follow-up pair for Forest and Bend.

```sh
node scripts/bjorli10-views.mjs tmp/b10/c2 repeat0 forest bend
B10_TRIAL=combined node scripts/bjorli10-views.mjs tmp/b10/c2 repeat1 forest bend
node scripts/bjorli10-compare.mjs repeat0 repeat1
```

## Motion and timing

The standard live flight remains the original M140 sequence. Start timing at speed above 20 m/s and alternate exterior, cockpit and exterior at 21 s per leg. The endurance option runs three cycles with six cuts. No warmup is removed from these measurements. A trace is a separate diagnostic run. Each row contains renderer frame, CPU start in ms, preparation, sync and submission durations, upload count, cumulative outdoor continuations, outdoor starts, cabin captures, lake passes, draw calls, triangles and shadow updates. These durations can include browser waits. They do not measure GPU execution. Event correlations are descriptive.

```sh
node scripts/m140-validation.mjs tmp/b10/c2 b10trace2 --native --trace --endurance
node scripts/bjorli10-trace.mjs tmp/m140/b10trace2/report.json
node scripts/m140-validation.mjs tmp/b10/c2 c1native --native --trial=combined --endurance
node scripts/m140-validation.mjs tmp/b10/c2 c1plain --native --trial=scenery --endurance
node scripts/m140-validation.mjs tmp/b10/c2 c2adaptive --adaptive --trial=combined --endurance
```

The commands use the final build with opt-in switches. The recorded control used `tmp/b10/native` with the scale lock and diagnostic hooks only. The initial `tmp/b10/c1` candidate enabled all experiments by default. The final `c2` keeps experiments off by default. Use `--trial=forest`, `--trial=ground`, `--trial=exterior`, `--trial=scenery` (forest and ground) or `--trial=combined`. These set the `b10trial` URL parameter. The views and replay scripts take the same trial names via `B10_TRIAL`. The native switch holds the landscape at the configured maximum without enabling continuous GPU timestamp queries. The gate independently checks the actual landscape and output resolution at each callback. Existing cloud and tree controllers still run. Inspect their sampled state separately. Failure returns nonzero after saving the report. No flags keeps the historical integration checks.

The diagnostic control recorded 59.62 FPS, p99 16.8 ms, maximum 66.6 ms, 69 of 11,268 intervals over 25 ms, worst ten seconds 58.3 FPS and 100% native landscape. The 147–168 s cockpit leg had one long interval and the final exterior leg had 26. Median exterior submissions approached 800 draws compared with roughly 450 in the first cockpit leg. This led to testing main-pass draw reuse separately from shadow reuse.

### First live results

| 189 s run | FPS | p99 ms | Max ms | Over 25 ms | Worst 10 s FPS | Native |
|---|---:|---:|---:|---:|---:|---:|
| Diagnostic control | 59.62 | 16.8 | 66.6 | 69 / 11,268 | 58.3 | 100% |
| Combined | 59.10 | 33.3 | 133.3 | 161 / 11,170 | 56.2 | 100% |
| Scenery only | 58.44 | 33.3 | 83.4 | 285 / 11,046 | 53.8 | 100% |
| Combined adaptive, final build | 58.65 | 33.3 | 100.0 | 240 / 11,085 | 53.7 | 100% |

All four failed pacing. The diagnostic trace has additional CPU instrumentation, so this is exploratory evidence. No causal speedup or regression can be isolated from this sequence. The sampled median adaptive CPU pressure signal increased from 11.39 to 12.56 to 13.56 ms. Thermal status was unavailable. The cloud march stayed at 160 × 100 in the first two runs. On the final adaptive run the landscape remained native and the sampled cloud march remained 160 × 100. The render and page error log was empty. Exterior legs accounted for 213 of the 240 intervals over 25 ms, including 88 in the 105–126 s leg. That leg also recorded 89 misses in the scenery-only run. These are wall-clock leg assignments and include cuts. Prioritize a matched trace of 105–126 s with aircraft submission, streaming and browser waits separated. No trial should ship on this evidence. For a repeat, alternate fresh untraced control and candidate runs with the same power and cooldown conditions, then test shipping adaptive mode. Do not pool away failed windows.

The [route manifest](../scripts/bjorli10-routes.json) also defines four synthetic graphics trajectories. Run `node scripts/bjorli10-replay.mjs tmp/b10/c2 replay1 ridge` with airfield, valley, ridge or overview. The inspector holds JSBSim paused and warms for 30 s. The runner uses a DTM10 profile, a smoothed 10 Hz pose track and time-based interpolation. Airfield is a low pass and climb. Ridge is two banked circles. These camera paths exercise rendering only. They do not establish safe flight clearance, realistic control inputs, actual takeoff dynamics or sustained live-flight performance.

The combined trial passed one 120 s airfield cockpit replay at native resolution on the final build. Across 7,196 intervals the average was 59.96 FPS, p99 16.8 ms and maximum 33.4 ms. Five intervals exceeded 25 ms, none exceeded 50 ms and the slowest ten seconds averaged 59.6 FPS. The cloud march stayed at 160 × 100 in the samples. The final image showed the cockpit above the treeline. This is a pacing pass with missed refreshes. There is no paired speedup claim.

```sh
B10_TRIAL=combined node scripts/bjorli10-replay.mjs tmp/b10/c2 replay1 airfield
```

The other three replay paths have only been checked headlessly for pose continuity. The extended endurance loop, full A/B repetitions, visible-browser presentation trace, network fault tests and external reference review remain outstanding.

## Implementation and checks

- The forest compute pass tests the zero-weight region of the existing vertex density and range fades. It retains 2 m of distance padding and a rank guard. Near upright trees use a padded lateral clip test. Tangent-plane vegetation bypasses that lateral test. A stem visible to either main or water camera survives. No tree generation, authored density, fade widths or LOD settings change.
- The cinematic terrain shader skips soil and gravel taps only where their blend weights vanish. Texture gradients, scale thresholds and all transition bands stay intact.
- Exterior draw reuse is limited to the AS 33 Me at Bjorli with the default shadow bundle policy. The main draw phase begins after the streaming scenery and other render targets. The renderer restores compatibility mode on exit. Aircraft assets, JSBSim, terrain contact and weather physics remain unchanged.

```sh
node --test tests/bjorli10*.mjs tests/*forest*.test.mjs tests/babylon-cinematic-land.test.mjs tests/bjorli-ground*.mjs
npm run test:foundation
# With the production preview on port 4223
node scripts/m76-visibility.mjs http://127.0.0.1:4223/
node scripts/m131-webgpu.mjs http://127.0.0.1:4223/
```

The production build passed with large-chunk warnings. All 34 focused checks passed after the trial switches were added. On the first candidate 656 foundation checks passed, plus water type checking. The two GPU checks passed for the 16 visibility selections and indirect first-instance reads. Separate live production runs cover the browser path. The foundation wrapper's optional WebGPU rebuild was skipped.

## Visual pass · airfield meadow and farm rows

The enhanced Bjorli runway verge now uses crossed leaf clusters with a generated cutout texture, dark roots, curved blades and fine seed heads. The short centre wheel path and rougher outer margin follow the existing swath model. The main clumps taper over 24–118 m at full detail and sink into the terrain as they recede. The planting strip still leaves pavement and the apron access gap clear. Use `vergeFlora=0` to inspect the old opaque geometry. The M93 historical geometry test explicitly selects that original template. The basic M72 mode is unchanged.

Within the existing 3.2 km square ground mask, the blue channel above neutral now represents parcel-aligned passes with different swath widths and a pair of narrow wheel marks. The shader modulates the aerial colour with the existing grass scan, soil variation and small normal changes. The exclusion mask suppresses the row signal around roads, structures and wetlands. Use `fieldRows=0` to restore the original mask and shader together. Row placement and grass growth are artistic estimates. No new data, contact geometry or flight model changes.

The production preview used the standard WebGPU scenery viewer with performance trials off. All 15 pairs matched pose, settings, landscape resolution and ring count across Valley, Runway, Verge, Farm and Village in the three lighting presets above. The strongest visible improvement is the close verge, where individual blades replace broad triangles. At grazing angles the transition to flatter grass is still visible. Farm changes are subtle and coverage depends on mapped agricultural polygons. This is a local first pass within the larger 10 km plan. No timing claims.

```sh
node --test tests/bjorli-*.test.mjs tests/m93-*.test.mjs tests/m11-verge.test.mjs tests/babylon-cinematic-land.test.mjs
npm run build -- --outDir tmp/b10/visual2
node scripts/bjorli10-views.mjs tmp/b10/visual2 meadow valley runway verge farm village
node scripts/bjorli10-compare.mjs m0 meadow
node scripts/bjorli10-gallery.mjs meadow
```

All 86 focused tests passed. The local gallery and comparison are in `tmp/bjorli10/meadow/`. The original reference gallery is required for the comparison.

## Visual pass · Bjorli forest

The ENLB flight forest uses the local treatment by default with scenery detail enabled. Add `bjorliForest=0` to the URL and reload to compare the previous rendering. The weight is one throughout ±5,000 m east and south, including the corners. It fades smoothly to zero over the next 600 m. This preserves the regional transition. The vegetation editor, exclusion tests, harvested stands, terrain heights and aircraft are unchanged.

The June palette uses cooler pine, darker spruce and more subdued birch highlights. Species, sunlight, crown depth and the existing photographic match all contribute. The ratios are visual estimates for summer. They have no calibrated reflectance or seasonal measurements behind them. The [Lesja Bjorlia assessment](https://www.lesja.kommune.no/_f/p127/i51a4a503-7d22-4800-83cf-79cc80bd1cbe/2014_sweco_bjorlia_bjorli_konsekvensutredning-overvannsplan-lesja.pdf#page=13) describes pine and birch below, scattered planted spruce and subalpine birch above. This informs the fallback in unmapped stands. The local SR16 inventory takes priority. A square 16 m sampling grid at ENLB found 108,937 broadleaf, 72,445 pine, 5,901 spruce, 3,399 harvest and 199,943 unclassified sample positions. The samples indicate dominant group, including woodland in 79 of 100 one-kilometre squares. Missing data does not establish bare ground. Existing land cover, treeline and clearance rules still apply.

Crown spread varies by exposure and stand, with seeded bends, uneven shoulders, relief on branch clusters and directional normals on filtered distant trees. The close floor uses the existing ground scan for litter and irregular patches of moss, blending the airfield woodland mask into terrain forest classes outside the survey. The floor detail fades between 150 and 460 m from the viewer. No external images or tree assets were added.

### Reproduction

```sh
node --test tests/bjorli-*.test.mjs tests/vegetation-*.test.mjs tests/m*forest*.test.mjs tests/m11-vegetation.test.mjs tests/babylon-cinematic-*.test.mjs tests/m12-ground.test.mjs tests/m93-ground.test.mjs tests/m117-vegetation.test.mjs tests/babylon-ridge-light.test.mjs
npm run build -- --outDir tmp/b10/forest
B10_FOREST=0 node scripts/bjorli10-views.mjs tmp/b10/forest oldwoods canopy forest grove westwoods eastwoods northwoods southwoods pass
node scripts/bjorli10-views.mjs tmp/b10/forest forest canopy forest grove westwoods eastwoods northwoods southwoods pass
node scripts/bjorli10-compare.mjs oldwoods forest
node scripts/bjorli10-gallery.mjs forest
```

177 tests passed. Use the same build with the pass disabled for the control. Run the two Chrome sessions sequentially. An overlapping run timed out waiting for terrain and vegetation readiness. The capture helper now allows up to 600 polling attempts while retaining the same continuous idle requirement. The review uses 1280 × 800 Chrome WebGPU, high tree settings and cinematic clouds. These are settled static poses. Moving clouds and temporal sampling vary between frames. This check does not measure motion, frame pacing or equivalence to another simulator.

Chrome 159.0.8154.113 captured 24 matched pairs with zero reported browser errors. The canopy and evening forest views show less yellow on individual crowns. The eastern valley retains distinct stands along the river. West, north and south boundary cameras look across exposed ground toward the wooded valley. Repeated middle-distance silhouettes and angular low plants in the grove remain visible. The local comparison is in `tmp/bjorli10/forest/compare.html` and reads the neighbouring `oldwoods` folder.

## Branches, understory and grass transitions

This pass builds on the previous local forest. The middle mesh now selects one of three seeded templates per species. Each closed lobe turns and shifts as a unit. Distant crowns use a seed-dependent taper and lean at resolvable sizes. Close conifers use the bundled Poly Haven Fir Tree 01 colour, mask and bark images listed in `ATTRIBUTION.md`. These are visual proxies for local conifers. Broadleaf sprays have more lighting variation. Forked understory shoots and a second layer of short sedges fill woodland gaps. Land and water exclusions still apply.

The main runway verge previously shrank each 25 m section based on its centre. It now fades per vertex in world coordinates. The CPU keeps each section until its nearest corner has passed the last visible blade. The original 34 m proximity flag still selects nearby tree detail. It no longer hides the verge. The two main sprays have staggered roots, splayed tips and varying lean to reduce the X pattern from above. Outer grass thins into the field, and mottled turf continues the colour of the blades into the distance. Very short grass, flowers and dense secondary cover have individual ranges. Ground speed still trims the extra near layer.

| Layer | Distance treatment |
| --- | --- |
| Main runway blades | Start fading at 38 m, finish at approximately 155–196 m with a height weight of 1.65 |
| Turf colour under blades | Becomes fully visible by 54 m and fades from 136 to 330 m |
| Surrounding grass and heather | Fade between 46 m and a seed-dependent 131–168 m |
| Short sedge infill | Fade over 14–38 m |

These are outer limits. Thin blades can become subpixel sooner. The 16 and 64 m streaming grids include the half-diagonal and a camera travel allowance beyond their fade radii. A conservative GPU cull retains roots through the extended fade. The smoke tests cover the old height threshold, tile corner coverage, species template stability, water, buildings, ground masks and runway clearance.

```sh
node --test --test-concurrency=2 tests/bjorli-*.test.mjs tests/vegetation-*.test.mjs tests/m*forest*.test.mjs tests/m11-vegetation.test.mjs tests/m11-verge.test.mjs tests/babylon-cinematic-*.test.mjs tests/m12-ground.test.mjs tests/m93-ground.test.mjs tests/m117-vegetation.test.mjs tests/babylon-ridge-light.test.mjs tests/m13-flora.test.mjs tests/m54-close-flora.test.mjs tests/m79-airfield.test.mjs
npm run build -- --outDir tmp/b10/flora4
node scripts/bjorli10-views.mjs tmp/b10/forest priorflora verge grove canopy forest farm runway eastwoods
node scripts/bjorli10-views.mjs tmp/b10/flora4 flora4 verge grove canopy forest farm runway eastwoods
node scripts/bjorli10-gallery.mjs flora4
node scripts/bjorli10-compare.mjs priorflora flora4
node scripts/bjorli10-views.mjs tmp/b10/flora4 edgesfinal across raised
```

The prior build is the saved local forest pass from before these changes. The additional grass checks use the verge camera at 36 m AGL and a cross-strip view at 12 m. The views use a summer setting. Screenshots cannot establish temporal stability or frame rate.

The production build succeeded. All 193 focused checks passed. Chrome WebGPU at 1280 × 800 produced 21 matched pairs plus six edge views with no reported browser errors. The 12 m view shows fewer crossed fans. At 36 m the strip continues into the distance without a section-wide altitude switch. Some sparse floor patches, flat sprays at grazing angles and similar crowns remain. Local outputs are in `tmp/bjorli10/flora4`, `tmp/bjorli10/priorflora` and `tmp/bjorli10/edgesfinal`.

## Crown structure and moving verge review

The middle tree layer now picks from eight seeded forms per tree type.
Spruce has five to seven whorls. Pine and broadleaf crowns have three to six
side lobes, and some develop a second high leader. Close branches have
tapered wood through the fork, an arched central spray with two folded
shoulders and separately tilted side shoots. The existing fir source supplies
the needle masks. The forms are reusable meshes. Distant stands can still
show similar outlines, and individual leaves remain textured cutouts.

The runway verge uses a continuous phase across 25 m boundaries. Independent
patch and group weights vary the fade start and end. The geometry sinks into
the soil as the ground shader increases its grass contribution. The maximum
blade range is 196 m. Ground colour continues the transition out to about
390 m, subject to the projected footprint and strip mask. The cutout keeps
leaf colour even at zero alpha to avoid filtering black into thin blades.
Distant grass is a surface treatment.

The moving check uses a landscape camera in the AS 33 Me WebGPU application.
It travels 660 m along the strip in 20 s, descending from 41 m to 5 m above
the flattened 583 m runway datum and then climbing back. Its lateral offset
varies from 5 to 17 m. It crosses the old 34 m height threshold in both
directions. Recording uses a 30 fps canvas stream at 1280 × 800. It is a
visual replay with a prescribed camera path. It does not run a JSBSim
approach or measure frame pacing.

```sh
node --test --test-concurrency=2 tests/bjorli-*.test.mjs tests/vegetation-*.test.mjs tests/m*forest*.test.mjs tests/m11-vegetation.test.mjs tests/m11-verge.test.mjs tests/babylon-cinematic-*.test.mjs tests/m12-ground.test.mjs tests/m93-ground.test.mjs tests/m117-vegetation.test.mjs tests/babylon-ridge-light.test.mjs tests/m13-flora.test.mjs tests/m54-close-flora.test.mjs tests/m79-airfield.test.mjs tests/building-finish.test.mjs tests/m12-settlement.test.mjs tests/m13-depth.test.mjs tests/m23-settlement.test.mjs tests/m24-architecture.test.mjs tests/m94-buildings.test.mjs
node --test --test-concurrency=2 tests/runway-surface.test.mjs tests/m11-viewer.test.mjs tests/m12-viewer.test.mjs tests/m14-stream.test.mjs tests/m25-roads.test.mjs tests/terrain-explorer.test.mjs
npm run build -- --outDir tmp/b10/village7
node scripts/bjorli10-lowpass.mjs tmp/b10/village7 pass7
node scripts/bjorli10-views.mjs tmp/b10/village7 edge7 verge
node scripts/bjorli10-views.mjs tmp/b10/village7 woods7 grove canopy forest
node scripts/bjorli10-compare.mjs flora4 woods7
```

The final comparison command needs the previous flora4 capture. Before the
last grass colour adjustment, the pass5 views covered Grove, Canopy, Forest,
Verge, Farm and Village in all three lighting settings. The forest comparison
used the first four of those views against flora4. See the
[building review](bjorli-buildings.md) for the subsequent landmark changes.

The production build and both focused test groups passed with 219 and 18
checks respectively, none skipped. Chrome WebGPU recorded the 20 s pass
without browser errors. Inspection of the low segment and both crossings
showed continuous grass thinning. The follow-up Verge views reduced the
dark band seen in the earlier pass where the alpha-tested blades became
subpixel. The lighter gravel edge and occasional bare patches remain visible.
The results cover this strip and camera path. No new 60 fps measurement
was taken. The local video is in `tmp/bjorli10/pass7`.

## Rauma and Lesjaskogsvatnet water

The detailed Rauma and lake materials reuse the existing ridge, cloud and
near/far scenery shadows. These attenuate sunlight reaching the bed, foam
and solar highlights. The single mirrored landscape already contains its
own lighting. The river now projects the change in reflected ray through
the capture camera, so the distortion turns with the view. The mirror
still represents only one water level at a time.

On the Rauma, two overlapping flow phases carry short ripples and surface
streaks. Breaking foam depends on local flow and slope. Gravel bars vary
the optical depth near the banks and fade away towards midstream. Exposed
and submerged cobbles share a scattered pattern. Refracted pixel size
limits the bed detail and moving light patterns. The lake uses short
wind waves, calmer patches between gusts, reduced long swell and a wider
solar highlight around a bright core. Depth, wave energy and focused
sunlight on gravel are procedural estimates. These changes leave surveyed
boundaries, terrain contact, water levels and aircraft dynamics alone.

Use fresh output labels for each build. The following commands reproduce
the local review with the water changes. The comparison requires the
earlier bundle's images under `tmp/bjorli10/wet16`, captured using the
same five views before changing the shaders.

```sh
npm run typecheck:water
npm run test:water
node --test --test-concurrency=2 tests/bjorli-*.test.mjs tests/m1[2356789]-*.test.mjs tests/m7[789]-airfield.test.mjs tests/m90-water.test.mjs tests/m119-water.test.mjs tests/m138-reflections.test.mjs tests/*river*.test.mjs tests/*lake*.test.mjs tests/inland-water-quality.test.mjs tests/babylon-scenery-shadows.test.mjs tests/babylon-cinematic-*.test.mjs
npm run build -- --outDir tmp/b10/water19
node scripts/bjorli10-views.mjs tmp/b10/water19 wet19 current river mirror shore bend
node scripts/bjorli10-compare.mjs wet16 wet19
node scripts/bjorli10-lowpass.mjs tmp/b10/water19 wetpass19 river
# With npm run dev running on port 4173
node scripts/m15-current-check.mjs --m17
```

Water type checking, 42 water tests and 263 related regression checks
passed with no skips. The WebGPU quad test measured +7, 0 and −7 pixels
for forward, still and reverse current. Extending bar relief through the
deep channel initially obscured that motion. The final relief tapers
between 3 m and 10 m from shore.

The three Rauma cameras are inside the square. The mapped western limit
of Lesjaskogsvatnet is about 6.28 km east of the origin, so Mirror and
Shore are explicit exceptions for lake review. The river replay follows
the mapped centreline upstream from x = −322 m to +82 m over 20 seconds,
descending from 31 m to 5 m above the modelled river level and climbing
again. It uses a scripted camera. Recording and settled views provide
visual evidence only. The 60 fps target needs separate timing.

The 15 production WebGPU pairs matched pose, quality, landscape rings,
output resolution and reported tree count, with zero reported terrain
fetch failures. The static reference settings above apply. The 54 m
view shows tree shadows crossing the right bank and fewer bright spots
over the gravel. At 7 m on the lake the reflected treeline stays more
continuous across the far shore. The bend view is partly obscured by
nearby trees. Some exposed riverbanks remain steep and smooth. The
current material cannot add missing bank geometry or change the timing
of the planar mirror.

The final 20 s WebGPU camera pass completed without reported browser errors.
All 21 resolution samples were 1280 × 800. The low segment shows reflected
trees, streaks of light and gravel appearing through shallow water.

## Mapped riverbanks and lake shores

The dry Rauma slope varies from about 4 to 9 m wide. The existing carved
bed, level profile, runway exclusions and aircraft contact queries are
unchanged. The detailed ENLB scenery path also adds shallow gravel fans,
individual stones, sedges and low multi-stem willows to the main Rauma
corridor and Lesjaskogsvatnet. These are generated details. The mapping
provides the bank polygons and islands, with no inventory of actual stones
or plants. The simulator reuses its gravel scan, meadow leaves and
broadleaf branch mask.

The [visual reference at 0:47](https://youtu.be/T3rlTTTIGkQ?t=47) shows
layers of fine foliage against bright water with a hazier background.
The near-shore vegetation uses open leaf sprays and overlapping branches
of different heights with gaps between thickets. The palette follows the
summer ENLB scene. The reference depicts Alaska in different lighting and
provides no local geographic data.

The shoreline index divides edges into intervals of at most 2.7 m and
groups them in 96 m cells. During flight the nearest cells load first
within 405 m of their centres and retire beyond 480 m. Each cluster checks
the crossing of water level and visible terrain triangles, including the
current focus patches. A height change above 6.5 cm at the sampled bank
or waterline triggers a rebuild. Only nearby imagery grids at zoom 16 or
higher support the detail. A missing grid, steep elevation mismatch or
unrelated tributary can leave gaps. Distant scenery retains the terrain
materials. Rocks and shrubs use local contact shading and receive the
existing scenery lighting. There is no additional reflection pass.

For the comparison, capture the original water build with the same
review scripts and label it `banks19`. The new Shingle and Cove angles
use the Current and Shore positions respectively. The pass over the
Rauma uses the route above. The second camera travels 360 m east past
the north shore of Lesjaskogsvatnet at 6–21 m above lake level. Both
are visual replays separate from timing measurements.

```sh
npm run typecheck:water
npm run test:water
node --test --test-concurrency=2 tests/bjorli-*.test.mjs tests/m1[2356789]-*.test.mjs tests/m7[789]-airfield.test.mjs tests/m90-water.test.mjs tests/m119-water.test.mjs tests/m138-reflections.test.mjs tests/*river*.test.mjs tests/*lake*.test.mjs tests/inland-water-quality.test.mjs tests/babylon-scenery-shadows.test.mjs tests/babylon-cinematic-*.test.mjs tests/m54-close-flora.test.mjs tests/vegetation-assets.test.mjs
npm run build -- --outDir tmp/b10/bank23
node scripts/bjorli10-views.mjs tmp/b10/bank23 banks23 shingle current river cove shore
node scripts/bjorli10-compare.mjs banks19 banks23
node scripts/bjorli10-lowpass.mjs tmp/b10/bank23 bankpass23 river
node scripts/bjorli10-lowpass.mjs tmp/b10/bank23 lakepass23 lake
```

The production build, water type check, 42 water tests and 278 related
regression checks passed with no skips. The new geometry checks cover
island and mainland orientation, deterministic placement, dry roots,
terrain changes and release after a camera cut.

Chrome 159 WebGPU matched all 15 scene pairs at the original settings
with no terrain failures. Each 20-second pass reported 21 native 1280 × 800
resolution samples and no captured browser errors. Inspect the Rauma
around 9–12 s for the open gravel bank and the lake around 7–13 s for
shrubs under the forest. The wooded point briefly obscures the shore near
the end. Some gravel boundaries still have a distinct edge, and the
nearest conifer branches look flat against the sky. The captures do not
measure uninterrupted flight performance.

## Shoreline light, gravel and branch depth

The [MSFS 2024 footage at 0:47](https://youtu.be/T3rlTTTIGkQ?t=47)
informed the gaps between backlit branches and the separation of successive
wooded slopes. Bjorli retains its summer foliage and local terrain.
The Alaska footage supplied no textures or geometry.

Close Bjorli trees now have tapered wood inside the principal and lateral
shoots. Each spray bends along a raised spine, with different reach, twist
and tip heights. The default conifer whorls use this path too. The existing
fir atlas resolves finer cutouts nearby, with more transmitted light near
sunlit tips. Crown colour grading extends along the lake with a soft falloff.
Tree placement, inventory and draw distances are unchanged. These extra
triangles increase the cost of the nearest tree meshes.

Only the gravel deposits blend over the terrain. Their opacity falls with
distance from the centre and drops to zero within 2.2 cm of the sampled
ground. Chips and larger stones remain opaque. A deposit adds one blended
mesh per occupied shoreline cell. The atmospheric adjustment uses the
existing visibility and sun direction. Additional scattering starts at
110 m, fades above the valley and falls away before 26 km. It is an
artistic approximation of low valley haze.

For the reference poses, use the preceding shoreline build for `banks23`
and `air23`. Keep the site, camera, cloud settings and date fixed.

```sh
npm run typecheck:water
npm run test:water
node --test --test-concurrency=2 tests/bjorli-*.test.mjs tests/m1[2356789]-*.test.mjs tests/m7[789]-airfield.test.mjs tests/m90-water.test.mjs tests/m119-water.test.mjs tests/m138-reflections.test.mjs tests/*river*.test.mjs tests/*lake*.test.mjs tests/inland-water-quality.test.mjs tests/babylon-scenery-shadows.test.mjs tests/babylon-cinematic-*.test.mjs tests/m54-close-flora.test.mjs tests/m55-*.test.mjs tests/vegetation-assets.test.mjs tests/babylon-aerial-perspective.test.mjs tests/atmosphere-profile.test.mjs tests/babylon-airfield-sample.test.mjs tests/m{35,92,126}-forest.test.mjs tests/m{74,75,76}-airfield.test.mjs
npm run build -- --outDir tmp/b10/bank24
node scripts/bjorli10-views.mjs tmp/b10/bank24 banks24 shingle current river cove shore
node scripts/bjorli10-compare.mjs banks23 banks24
node scripts/bjorli10-lowpass.mjs tmp/b10/bank24 bankpass24 river
node scripts/bjorli10-lowpass.mjs tmp/b10/bank24 lakepass24 lake
node scripts/bjorli10-views.mjs tmp/b10/bank23 air23 grove valley
node scripts/bjorli10-views.mjs tmp/b10/bank24 air24 grove valley
node scripts/bjorli10-compare.mjs air23 air24
```

The production build and water type check passed, along with 42 water
and 326 related tests with zero skips. On the M5 MacBook Air with 16 GB,
Chrome 159 WebGPU completed all 21 matched 1280 × 800 comparisons with
high trees and cinematic clouds. No terrain failures or browser errors
were recorded. A final guard restricts the new haze to Bjorli departures.
The emitted Bjorli aerial shader matched the captured build byte for byte.

Both 20-second camera replays produced 21 native resolution samples.
The Rauma at 7–10 seconds shows the broken silhouette of the near conifer
and a softer transition onto the dry bank. At the lake, the wooded point
fills the view around 16–18 seconds. Some leaf clusters remain conspicuous
up close and the deeper evening shadows obscure lower branches. The
additional ridge separation in the evening Valley view is subtle.
These captures do not establish live frame rate.

## Shared ground materials and ridge shading

The flight terrain now uses the existing CC0 [Grass Ground](https://polyhaven.com/a/grass_ground) and [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) colour scans beyond Bjorli. [Airfield photographs](bjorli-photo-review.md) and the Bjorli valley aerials guided the balance between field colour and small surface variations. The [Alaska reference at 0:47](https://youtu.be/T3rlTTTIGkQ?t=47) illustrates how detail survives the transition between grass, soil and shade in a close view. Geography and lighting differ. No imagery from the video or reference photos is shipped.

The two maps are shared per scenery loader. Detailed sites reuse their existing bindings. Ordinary mapped flight terrain adds two fragment samplers and waits for both maps to finish before applying them. The untextured horizon and separate showcase renderer retain their previous shaders. Bjorli's yard, rock and runway masks stay local. This change affects shading only. It leaves the DEM, contact elevations, mesh density and flight model intact.

The mean linear sRGB luminances of the two source JPEGs were approximately 0.122 and 0.402. These are texture statistics, independent of illumination measurements. World-space projections at 43 and 17 m supply clumps and aggregate, with a finer grass sample below 0.25 m per pixel. These spans are visual choices for structure between the orthophoto and close detail. They do not describe the dimensions of individual blades or stones. Rotate and warp the projections before computing their mip gradients. Fade grain from 550 to 1,600 m and between 0.44 and 1.55 m per pixel. The coarser of the two screen axes governs the fade. The terrain photo preserves the large-scale hue and layout. The grain affects albedo, roughness and bounded normal relief. Steep slopes use two side projections. Limit the combined rock normal perturbation relative to the elevation normal to reduce isolated highlights in shadow. The estimated mineral fill is conservative and based on slope, brightness and colour. Dark photographs, snow and local vegetation can still be misclassified.

For stills compare the scenery review presets valley, river, runway, verge, village and ridge at 1280 × 800, 21 June at 14:00, standard atmosphere, Takram cinematic clouds, 38% low cover and zero wind. Allow terrain, vegetation and transitions to settle. For quantitative checks, linearize each screenshot from sRGB and compute Y with coefficients 0.2126, 0.7152 and 0.0722. The local contrast metric is the mean absolute difference from the average of the left and upper pixels at a given offset, divided by mean Y. Higher contrast on open ground can reflect more material detail or noise. Inspect the images in motion as well.

| Sample (x, y, width, height) | Offset | Previous contrast | Current contrast | Previous mean Y | Current mean Y |
| --- | ---: | ---: | ---: | ---: | ---: |
| River meadow (40, 308, 277, 275) | 5 px | 0.0502 | 0.1106 | 0.0882 | 0.0879 |
| Village roadside (542, 640, 366, 135) | 5 px | 0.0440 | 0.1535 | 0.1255 | 0.1225 |
| Verge (347, 360, 768, 331) | 5 px | 0.1636 | 0.1910 | 0.1547 | 0.1557 |
| Runway marking (568, 526, 49, 137) | 5 px | 0.1319 | 0.1317 | 0.3900 | 0.3906 |
| Ridge shadow (293, 376, 604, 222) | 1 px | 0.2724 | 0.1672 | 0.0187 | 0.0219 |

The matched controls are from the previous directional roof light build. A separate diagnostic render replaced the combined shading normals with the terrain normal. The bright stipple diminished on the ridge while diagonal striations remained. The final shader bounds the normal perturbation and keeps the photographed fractures. The shaded face still shows directional patterns. Field texture is more legible at low altitude, but imagery cannot supply missing roadside geometry, drainage cuts or new channel crossings.

Two 20 s AS 33 Me camera passes used the same sky with 12 kt wind. The runway pass covered 660 m at 5–41 m above the strip. The village pass followed heading 144° for 1,020 m around scene coordinates (−1210, −1450), from 140 m to 80 m and back above the smoothed terrain. Grass, gravel and pavement were distinguishable at the lowest point. The pavement end still has a sharp transition. Texture remained visible through the cloud shadow over the fields, where a thin angular watercourse still stands out. Neither pass logged WebGPU errors. A separate Schänis launch at 450 ft AGL loaded both shared textures without the Bjorli detail maps.

The matched images and first two passes used build `earth3`. The next build skips texture reads when their contribution is zero and skips masked normal work. Use Node 22 and fresh ignored build and report names. Run timing checks sequentially without video capture or another browser test competing for GPU time.

```sh
npm run build -- --outDir tmp/b10/earth4
node --test tests/m3-visual-ground.test.mjs tests/m86-rendering.test.mjs tests/m11-terrain.test.mjs tests/m21-geology.test.mjs tests/babylon-cinematic-land.test.mjs
node scripts/bjorli10-replay.mjs tmp/b10/earth4 earthContinuous airfield
node scripts/m140-validation.mjs tmp/b10/earth4 earthLive --native
node scripts/m140-validation.mjs tmp/b10/earth4 earthLongLive --native --endurance
```

The production build and the broader terrain, material, scenery and replay suite passed (182 tests, zero skipped). Measurements used a 16 GB M5 MacBook Air on AC, Chrome 159.0.8154.113 WebGPU and Node 22.23.5 at native 1280 × 800. The airfield replay moves the cockpit camera for 120 s after a 30 s warm-up with JSBSim paused. The 63 s live flight includes two camera changes and advancing physics. Both measure browser animation frame intervals. Neither measures GPU time directly.

| Airfield replay | Mean fps | Worst 10 s fps | p99 ms | Over 25 ms | Max ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous directional roof build | 59.85 | 59.4 | 16.8 | 16 / 7183 | 50.1 |
| First material build | 56.38 | 51.3 | 33.4 | 403 / 6766 | 66.7 |
| Revised, interrupted by sleep | 49.44 | 39.2 | 50.0 | 1099 / 5933 | 266.6 |
| Revised, idle sleep assertion only | 57.09 | 35.0 | 33.4 | 219 / 6852 | 183.3 |
| Revised, continuous on AC | 59.98 | 59.7 | 16.8 | 3 / 7198 | 33.3 |

The previous build missed the maximum interval threshold by 0.1 ms. The first material build missed several thresholds after a series of visual captures. The next two replays spanned macOS sleep and wake events. Idle sleep prevention alone was insufficient. The lid was open at the power check. With `caffeinate -s` for the duration of the final replay on AC power, all pacing thresholds passed at native resolution. The earlier results remain here because the thermal state and background activity were uncontrolled. The differences do not isolate shader cost.

| Live flight | Mean fps | Worst 10 s fps | p99 ms | Over 25 ms | Max ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Revised, 63 s | 59.11 | 55.7 | 33.3 | 51 / 3725 | 66.7 |
| Previous directional roof build, 63 s | 59.46 | 57.6 | 16.8 | 32 / 3747 | 50.0 |
| Revised repeat, 63 s | 59.49 | 58.2 | 16.8 | 28 / 3749 | 66.7 |
| Revised, 189 s | 59.73 | 58.3 | 16.8 | 45 / 11289 | 66.7 |

All three short live flights missed the full pacing gate with unchanged graphics settings. The opening 21 s exterior view accounted for 43, 23 and 16 of the long intervals respectively. Each flight covered about 2.32 km without reported WebGPU errors. The revised repeat was close to the control on average but had a longer maximum interval. After the timed short flights a separate `earth4` runway recording replaced the earlier runway video for review. Both videos decoded at 1280 × 800 in Chrome, and all six comparison views and the slider passed the browser check.

The longer live flight at full resolution passed all timing criteria except the 50 ms maximum. Two intervals of 66.7 ms ended at about 1.12 s and 105.10 s, the latter near the second return to exterior view. No WebGPU errors were reported. These results establish near-60 fps on this route and machine, with occasional visible hitches. Other regions and resolutions have no corresponding timing measurement here.

## Near terrain geometry and material boundaries

The moving near grid now carries physical surface relief at all flight locations with suitable ground imagery. The visual target is the irregular transition from cut grass through soil into the hardstand in the [Bjorli airfield references](bjorli-photo-review.md) and the separation between vegetation, stones and shaded ground in the [MSFS 2024 example at 0:47](https://youtu.be/T3rlTTTIGkQ?t=47). These are qualitative references. The Alaska scene has different vegetation and lighting. No new image assets were imported.

The worker first stitches the survey triangles to their coarser parent. It saves the stitched heights for ground contact, then displaces the mesh for rendering, refreshes normals and culling bounds, and publishes both together. The same procedure runs on the JavaScript fallback. JSBSim contact queries that rely on mesh interpolation use the original triangles. Bjorli's dedicated elevation query still uses its existing survey. The terrain model, water levels and atmospheric height field are unchanged. This costs one CPU height array on the moving near grid, about 0.39 MiB at 320 segments. It also requires a copy of the existing 256 × 256 cover thumbnail on worker submissions. No extra triangles, render passes or texture bindings are required.

- Two rotated, world-space fields shape broad hummocks and smaller disturbances. The amplitude follows surface grade and an estimate of vegetation and mineral coverage from the thumbnail. Smooth surfaces have a nominal 9 mm amplitude, fully vegetated flat ground up to 10 cm and steep broken terrain up to 44 cm. These are procedural limits, independent of survey accuracy. The existing Bjorli drainage band has an additional shallow depression up to 11.5 cm. Its position and depth are visual estimates.
- The detail attenuates with mesh spacing, with smaller features gone at 4.2 m and all displacement gone at 13 m. The outer grid guard is at least 12 m wide, outside the 8 m overlap. Runway protection covers the departure field and local surveyed arrivals. Bjorli uses the existing graded apron and runway frame. Bright snow, blue water and missing pixels are filtered by colour and alpha. Muted water, baked shadows, unmarked roads and narrow features can still be misclassified. Geometry follows the terrain grid resolution, so it cannot resolve individual stones.
- Vertex shaders turn the six mapped land-cover IDs into independent weights before interpolation. The fragment shader uses them for vegetation, rock exposure, tint and roughness. Elsewhere, the shared scan shader estimates turf and mineral coverage from colour and slope. Fine tufts shift slightly relative to the substrate at grazing angles. Mixed areas admit exposed soil, coarse grains and pockets of shadow. At Bjorli, the gravel fringe follows the paved corners. The separate showcase renderer and untextured horizon are unchanged.

For a focused reproduction use Node 22 and fresh build and report names. Keep timed runs separate from video capture, concurrent tests and builds. On this Mac the two Chrome timing commands were each prefixed with `caffeinate -s` while plugged in.

```sh
node --test tests/ground-relief.test.mjs tests/m3-visual-ground.test.mjs tests/terrain-{morph,clipmap,physics,grid,visibility}.test.mjs tests/m11-verge.test.mjs tests/babylon-cinematic-land.test.mjs
npm run build -- --outDir tmp/b10/fold3
node scripts/m140-validation.mjs tmp/b10/fold3 reliefFinalLive --native --endurance
node scripts/bjorli10-replay.mjs tmp/b10/fold3 reliefFinalAirfield airfield
```

The initial 189 s live run with relief averaged 59.60 fps at full resolution, with 70 intervals over 25 ms and a maximum of 83.4 ms. The initial 120 s replay passed at 59.85 fps. The final worker reuses its private height array for contact data, keeps the normal buffer for recomputation and reuses the existing regular triangle index cache. This reduces recurring allocations without changing the rendered triangles. The production build and broader regression set passed with 239 tests and no skips. Coverage includes both triangle halves at a graded boundary, tile replacement, ground-contact separation, airfield protection, coverage interpolation and shader variants.

Final measurements used Chrome 159.0.8154.113 on the 16 GB Apple M5 MacBook Air, on AC at 100% charge, with Node 22.23.5 and the AS 33 Me at Bjorli. Lid state was not sampled for these runs. The renderer reported WebGPU at native 1280 × 800 throughout. The previous ground build's live measurement above averaged 59.73 fps. Runs were sequential, with uncontrolled cache and thermal state. This comparison does not isolate any single shader or worker cost.

| Final run | Mean fps | Worst 10 s fps | p99 ms | Over 25 ms | Max ms | Pacing check |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Airfield camera replay, 120 s | 59.80 | 59.1 | 16.8 | 24 / 7177 | 33.4 | Passed |
| Live flight, 189 s | 59.52 | 57.0 | 16.8 | 83 / 11250 | 66.7 | Failed |

The replay used a moving cockpit camera after a 30 s warm-up with flight physics paused. Live flight covered about 3.42 km, starting immediately after launch and switching between exterior and cockpit views. The longest three frame intervals ended at 1.20, 105.10 and 168.09 seconds, near startup and two returns to exterior view. The live run missed the rolling, maximum interval and missed-refresh criteria. It met average fps, p99 and native resolution criteria. The smaller worker allocation did not produce a measured improvement in average fps. Both runs finished without reported WebGPU errors. These are animation frame intervals on a specific route, not GPU render times or a guarantee of 60 fps at every site.

Two separate scripted visual checks used the runway and river paths in `scripts/bjorli10-lowpass.mjs` with a local capture harness selecting Takram cinematic clouds, 38% low cover and 12 kt wind. The runway camera followed the strip for 660 m, descending from 41 m to 5 m and climbing away. The Rauma camera followed the bend for 404 m at 5–31 m above the mapped water level. The 20 s recordings used a 30 fps capture stream and are excluded from the timing samples. Both reported native 1280 × 800 and no WebGPU errors.

At about 12 s on the runway pass, grass breaks through the strip of exposed soil before the white edge marking. A straight drainage band and part of the transition beyond the threshold remain conspicuous. At about 7 s over the river, the varying grass lip and brighter sediment are visible on the left opposite a shaded, wooded bank. The slope remains too regular in some reaches and several large rocks have angular outlines. Localised material work cannot replace surveyed bank geometry.

For geometry checks a temporary visual harness compared each returned Y value with the worker's contact height before publication. On the 321 × 321 grid at the Bjorli verge 91,934 vertices moved, with a 2.31 cm root mean square difference across the whole tile. The river and ridge samples gave 2.41 cm and 4.34 cm respectively. The grid perimeter and sampled runway stayed unchanged. A second-site launch at Schänis, 450 ft AGL, loaded both shared colour scans and returned 36,496 displaced vertices with a 1.21 cm root mean square difference. An initial diagnostic used the Bjorli heading for the Swiss grid. Rechecking the 520 × 15 m Schänis strip at its own heading of 164° found zero displaced runway or perimeter vertices. These figures describe the rendered geometry relative to contact, independent of any accuracy claim. All six matched Bjorli image comparisons and both videos decoded in Chrome. The comparison uses the previous ground material captures described above.

## Road edges, drainage and river deposits

The [Bjorli aerial photographs](https://norskeflyplasser.no/flyplass/bjorli/) show pale exposed sediment alternating with vegetated reaches along the Rauma. The [Bjorliheimen photos](https://www.bjorliheimen.no/overnatte/) show the contrast between local gravel, grass and pavement. The [MSFS 2024 sequence at 0:47](https://youtu.be/T3rlTTTIGkQ?t=47) is a visual reference for the relative size and separation of plants, mineral patches and water at low altitude. No scenery or textures were copied from the footage or photos. The game reuses its existing licensed terrain and gravel scans.

The nearest moving terrain grid now carries two interpolated margin weights in the existing float biome stream. The low three bits still identify land use. The worker computes distances to nearby road and water segments, applies a varying channel floor and raised lip on either side of paved roads, and transfers the two masks with the render surface. The runway, apron, grid seam and original terrain contact samples stay protected. The grade is visual only. Neither atmospheric relief nor JSBSim ground elevation uses these trenches.

Coverage depends on the data already available at each site.

- All photographic sites use the same near-ground shader and rock treatment. In the absence of mapped edges the worker looks for sustained neutral strips bordered on both sides by vegetation, or blue-green water bordering vegetation. These estimates are conservative, with shallower roadside relief. They can miss narrow roads or classify a field track as pavement.
- Bjorli and Vågå use road vectors in the local survey frame. Negative radii in the temporary worker spans protect narrow drives and paths from cuts. Where the regional Norwegian road mesh is available, a local batch follows the solved shoulders and adds gravel slopes, delineators and grass. It skips bridge spans and checks existing exclusions. The model assumes roughly 50 m between delineators and a nominal channel depth of 0.46 m. Locations and dimensions are illustrative.
- The Bjorli swale mesh and terrain share a curved centreline. The Rauma and Lesjaskogsvatnet have enlarged shallow gravel deposits, groups of asymmetric stones, sedges, willow and soft contact shading. The water mask remains unchanged. Bank widths and sediment sizes are inferred. The code does not model sediment transport or surveyed bathymetry.

### Verification of the new margins

```sh
npm run build -- --outDir tmp/b10/bold7
node --test --test-concurrency=2 tests/babylon-{cinematic-land,materials,sky,aerial-perspective,scenery-shadows}.test.mjs tests/bjorli-{ground-material,ground-changes,cinematic-floor,meadow,airfield,verge,photo-pass,yards,pavement}.test.mjs tests/{ground-relief,m3-visual-ground,m11-terrain,m11-verge,m12-ground,m13-imagery,m20-geology,m21-geology,m41-rocks,m42-cliffs,m53-rock-plants,m71-ground,m78-airfield,m93-ground,foundation-render-ground,m86-rendering,showcase-terrain,bjorli10-pacing,bjorli10-track,bjorli10-trial,terrain-clipmap,terrain-cover-shift,terrain-grid,terrain-atlas,terrain-elevation-normals,photographic-terrain,molde-terrain-detail,terrain-morph,terrain-physics,terrain-visibility,terrain-vertices,terrain-refinement,terrain-stream,terrain-grade,m127-terrain-pages}.test.mjs tests/{bjorli-shores,m12-banks,m16-banks,m12-settlement,m23-settlement,m25-roads,m84-arrival,m85-rendering,m79-airfield,m79-submission}.test.mjs
node scripts/m140-validation.mjs tmp/b10/bold7 bold7Live --native --endurance
```

The production build passed, with 280 focused tests passing and none skipped. The tests cover draped road edges, omitted bridge decks, exclusion at crossings, visual clearance from the runway, protected access tracks, arrival transforms, deterministic bank geometry, contact shading and packed mask replacement on a reused grid.

The local Vite review used AS 33 Me, Chrome WebGPU at 1280 × 800, 38% low cloud and the cinematic Takram sky. Matched stills cover Village, River, Ridge, Valley, Verge and Runway. Near-grid inspection at the village found changes of −0.587 to +0.533 m, with no changed runway or perimeter vertices. The 20 s camera routes cover the E136 over 580 m in eastings at about 19–41 m above ground, the Rauma over 404 m at 5–31 m above water, and 660 m along the strip at 5–41 m. They are scripted views with recording enabled and are excluded from timing. The preceding Schänis check exercised photographic terrain with no ENLB local geometry. A cross-country arrival at ENLB was not flown.

The river and road captures precede the last runway-only change. The low river pass shows exposed blocks and ragged grass, but some long sections still have a uniform grade. The roadside view shows a ditch along the E136 with grass at the lip and a parallel mapped path. The clearest changes are close to these features. In the valley and ridge views the broad landscape is still governed by the existing imagery and DEM.

An intermediate runway capture during concurrent browser sessions logged two undefined property reads. Both subsequent isolated captures completed without errors. In the final overhead pass the bright continuous swale strip has given way to a narrower dark trough with discontinuous grass on the lips. Its line remains visible along both sides of the runway. Chrome verified six before/after pairs, the slider and all five video files in the local review. The last change after those captures partitions the source spans into 512 m cells and avoids resubmitting identical biome buffers on parent grid refresh. It leaves the visual settings unchanged.

The two uninterrupted live tests below used the AS 33 Me, Chrome 159.0.8154.113 on the 16 GB Apple M5 MacBook Air, AC power, lid open, Node 22.23.5 and native 1280 × 800 at DPR 1. Each ran 189 seconds with six camera switches, without video recording. Both missed the 60 fps pacing target.

| Run | Mean fps | Lowest 10 s fps | p99 ms | Over 25 ms | Max ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before map indexing and upload reuse | 56.60 | 49.4 | 33.4 | 617 / 10698 | 83.4 |
| Final, 3.419 km | 57.54 | 50.5 | 33.4 | 443 / 10875 | 66.8 |

The pre-change relief build also missed the gate on a separate 63 s control run in this session at 57.81 fps. The final build averaged approximately 59.22 fps over its first 63 seconds. The final flight slowed after the 105 s camera cut and recorded four frames over 50 ms. The browser reported no errors or resolution reduction. The earlier 189 s baseline of 59.52 fps was recorded in another session. Single runs do not isolate the effect of the changes from machine load. The paused cockpit benchmark was not repeated.

## Flight ground scans and vegetation

The shared renderer samples 2048 × 2048 colour scans for leafy grass,
forest ground and gravel, with linear height in the grass and forest
alpha channels. World-space projections layer fine leaves over larger
areas of pasture, moss and humus. This changes the shaded surface. It
leaves the aerial source resolution, DEM, atmospheric relief and contact
elevations unchanged. See [assets and regeneration](bjorli-ktx2.md).
The fallback is the existing 1024 × 1024 JPEG set without packed heights.
Ordinary terrain now shares the forest scan with detailed sites.
The vegetation path is described in [the vegetation notes](vegetation-engine.md).

[Bjorli airfield aerials](https://norskeflyplasser.no/flyplass/bjorli/)
and [Bjorliheimen photographs](https://www.bjorliheimen.no/overnatte/)
provided visual references for the field, woodland and village palette.
The [MSFS 2024 sequence from 47 seconds](https://youtu.be/T3rlTTTIGkQ?t=47)
provided a qualitative target for visible surface detail and depth.
These comparisons do not establish measured colour accuracy or visual parity.

The production Vite check used Chrome 159.0.8154.113, Apple M5 MacBook Air,
16 GB, AC power, lid open, Node 22.23.5, 1280 × 800 at DPR 1.
Use fresh ignored output paths when repeating the checks.

```sh
npm run build -- --outDir tmp/b10/ground-check
node scripts/m140-validation.mjs tmp/b10/ground-check groundLive --native
node scripts/bjorli10-lowpass.mjs tmp/b10/ground-check groundForest canopy --timing-only --takram
node scripts/bjorli10-lowpass.mjs tmp/b10/ground-check groundStrip runway --timing-only --takram
```

Run the flight tests separately. The first starts immediately in live
flight, covers 2.324 km in 63 s and switches camera twice. The other
two use a moving scenery camera with physics paused. Each records
animation frame intervals over 20 s. Omit `--timing-only` and use a fresh
label to capture video instead. Timing excludes the recorder. The forest
route travels approximately 613 m at 30–50 m above smoothed DTM10
elevations. The runway route follows the verge for 660 m at 5–41 m above
the field datum. Both used 38% low cloud, Takram cinematic and 12 kt wind.

The matched WebGPU gallery compares Grove, Canopy, Verge, Forest, Marsh,
Village, River, West farm and Valley. The close verge shows more exposed
soil and leafy grass below the flower geometry. Some sedge clusters are
still easy to pick out in the grove. The forest pass crosses the road
near 7 s, with pale birch and darker conifers on both sides. Distant
crowns still share silhouettes. The runway drainage lines remain regular.
The Schänis check exercised the regional ground path and airfield
exclusions. Few trees were visible from that camera. All nine frame
pairs decoded at 1280 × 800, and the slider and three videos worked.

### Matched measurements

| Run | Before fps | Updated fps | Updated p99 ms | Updated max ms |
| --- | ---: | ---: | ---: | ---: |
| Live AS 33 Me | 57.67 | 57.19 | 33.4 | 250.1 |
| Forest replay | 30.13 | 31.67 | 66.7 | 100.1 |
| Runway replay | 48.41 | 49.71 | 50.0 | 66.7 |

The 60 fps gate failed. The live cockpit leg averaged 59.76 fps.
The worst 10 seconds averaged 52.8 fps on both builds. A 250 ms
frame occurred just after switching back to the exterior. The updated
flight had 148 of 3604 intervals above 25 ms, up from 137 of 3634.
The low passes used ASTC and all 21 resolution samples per pass were
native. Each value is from one run in a separate browser session.
Short differences should be treated as run-to-run variation. The selected
capture harness timed the pass first and then repeated it for video.
The repeatable commands above run each mode independently.

An intermediate shader sampled bark, foliage and branch textures together
and averaged 52.91 fps live. The selected shader computes gradients before
discard and selects the relevant samples. A further trial increased
visibility buffer capacity from 24 to 64 pages and tightened the clip test.
It reached 33.75 fps over the forest, 48.46 fps over the strip and 55.96
fps live. We removed it after the mixed result and 10 MiB allocation increase.

The production build and 410 focused tests passed with no skips.
