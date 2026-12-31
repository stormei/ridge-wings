# RidgeWings vegetation engine

Run `npm run dev` and open the [Bjorli viewer](http://127.0.0.1:4173/vegetation.html?view=100&quality=high) or the [AS 33 flight](http://127.0.0.1:4173/?location=bjorli&aircraft=as33&perf=1). The simulator's Trees menu starts in Adaptive. Fixed Low, Medium, High, Ultra and Off are also available.

Try the [forest fly-through](http://127.0.0.1:4173/vegetation.html?view=flyby&quality=high) for a continuous 54-second circuit over the woods and clearings southwest of Bjorli. Select **Forest fly-through** in the camera menu to restart the circuit from another view. Drag, zoom or use the movement keys for manual control.

Drag to orbit, right-drag to pan, scroll to zoom and use WASD, Q/E, Shift and the arrows to fly. H hides the controls. Use the camera menu for approach, ground, forest edge, interior, woodland, overhead and ridge views. The six altitude buttons use local ground height. Settings includes species, tint variation, height, density, lighting, LOD isolation, adaptation, quality and visibility. **Land cover** shows native WorldCover cells or the [Norwegian SR16 inventory](sr16.md). Choose the latter to inspect the stand under the pointer. Its overlay option keeps vegetation visible. The [vegetation studio](vegetation-studio.md) edits saved local plantings.

The viewer uses an independent 16 km square of graded Kartverket terrain, class colours, CC0 ground detail, mapped buildings and static summer lighting. Azimuth is independent of solar time. The full flight uses its own terrain meshes, imagery, aircraft, atmosphere and moving cloud shadows. A viewer frame rate describes that inspection scene only.

## Integration and data flow

The previous generic tree batches, grove cards, separate studio tree meshes, Bjorli and Molde raised canopies, field-edge scatter and matching material paths have been removed. The Molde cell bake, its JSON and unused twig and bark images were retired. The photographic surface, Kartverket data, individual mapped Molde trees and exclusion sources remain. Rauma's measured surface-height extract is retained as geographic data. The film no longer displaces the ground with it.

- [Flight](../src/app/game.js), the [Bjorli planner preview](../src/ui/planner/airfield-preview-scenery.js), [showcase](../src/showcase/showcase-vegetation.js), studio and viewer all create the [same layer](../src/scenery/vegetation/vegetation.js). The film uses its own east/south origin, samples refined terrain triangles and reapplies local runway, coast, structure and river tests. The airborne landing scene no longer scatters a second set of trees.
- The [data note](worldcover.md) covers the 14 native [ESA WorldCover 2021 v200](https://esa-worldcover.org/en/data-access) extracts, ten [OSM](https://www.openstreetmap.org/copyright) exclusion rasters, register checks, licensing and offline commands. See [attribution](../ATTRIBUTION.md#ridgewings-vegetation-land-cover). Source GeoTIFFs and OSM queries stay offline. The browser reads locally compressed rasters. The terrain frame uses metres east, up and south. Flight adds the departure elevation to local height for the treeline check.
- [Habitat](../src/scenery/vegetation/habitat.js) tests the actual packed coordinates. Roads, structures, airports, fields, water, bare rock, snow and ice override planting. Cover classes 10 and 20 allow woodland and scrub. Grass can also use class 30. The unknown class can use existing local land-use evidence. The existing [IGN orthophoto](https://www.data.gouv.fr/datasets/bd-ortho-r) sampler at Aubenasson supplies a live colour veto and a modest density cue. Esri aerial imagery remains a display layer. There is no new imagery-derived database.
- Height and slope come from the terrain. Placement thins over the last 245 m below a regional treeline. Bjorli uses 1,080 m MSL and Molde 735 m. The film interpolates inland. In Norway, [SR16](sr16.md) guides dominant tree group, height, stocking, crown width and harvest clearings. Individual stems, companion species, age and colour are summer approximations. Where observations are missing the renderer uses the regional habitat model.
- WorldCover, SR16, studio data and masks are confined to scenery. Thermal generation continues reading its original land classes. The renderer does no work inside JSBSim's fixed 1/120 s step and supplies no collision or aerodynamic inputs. Main-thread stalls can still delay an entire browser frame.

## Tree spacing around roads and buildings

The shared habitat generator retains 70–84% of automatic tree candidates
that pass the existing tests, with the most thinning in dense stands.
Inferred heights use 82–94% of the earlier estimate. Trees keep their
inventory heights in forest interiors. Crown widths follow the height
change and narrow another 12% after canopy compensation.

A staggered grid at 6 m spacing samples the site's exclusions and WorldCover
built pixels around each tree. Within 15 m of a blocked sample the woodland
opens up gradually. Inside 3.5 m the stem is omitted. Surviving edge trees
grade toward a 5–9 m height limit with narrower crowns. This approximates
the clearing around a feature. Thin or unmapped features can still have
overhang, and the same transition can affect other mapped exclusions such
as fields and waterways. The exact veto at each trunk remains in force.
The Bjorli garden layer uses its finer driveway and wall masks instead of
the surrounding grid.

Tree selection uses a fixed seed before cinematic regeneration. Shadows
and every level of detail share the result. Explicit plantings, forced
species previews and the separate ground stream retain their existing
settings. A habitat refresh discards the bounded probe cache.

Run `node --test tests/vegetation-spacing.test.mjs tests/vegetation-osm.test.mjs tests/vegetation-sr16.test.mjs tests/bjorli-cinematic-floor.test.mjs`
and `npm run build`. For visual comparison, run
`node scripts/bjorli10-views.mjs dist treesAfter cabins farm village` against
the new build and compare with the same poses on the previous build using
`node scripts/bjorli10-compare.mjs treesBefore treesAfter`.

Chrome WebGPU at 1280 × 800 with high trees and cinematic clouds matched
all nine Bjorli pairs. The reported visible count fell from 700 to 517 at
Cabins, 74,440 to 54,370 at Farm and 1,100 to 792 at Village. These are
whole-view counters. Dark patches in the underlying imagery can remain
visible through new gaps. A separate AS 33 Me chase view at Vågå used a
500 ft AGL start 1,590 m east and 760 m north of the origin. The road
and houses along the field were easier to distinguish. These static
checks did not measure continuous flight performance.

### Clearing light and woodland margins

The shared generator now varies the transition over groups of stems
using a 13 m noise scale. Some of the gaps contain low shrubs, placed
from the same candidates as the trees. Within 9 m of a blocked grid
sample, four additional mask checks 2.5 m from the stem keep the inner
verge clear between grid points. Mapped plantings retain their overrides.
The seed and coordinates are independent of camera position and tile order.

Dark crown prints in aerial photography can remain after a tree is removed.
The terrain shader estimates nearby turf from four filtered photo samples
about 8.5 m away. It favours darker, grass-coloured neighbours to avoid
copying pale roads into the verge. The lift applies before ground detail
and live shadows, fades with slope and distance, and skips dedicated
airfield photography. It uses the existing albedo texture. This is an
estimate based on colour and local contrast. It can soften other dark
features and leave some marks where a large patch lacks suitable neighbours.

Summer aerial and ground views of Bjorli informed the Norwegian palette.
Spruce has a cool dark green, pine a warmer olive green and birch a lighter
leaf green. Norwegian locations also take less of their leaf colour from
nearby photography so a dry meadow has less influence on adjacent trees.
These colours are visual estimates, without calibrated reflectance data.
Flights outside Norway keep their existing palette.

Run `node --test tests/vegetation-spacing.test.mjs tests/m3-visual-ground.test.mjs`
for the margin, colour and shader integration checks. Repeat the static
comparison above with the tree spacing build as the reference.

In the 1280 × 800 Chrome WebGPU Farm view at 14:00 with 38% cloud,
the grass beside the road at x = 738–1049, y = 537–597 had 5th, 50th
and 95th percentile luma of 62.8, 89.2 and 98.5 before the change and
88.3, 93.7 and 98.8 afterwards. These are weighted RGB values from the
PNG (0.2126 R + 0.7152 G + 0.0722 B on a 0–255 scale). The lighter
pixels changed little while the dark imprints faded. This sample describes
one verge. Cloud shadows, vehicle positions and vegetation can vary
between captures.

## Rendering choices

[Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) was considered for repeated geometry. [InstancedBufferGeometry](https://threejs.org/docs/pages/InstancedBufferGeometry.html) lets each instance store position, height, width, seed, species, shade, two terrain slopes, stand density and sample rank in 48 bytes in the placement cache. The GPU buffer adds a four-byte arrival time for a total of 52 bytes per instance. A transform matrix alone would use 64 bytes. [Batches](../src/scenery/vegetation/forest-batches.js) share templates and five shader materials across fixed-capacity pages. The active bank stays visible during an incremental rebuild of the other bank. Only the occupied ranges upload on a swap.

The design draws on [X-Plane's 3D tree guidance](https://developer.x-plane.com/article/building-custom-3-d-trees/), [SpeedTree LOD](https://docs.unity.com/en-us/speedtree-runtime-sdk/10/level-of-detail) and [GPU performance considerations](https://docs.unity.com/en-us/speedtree-runtime-sdk/10/gpu-performance). Clustered crossed cards increase overdraw and expose thin edges from above. Full octahedral interpolation could better reproduce asymmetric branches, with extra views, samples and atlas space. Four elevation views with two baked variations gave a compact two-sample path for small crowns. Depth is per projected plane. Large nearby trees retain real geometry. [Alpha-to-coverage](https://threejs.org/docs/pages/Material.html) needs MSAA, which is inconsistent across the compositors. The shader uses depth-writing cutouts, mipmaps and complementary dither during transitions.

| Level | Nominal High range | Representation |
| --- | --- | --- |
| 0 | Near camera through 104–182 m transition | Tapered stems, branch forks and folded leaf sprays. Three variants per kind. 656–1,056 triangles for trees and shrubs. Grass and heather fade out at 42–77 m. |
| 1 | Through 544–774 m transition | 92 triangles, trunk and irregular volumetric rings. Seeded changes in breadth and shoulder height complement two scales of filtered texture. |
| 2 | Through 3 km | Two triangles per stem. Interpolate a pair of baked projections from side to overhead. Reconstruct lighting from projected normals and occlusion. |
| 3 | 3 km to preset range | Same planted positions with falling density, broader silhouettes and reduced subpixel contrast. Fade out over the last 18% of the range. |
| 4 | Beyond geometry | Aerial detail and sun-dependent filtered crown relief on the terrain surface, with atmospheric haze. No separate elevated forest mesh. |

The first two transitions scale with field of view, framebuffer height, projected tree height and detail setting. Each seed offsets the transition inside its window. Growth and species affect height and crown proportions. The original [procedural geometry](../src/scenery/vegetation/species.js) covers Norway spruce, Scots pine, silver and mountain birch, mixed broadleaf, shrubs, heather and grass. [The atlas baker](../scripts/bake-vegetation.mjs) projects the generated meshes on the CPU. Rebuild with `node scripts/bake-vegetation.mjs` after changing those templates. The 768² crown atlas holds 64 padded frames, with normal, shading and coverage channels. The 256² spray texture holds needle and leaf masks.

[Lighting](../src/scenery/vegetation/foliage.js) combines sunlight, slope, cloud transmission, ambient light, lower-crown darkening, estimated stand occlusion, backlighting and scene fog. A soft contact and directional shadow is projected onto each local tangent plane and fades from 880 to 1,320 m. There is no mass tree shadow-map pass. These approximations can clip into uneven terrain, and stand occlusion does not trace light between individual branches. The [terrain relief texture](../src/scenery/vegetation/forest-relief.js) supplies distant crown-scale light variation and fine texture on the meshes.

### Matching the ground beneath a plant

The [colour sampler](../src/scenery/vegetation/ground-colour.js) reads the terrain's existing sRGB textures on the GPU. Each plant samples at its stem in local east and south metres. A fixed mip level per texture averages roughly 14 m across where resolution permits. The viewer shares its WorldCover base colour map and UV transform with the foliage. The diagnostic overlay and fine grass and soil detail stay on the ground. In flight the middle and outer aerial mosaics supply colour, with a smooth transition near their edges. The showcase and airfield preview use the four closest base imagery tiles and follow detail replacements.

The shader blends in linear light before applying illumination, cloud shadows and fog. It limits brightness and saturation, particularly for photographs with baked sunlight. It retains species and seed variation, leaves bark unchanged and gives the ground more influence as projected shadows fade. Missing coverage falls back to the species palette. Near a road or a clearing the averaged colour can contain some of the adjacent surface. This is a visual estimate of summer foliage. It makes no changes to placement, thermal classification or flight dynamics.

The [ESA WorldCover 2021 legend](https://esa-worldcover.s3.amazonaws.com/v200/2021/docs/WorldCover_PUM_V2.0.pdf#page=15) separates tree cover (10), shrubland (20) and grassland (30). Tree cover starts at 10% canopy coverage. The class alone cannot distinguish open from dense stands, identify species or provide a measured leaf colour. See the [SR16 guide](sr16.md) for the additional Norwegian inventory attributes.

## Streaming and telemetry

A keyed permutation of 4,096 jittered positions per 256 m tile gives nested density samples. Tile coordinates and rank determine the plant independently of camera, generation order and quality. The 39 m and 152 m density fields produce variable stands. A local 64 m grid supplies ground cover with a continuous 4.8 m field for tussocks and gaps. Padded frustum tests, nearest-first generation, per-plant compaction and delayed terrain revision checks keep most work off stationary frames. Old sectors are evicted and over-dense prefixes shrink. Page pools retain high-water allocations until disposal. Generation and compaction use cooperative soft budgets of 1.65 ms per adaptive update and 3.6 ms for fixed settings in straight flight. A single unit of work can overrun the budget.

| Preset | In-frustum cap | Nominal density | Density half-distance | Maximum range |
| --- | ---: | ---: | ---: | ---: |
| Low | 40,000 | 0.34 | 1,620 m | 5.1 km |
| Medium | 100,000 | 0.63 | 1,820 m | 7.6 km |
| High | 250,000 | 1.00 | 2,260 m | 10 km |
| Ultra | 410,000 | 1.36 | 2,730 m | 10 km |

The retained fraction follows density divided by one plus the cubed ratio of distance to half-distance, capped by available samples. Adaptive uses a 1,510 m half-distance, revisits the last 120 frames, reduces density and detail below 29 FPS and restores them above 54 FPS. The flight starts from High and the film from Medium. The adaptive factor now changes by at most 0.065 per second down and 0.035 per second up. Changes to density and detail take effect gradually while the renderer refreshes nearby instances.

Generated counts include all accepted plant positions in the current plan, including ground cover. Submitted counts tree and shrub instances, including overlapping levels and a padded view. In view counts unique trees and shrubs within the last frustum and density tests before terrain occlusion, alpha discard or distance fade. Ground cover and shadow instances have separate counters. Vegetation triangles and batches include those passes. The viewer's Draws, Triangles and GPU timer cover the rendered scene. Timer queries require browser support. Estimated memory includes tile data, WorldCover, SR16, template buffers, instance pools and the two atlas sizes with mipmaps. It excludes browser, driver, duplicate GPU allocations, shared terrain textures and most map indexes. A frame callback is independent of actual display presentation.

## Keeping the forest in view

The [renderer](../src/scenery/vegetation/vegetation.js) keeps local tree samples on every side of the camera. The radius ranges from 1,280 m on Low to 3,328 m on Ultra, limited by available terrain and the number of samples. High and its Adaptive variant use 3,200 m. Work behind the camera has a distance penalty of 1,800 m, giving the foreground priority. The same cached positions, placement vetoes and SR16 groups travel into the view as the camera turns. Hidden tiles can complete their initial fade off camera. The longer regional range still follows the view.

When a corner of the view is about to leave the last completed draw set, a temporary set fills the exposed area. It uses the same level selection and excludes stems inside the existing padded frustum. Both sets share geometry templates and the submission limit. The temporary pages upload only added rows and disappear when the next complete set takes over. The `turnInstances` counter measures these supplemental trees. The in-view counter still describes the last complete view. It can lag the camera during motion.

On a terrain update the renderer checks visible plant bases within 850 m against the new surface. Where the tile centre moved more than 1.5 m vertically, it also samples the new heights while packing the old stand until its replacement is ready. Beyond the contact area, small height adjustments to an already complete stand have a 2,400 m scheduling penalty so approaching gaps are filled earlier. These priorities change work order only. Drawing remains nearest first.

The main work allowance rises to 4 ms in Adaptive and 4.2 ms with a fixed preset during rapid rotation. Filling the new edge can take up to another 5 ms per update, with the time slice scaled to frame duration. This trades memory and short CPU bursts for earlier coverage. An abrupt camera cut outside the local cache, newly available terrain or an immediate turn at startup can still expose ungenerated areas.

In the [foliage shader](../src/scenery/vegetation/foliage.js), each tree's projected midpoint anchors the fade pattern. Perspective-correct interpolation and the reciprocal clip-space w give adjacent detail levels the same reference on each camera ray. The [near meshes](../src/scenery/vegetation/species.js) keep solid limbs at exposed forks and use two triangles for small twigs within leaf sprays. Upper pine bark has a muted copper tint that varies by stem. Pointed grass blades use one triangle each. A grass tuft costs 15 triangles and a heather plant 104. Changes to the generated mesh templates require rebuilding the crown atlas.

See the [turn and performance comparisons](vegetation-evaluation.md) for the effect on the simulator. Run `node --test tests/*vegetation*.test.mjs` to check cache handover, duplicate stems, incremental uploads, model geometry, inventory and terrain contact.

## Earlier motion and detail measurements on 14 December 2026

See the [follow-up evaluation](vegetation-evaluation.md) for repeated flights, delayed coverage after a turn, shimmer and GPU cost by preset. The buffer-swap measurements below isolate a single frame and can miss a slope that fills in after the camera stops.

[The renderer](../src/scenery/vegetation/vegetation.js) measures the change in the camera's forward vector and roll each frame. It expands just the leading sides of the view for a turn and uses a larger margin for generation. A separate exact frustum measures visibility. During straight flight, if travel since the last packed view exceeds 17 m near the ground or 26 m higher up, an active pack can finish ahead of new generation. A sustained turn keeps a share of the time for loading the approaching terrain.

- The compacting pass rejects whole tiles outside the padded view, skips repeated plane checks for tiles fully inside and stops reading a sorted sample list once even its nearest possible point is below the density threshold. It bypasses tile bounds until the surface revision matches. Larger ground-cover margins reduce replans close to the grass.
- The [detail windows](../src/scenery/vegetation/forest-detail.js) use the same per-stem seed in JavaScript and GLSL. Compaction includes only the representations needed across the dissolve plus 30–44 m of motion reserve. Invisible instances leave the vertex shader before bending branches. Adjacent levels share crown positions and use complementary screen-door coverage. The two far levels use the same width curve through 3 km.
- A newly streamed tile first gets a timestamp when its batch is published. The [shader](../src/scenery/vegetation/foliage.js) reveals its plants over 0.30–0.48 seconds with seed-dependent delays, using the same timing for their shadows. Subsequent packs carry this time forward. Editing explicit studio trees remains immediate. The fade handles late data. It cannot restore missing terrain or predict an instantaneous camera cut.
- Middle-distance stems and crowns face outward so the renderer can cull their backs. Fine crown contrast falls as the projected crown shrinks. Near pine bark warms higher up the trunk and birch bark carries darker markings. Distant views account for height relative to crown width when blending atlas angles and limit mip depth to avoid adjacent silhouettes bleeding into each other. The SR16 rasters, placement seeds, ground tint source and physics have not changed.

### Motion measurements

Use Node 22 and run `node --test tests/vegetation-motion.test.mjs tests/vegetation-lod.test.mjs tests/vegetation-batches.test.mjs tests/viewer-vegetation.test.mjs`. These checks cover turn direction, visibility counts, camera loop continuity, overlapping detail coverage, shadow timing, re-packing and terrain refresh. Run `npm run dev` for the interactive circuit and `npm run build` for bundling.

The browser comparison used Chrome 158 on Apple M5, ANGLE Metal, 1,280 × 720 at device pixel ratio 1, the High viewer preset and the SR16 working tree at `46273c95`. Both paths used 405 samples. With t equal to frame number divided by 45, the camera travelled from local (−355, 845) at (−36, −21) metres per simulated second. The 28 m AGL pass looked 35 m down at 400 m distance with a heading of −2.12 radians from south towards east. The 100 m pass looked 105 m down and added 1.64 × (1 − cos(π × min(t/7, 1))) radians to the same heading.

For each buffer swap, render the old and new sets at the same pose and time, retaining the original publication time of each set. Count pixels where the summed absolute RGB change exceeds 30 on 8-bit channels. This isolates abrupt swaps from camera motion and the intended continuous fades. The extra renders and GPU readbacks invalidate timing for these runs. Test timings separately during a normal flight. The local pre-change archive, comparison harness, hashes and raw readings are in ignored `tmp/forest-run/motion/`.

| Path | Swaps, before → after | Changed pixels, total | Worst swap | Median in view | Median triangles | Median estimated MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 m turn | 38 → 36 | 211,538 → 0 | 19,777 → 0 | 172,472 → 159,112 | 3,995,404 → 3,746,276 | 59.8 → 67.2 |
| 28 m pass | 34 → 33 | 289 → 2 | 137 → 2 | 174,841 → 174,808 | 4,930,756 → 4,590,272 | 58.2 → 62.0 |

The first revision helped the screen edges but made the low pass worse. Prioritising every overdue pack then delayed distant coverage during the turn. Keeping generation active in turns restored the end-of-pass count from 132,154 to 174,641, compared with 182,075 before these changes. Wider margins and the extra GPU value cost memory. Median vegetation batch counts changed from 47 to 52 in the turn and 90 to 97 on the low pass. The chosen version retains the preset limits. A distant patch can still fill in gradually after a turn. These two paths were used for tuning, so the measurements describe those conditions. Changes below threshold, shimmer between frames, sudden viewpoint jumps and very slow machines need separate inspection.

### Moving flight with SR16

The [Bjorli AS 33 auto flight](http://127.0.0.1:4173/?location=bjorli&aircraft=as33&perf=1&flighttest=1&autotest=1) used Adaptive, real scenery streaming and the same browser and resolution. The independent measurement started after 12 seconds of simulation. It recorded animation frame intervals and available GPU samples for 60 seconds, and sampled vegetation counters once per second. The previous and selected local file manifests start with SHA-256 `2bb0ac7ae37e` and `70c6d60ea3c7`. A separate trial overlapped other GPU work and is excluded.

| Metric | Before | Selected |
| --- | ---: | ---: |
| Frames in 60 s | 2,283 | 2,941 |
| Average FPS | 38.0 | 49.0 |
| Median scene GPU time | 26.34 ms | 22.52 ms |
| 95th percentile frame interval | 33.4 ms | 33.4 ms |
| Intervals over 50 ms | 10 | 10 |
| Median in view | 95,084 | 95,446 |
| Median submissions | 128,156 | 126,512 |
| Median vegetation triangles | 2,903,226 | 2,767,764 |
| Median vegetation batches | 37 | 39 |
| Median estimated vegetation memory | 44.2 MiB | 46.8 MiB |

The wider regression command below passed 299 tests and the production build succeeded. These are whole-scene runs. Input, imagery timing, the adaptive response and final camera position can vary. Higher average speed did not remove the slowest frames. At the start and end of the selected run the ground probe found 5,728 and 35,597 distinct nearby positions. None had missing terrain, exposed roots or a runway intersection. Maximum base discrepancies were 1 mm and 5 mm. The existing WebGL sampler warnings at startup and the built-in benchmark's asset dependency described below remain.

## Evaluation on 13 December 2026

The baseline was the existing working tree at `46273c95d7a98345d2531d0da80cb9cbf281d72f` on `features-LX9070`, including local aircraft and scenery edits. The saved source archive had SHA-256 `6ad6da7f55ac56dd2569d6d4aed7dd282380efa1be5098b096ae31efb4156245`. The selected file manifest had SHA-256 `cb501e2c5be47ccf6d1f9f7490d1d1c945f91ebfbaa27591c56450274b5ae657`. The local archive, hashes, retired files, browser probes, raw measurements and PNGs are in ignored `tmp/forest-run/`. Reference and result captures are local evaluation material.

Node 22.23.5, Three r185, Vite 8.2.2 and Chrome 158.0.8127.109 ran on Apple M5 through ANGLE Metal. Fixed captures used the [Bjorli AS 33 inspection](http://127.0.0.1:4173/?location=bjorli&aircraft=as33&airfieldinspect=1&view=woodland&perf=1), 1,280 × 720, DPR 1, 55° vertical field of view, the same default weather and 14:00 sun. The local harness froze the environment animation time at zero and disabled dynamic cloud resolution for both versions. It hid the controls after loading. The two fit cases were Woodland canopy and Forest edge. Approach was kept for the selected version. The logged eye, look direction and sun vector agreed exactly in each pair. The sun direction was (−0.12608, 0.77516, 0.61906). Different load times and live traffic prevent a pixel-identical background.

| Camera with local XYZ in metres | Old canopy patches | New in view | New submissions | Scene draws before → after | Scene triangles before → after | P95 frame ms before → after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Woodland (−150, 124.31, 355) | 80 | 105,536 | 150,352 | 212 → 225 | 1,787,584 → 5,793,796 | 16.8 → 16.7 |
| Forest edge (188.82, 1.34, 283.73) | 80 | 100,925 | 145,606 | 220 → 228 | 1,866,312 → 4,933,986 | 16.7 → 16.7 |
| Approach (−553.88, 57.34, −347.76) | 78 | 91,880 | 121,403 | 639 → 648 | 5,258,520 → 9,772,362 | 16.7 → 16.7 |

Each baseline also drew 800 grove cards. Each pair reached the 60 Hz callback ceiling over the final 120-frame window. Single whole-frame GPU readings were 12.46 → 12.61 ms, 14.29 → 14.62 ms and 14.72 → 22.51 ms. The approach is more expensive. Instantaneous GPU readings have no confidence interval and do not isolate vegetation. The raised lips at the woodland road and approach threshold disappeared. Individual crowns now follow the slopes and trunks are visible at the edge. The held-out threshold and runway remained visually clear. The approach has a conspicuously straight clearance boundary. Fine dither and faceting remain visible near some transitions.

### Viewer at 100 m AGL

The [fixed viewer pose](http://127.0.0.1:4173/vegetation.html?view=100&quality=high&dpr=1) used 1,280 × 720, a 55° field of view, 15:00 solar time, bearing 229° and default controls. The camera was at (−355, 119.74, 845), looking towards (−602, 28.28, 694). The four settings were selected in ascending order in one session. Each observation covered about 3.8 s after streaming settled. The GPU medians use 14 periodic readings per setting. Pools can include allocations from the earlier settings. The subsequent runway alignment correction uses the mapped strip heading and origin in the viewer.

| Quality | Generated | Submitted | In view | Vegetation draws | Vegetation triangles | P95 frame ms | Median scene GPU ms | Estimated MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 89,931 | 48,483 | 38,322 | 21 | 767,236 | 16.7 | 7.52 | 26.8 |
| Medium | 190,395 | 114,976 | 89,919 | 33 | 2,613,680 | 16.8 | 11.16 | 38.1 |
| High | 373,627 | 253,151 | 201,076 | 60 | 6,546,538 | 16.7 | 12.65 | 62.4 |
| Ultra | 537,085 | 405,551 | 334,068 | 80 | 9,094,016 | 16.8 | 19.97 | 84.0 |

An earlier fit used 1,510 m for all presets. High then counted 109,482 trees in view at 12.11 ms median scene GPU time. Increasing retention improved regional coverage. Staggering transitions and adding filtered normal detail reduced simultaneous stippling and smooth polygonal patches. The final High submissions were split 3,296 / 28,746 / 151,013 / 70,096. There were 62,196 additional shadow instances. All four recorded about 60 callbacks per second. Ultra exceeded a 16.7 ms GPU budget, so a 60 Hz presentation rate cannot be inferred. The requested visible counts are experimental ceilings and none of the four was reached at that pose.

### Active flight

A separate [flight trace](http://127.0.0.1:4173/?location=bjorli&aircraft=as33&perf=1&flighttest=1&autotest=1) followed the moving AS 33 in chase view from 12 to 72 simulator seconds at 1,280 × 720, Adaptive. Sample requestAnimationFrame intervals for 60 seconds and take a copy of the current counters once per second. The plane moved about 2 km horizontally. All 60 position samples were running. The initial trial averaged 34.2 FPS. The run before the contact refresh correction had 2,161 frame intervals, 36.0 FPS, 33.4 ms P95, 18 frames over 50 ms and 29.55 ms median scene GPU time from 121 readings. Median vegetation work was 1.8 ms and P95 was 2.0 ms. The fixed timestep accumulated 60.23 simulator seconds across the interval including capture overhead.

Median counts were 230,633 generated, 155,804 submitted, 115,636 in view, 42 vegetation batches and 3,778,764 vegetation triangles. Estimated storage ranged from 40.7 to 49.9 MiB and ended at 48.9 MiB. An earlier 105-second leg showed allocations rising and then declining. These short runs cannot establish long-session stability or performance on other hardware.

The built-in benchmark requires 6/6 Bjorli detail loads. The existing missing `/models/eurofox-2k/eurofox-parked.glb` leaves it preparing at 5/6 even though JSBSim runs. The trace above is an independent browser measurement. A diagnostic startup run recorded the same 22 sampler warnings with and without trees. Those programs included standard materials and water, shared the directional shadow sampler and did not include forest uniforms. Their cause remains unresolved.

### Geographic checks and integration boundaries

[WorldCover verification](worldcover.md) covers all 12 departures. It includes the original class hashes, runway and lake control points, hemisphere and tile seams and an isolated flat-terrain mask test with 829,723 accepted tree and shrub positions. The existing Bjorli verification covered 2,566 buildings, 8,439 road or aeroway segments and 413 land-use polygons. The ground-cover regression also samples both runway edges and its centreline every 5 m. These tests establish consistency with the selected datasets. Unmapped features, land changes after 2021, mixed native cells and narrow features outside the supplemental masks remain possible.

The viewer mesh test samples all 557,568 triangles of a synthetic irregular surface with a 0.01 mm tolerance. Cinematic checks compare against ray intersections on the refined mesh, exercise exclusions around Bjorli and Åndalsnes, verify the fjord mask orientation and test the animated shade receiver. The action showcase was also inspected in Chrome across chapter changes. An earlier moving shot reported 40,598 generated, 23,664 submitted and 16,325 in view. Film figures depend on the chapter and time spent streaming.

Before the final contact fix, the Bjorli flight's start and end checks read 11,559 and 35,199 unique submitted positions within 750 m of the camera. None had missing terrain or intersected the runway rectangle. Compared with the simulator's finest active triangle sampler, P95 absolute base-height differences were 5.1 mm and 3.4 mm. The maxima were 0.602 m and 0.005 m. A streamed ring can change after a bank was submitted. Mesh stems extend below their origin to hide small differences. Abrupt changes of camera, graphics quality or terrain can temporarily reveal incomplete stands. Unfiltered raycasts against all superimposed rings are invalid because the shader clips holes in the coarser meshes.

Molde initially failed to link its terrain material at the WebGL2 minimum of 16 fragment samplers. Its regional and nine detailed coast masks already consumed ten. The terrain shader now uses the procedural height-gradient branch there, without binding an extra crown texture. Tree shaders still share the crown texture. The first change to the selected runtime manifest was this conditional in `terrain-surface-detail.js`. The updated manifest digest is `a739e57e14b43f2392aa6a6b3a9eb3f2bea646aad826a5b69279f65d3a00abf5`. The coast test exercises the shader hook with and without the mask. A subsequent normal Molde flight loaded the live aerial layers and reached 42,036 in view without the link error.

The ordinary Vågå flight reported 45,756 in view after 9 s. A Bjorli-specific benchmark path assumes a status object on vector scenery and throws at Vågå. The normal launch path was tested separately. Bjorli, Molde, Vågå, Frya and Starmoen reached active flight with live imagery in these checks. Oppdal, Schänis, Sisteron and Omarama submitted vegetation during loading. Shorter tests at Voss, Wasserkuppe and Aubenasson substituted a uniform aerial tile to exercise the flight, geographic inputs and shader compilation while network imagery was pending. These are loading and integration checks. They do not validate visual coverage across all twelve destinations.

### Ground contact during streaming

A separate low pass sampled the finest active terrain ring at 8, 15, 22 and 29 simulator seconds. The harness replaced only the incoming aerial colour tile with a constant texture to isolate terrain streaming from imagery request times. Bjorli elevation, grading, mesh generation, foliage and flight dynamics were unchanged. This check measures contact, independently of the live-imagery frame timings.

The initial pass found transient differences up to 4.03 m within 750 m horizontally of the camera. A delayed tile revision could leave visible geometry on the old surface, including 1,098 plant samples whose nominal stem extension was too short to bridge the gap. The renderer now updates the visible bank within 850 m immediately on terrain changes, refreshes the corresponding shadows and catches a terrain swap during compaction. Distant and habitat work stays incremental. The immediate pass has CPU cost outside the generation time slice. A regression changes terrain height twice, including during compaction.

On the repeat pass the largest absolute difference across 49,152 plant samples in four snapshots was 0.004997 m. None of the nominal roots was above the surface. For 64 additional ray intersections against the selected terrain rings the largest difference was 0.000841 m. The trajectories and streaming schedules vary slightly between runs. Samples can include the same stem on several frames. The check cannot establish contact at every point in the world, particularly beyond 850 m. The final runtime manifest digest after the changes to the two batch and streaming modules is `12dede9e119d637c30e5c12ff8df3d607457c2bad8a0bc1070a96779697669b2`.

### Final timed pass with live aerial imagery

After the contact change, a repeat of the 60-second Adaptive AS 33 trace recorded 1,957 frame intervals, **32.6 FPS** average, 33.3 ms median frame interval, 49.9 ms P95, 31 intervals above 50 ms and 30.06 ms median scene GPU time across 113 readings. All 60 snapshots were in active flight. The aircraft advanced approximately 1.97 km horizontally. The frame rate varied between passes. The 60 FPS active-flight goal remains unmet on this machine.

Median counts were 214,677 generated plants, 145,570 tree and shrub submissions, 109,200 trees and shrubs in view, 41 vegetation batches and 3,722,874 vegetation triangles. The one-second samples of vegetation CPU time had a median of 1.9 ms, P95 of 2.3 ms and maximum of 10.8 ms. Regrounding the visible pages trades some frame-time consistency for immediate contact. Estimated storage ranged from 40.0 to 48.8 MiB and ended at 47.9 MiB.

The live start and end snapshots checked 12,582 and 31,222 positions respectively. Both had zero missing terrain, zero runway incursions and zero nominal roots clear of the ground. The maximum absolute base-height differences were 1.0 mm and 5.0 mm. These observations and the controlled contact run are separate checks. The static comparison and viewer table above were collected before the moving-terrain correction. Their shading and geometry choices remain unchanged.

## Ground colour check on 14 December 2026

In Chrome at 1,280 × 720, compare the High viewer with foliage visible and hidden under identical lighting. Divide the top 680 rows into 40 × 40 pixel blocks. On the original frames select pixels where the ground has green above 33 and below 120, exceeds red by more than 3 and blue by more than 5, and at least one channel changes by more than 6 with vegetation enabled. Retain blocks where these pixels exceed 58% of the area. For each retained block compare the mean RGB values of the full scene and the ground, then average the absolute channel differences across blocks. This measures the visual transition to the ground in these views. It includes shadows and does not measure botanical accuracy.

| Bjorli view | Blocks | Original gap (0–255) | Matched gap (0–255) |
|---|---:|---:|---:|
| 100 m | 394 | 6.67 | 5.02 |
| 300 m | 261 | 14.24 | 6.00 |
| 1,000 m | 257 | 14.38 | 3.99 |
| Overhead | 263 | 8.47 | 7.87 |
| Simulator woodland | 213 | 12.88 | 6.85 |
| Simulator approach | 69 | 12.02 | 6.10 |

The hidden-vegetation viewer frames were identical in both passes. The simulator comparison used the two inspection cameras with fixed lighting. After the photos loaded, the test toggled the colour grids between zero coverage and their mapped bounds within one session. This kept the same imagery and plant positions on both sides. Two consecutive ground-only captures differed by 0.00 in woodland and 0.02 on approach using the same metric.

Also checked the action film and a moving AS 33 flight with aerial imagery. The 60-second flight trace averaged 36.0 FPS with 115,431 trees and shrubs in view at the median. Frame times vary with streaming and the view. The automated descent finishes among the trees in both versions. Both contact samples had zero missing heights, exposed roots or runway incursions. The pre-existing startup sampler warnings and built-in benchmark loading issue described above persist.

The 234 affected tests passed, including `node --test tests/vegetation-colour.test.mjs`, along with `npm run build`. The new tests exercise texture orientation, mip selection, replacement and clearing, and separation from the shadow pass.

## Reproduction and checks

Use Node 22.12 or later on the Node 22 line. The geography generators and query extents are documented separately. The following checks read the packaged assets without contacting external data providers.

```sh
node scripts/verify-bjorli-exclusions.mjs
node --experimental-strip-types --test tests/vegetation*.test.mjs tests/viewer-vegetation.test.mjs tests/worldcover.test.mjs tests/bjorli*.test.mjs tests/terrain-*.test.mjs tests/molde-*.test.mjs tests/showcase-*.test.mjs tests/landing*.test.mjs tests/*weather*.test.mjs tests/flight-performance.test.mjs tests/*frame-benchmark.test.mjs tests/full-flight-benchmark.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs tests/swiss-scenery.test.mjs tests/ls8-*.test.mjs
npm run typecheck:water
npm run test:water
npm run build
```

Before adding SR16, 285 targeted tests and 38 water tests passed. See the [SR16 verification](sr16.md#verification) for the newer flight and build. The water type check and production build passed. The build emits large-chunk and plugin timing warnings. The production output includes the viewer, both generated foliage atlases, 14 WorldCover binaries and ten OSM masks.

For an interactive check, let the viewer report Ready, switch among altitudes, orbit through vertical, try low solar angles and compare the land-cover overlay with **LOD** on and off. The canvas exposes the full snapshot as `document.querySelector('#forest').dataset.stats`. In the simulator, use `?perf=1` with a location and aircraft. Read `document.querySelector('#game').dataset.vegetationStats` for the last completed compaction. Use a separate frame timer for moving-flight measurements. The counters alone cannot test shimmer or prove zero occluded trees.

## Shared flight vegetation and ground detail

Flight and arrival scenery enable the full mesh and grass path. The detailed
shader uses the existing fir photographs, three-channel leaf masks and sedge
alpha. Coarse and fine twig relief apply to solid branch clusters. Sprays,
bark and clusters select their own texture reads with explicit gradients.
Asymmetric side branches, independently rotated whorls, twisted sedge fans
and the crown atlas share a stable per-plant seed. Clump width varies with
the local tuft noise. Colour varies with canopy closure and direct light.

Each airport keeps its original species distribution, tree line, exclusions
and inventory. The Bjorli yard map and valley colour correction stay local.
The second ground stream fades from 14 to 38 m. The taller layer starts
thinning at 46 m and disappears by 168 m. Those values are visual tuning
in world metres. The planner, studio and showcase keep their own presets.
The shared mesh renderer covers simulated flight sites. Site-specific
building, water, verge and airport dressing still depends on local assets.

See [ground scan sources and fallback](bjorli-ktx2.md) and
[Bjorli flight checks](bjorli-10km-validation.md). Run
`node --test tests/bjorli-flora.test.mjs tests/bjorli-forest.test.mjs tests/m3-visual-ground.test.mjs tests/babylon-scenery-textures.test.mjs`.
