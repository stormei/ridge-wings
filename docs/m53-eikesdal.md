# M53 · Eikesdal daylight study

The supplied Explorer image sets a visual target for the Bjorli region. Open **Eikesdal · valley** in Terrain Explorer, or use the following path on the Vite server.

`/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&foundation=1&sceneryreview=explorer&cloudMode=conditions&viewpoint=eikesdalValley&scenery53=1`

The preset reproduces 62.4378° N, 8.3040° E, 187 m AGL and heading 303°. Pitch is estimated at −10°. The original image does not specify sun time, lens settings or weather seed. The existing high Eikesdal viewpoint remains available. The study is opt-in. Remove `&scenery53=1` to compare the previous rendering at the same position.

## Scope

Flight and Explorer share the Bjorli shader profile. The response follows sun direction, canopy exposure, rock coverage and atmospheric path length. There are no location-specific shading masks.

- Sheltered foliage receives less light and exposed tips receive warmer direct light. Tree placement, species, draw distances and model assets stay fixed.
- Filtered rock scans contribute more on exposed slopes where overhead imagery stretches. This adds contrast to fracture lines without adding geometry.
- A shallow daylight veil uses the existing valley path estimate. The sky transitions into deeper blue at a lower angle. This is an optical approximation, with no additional humidity or mist simulation.
- The lake mirror returns more light where distant ripples are unresolved. It retains the existing reflection resolution.
- Sun-facing cloud folds receive warmer light. The density shader, parcel simulation and shadow field are unchanged. Weather profile mode in the reference does not test soaring cues. Use Soaring weather for that purpose.

## Verification

Run `node --test tests/m53-*.test.mjs tests/m{49,50,51,52}-*.test.mjs tests/terrain-explorer.test.mjs tests/m35-*.test.mjs tests/thermal-*.test.mjs` in a shell with brace expansion. Run `npm run build -- --outDir tmp/m53/build` for the production bundle. The shader test compares density source and texture calls in four cloud tiers, including reflections. It cannot establish GPU timing.

The focused suite passed 257 tests. Both frozen benchmark files matched their prior hashes. Local Chrome 159 WebGPU on Apple M5 rendered the Weather profile in Explorer at 1672 × 942 with the default atmosphere setting. The temporary Vite capture harness pinned the cloud clock to 30 seconds. Each sample covers 179 animation frame intervals after settling, with a separate browser per run.

| View | Median, all runs | Control p95 | Preview p95 | Repeat control p95 |
| --- | ---: | ---: | ---: | ---: |
| Eikesdal 14:00 | 16.7 ms | 16.7 ms | 33.4 ms | 16.8 ms |
| Eikesdal 17:00 | 16.7 ms | 16.8 ms | 33.4 ms | 16.7 ms |
| Romsdalen 15:00 | 16.7 ms | 16.7 ms | 33.4 ms | 16.8 ms |

These are short presentation timing checks. GPU pass cost and sustained flight performance are unverified. Keep the preview off by default until frame pacing is resolved. The reference still shows sharper cliff faces, more varied forest structure, stronger reflected sky and localized mist. No new waterfalls or terrain geometry were added.

## Green ledges and forest variation

The M53 preview now includes low scrub relief and crown variation. Add `&ledgeVegetation=0` alongside `&scenery53=1` to isolate the previous valley lighting. The default profile and the frozen benchmarks stay unchanged.

The ground shader estimates green and olive cover from local albedo on inclined natural surfaces. It reuses the canopy height channel, oblique stone pattern and filtered grit to shape the shading normal. Coverage fades on steep walls, in fissures and as the projected pattern becomes too small. This simulates relief without changing the cliff silhouette or collision surface. The mask estimates vegetation from colour and slope and can misclassify tinted rock.

The forest shader varies width from species and a stable stem seed across mesh, atlas and shadow rendering. Stand colour varies over patches of roughly 55–95 metres. Crown tint preserves the distinction between spruce, pine, birch and other leafy species as the aerial photograph takes over. No source species, heights, placement, density, streaming or thermal inputs change.

The vegetation review covered Eikesdal at 14:00 and 17:00 and Romsdalen at 15:00 in Chrome WebGPU at 1672 × 942. These were Explorer captures before a final lower bound on dark leaf lighting. All three short runs recorded 33.3 ms median frame intervals with another simulator tab open. They do not isolate the cost of the vegetation change. The right foreground slope still has smoother patches than the reference. The focused suite including the new ground shader checks covers 258 tests.

## Streamed 3D shrubs and heather

The regional Bjorli vegetation layer now uses the same rock plants in Explorer and flight. The new meshes work independently of the more expensive valley lighting preview. Use the following path for the close inspection site.

`/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&foundation=1&sceneryreview=explorer&cloudMode=conditions&viewpoint=eikesdalHeath`

**Eikesdal · heath** starts at 6 m AGL about 94 m from the valley viewpoint. It permits scrolling down to 3 m AGL. Other viewpoints retain the 30 m lower limit. Append `&scenery53=0` for the previous vegetation and lighting. The explicit `&scenery53=1` preview also enables the earlier experimental lighting.

- The habitat uses squared terrain grade between 0.13 and 1.65, seeded patch variation and WorldCover evidence. Heather can occupy sparse stone and moss cells in the existing near-ground stream. There is no full-size tree placement on bare rock. Some unmeasured woodland and scrub sites carry low shrubs instead of tall trees. Inventory records, authored plants, runway, settlement, road and water exclusions still take precedence. These are visual estimates, without a survey of individual plants.
- Each nearby shrub has seven forked stems with leaf sprays, using 98 triangles. Three lobes use 30 triangles at middle distance before the existing crown atlas takes over. A 24-triangle heather clump has six main shoots and six shorter lateral sprays. A solid-centre experiment showed faceted blocks in close views and was discarded. Three seeded variants share the existing material and instancing pages. Terrain gradients anchor the roots. Heather fades over 42–77 m in standard and 58–104 m in cinematic. It is intentionally below visible range in the original 187 m AGL shot.
- The vegetation settings, tile ordering, sample grids, rendering passes, texture bindings, thermal inputs and aircraft are unchanged. Counters for submitted shrubs and heather are in the canvas vegetation statistics. Submitted counts include the padded view and are not visible-pixel counts.
- Run `node --test tests/m53-*.test.mjs tests/m35-*.test.mjs tests/*veget*.test.mjs tests/terrain-explorer.test.mjs` and `npm run build -- --outDir tmp/rockplants/build`. The focused checks exercise incremental generation, exclusion masks, steep slopes, mesh attributes and triangle counts. Local captures, timing scripts and reports are ignored.

### Close slope replay

Chrome 159 on Apple M5, WebGPU, 1440 × 900, standard atmosphere, Weather profile, pinned cloud clock. The test moved the view 46 m west over 209 frame intervals near the heath site, heading 320°, pitch −24°, with 6 m initial AGL in Explorer and 22 m in the AS 33 Me cockpit. The cockpit replay drives the camera directly. The instrument display can show POSITION LOST during this fixture. The simulator was also open in the desktop browser, so the following short presentation intervals are not isolated GPU measurements.

| Camera | Previous median / p95 | Updated median / p95 | Previous / updated vegetation triangles |
| --- | --- | --- | --- |
| Explorer | 33.3 / 50.0 ms | 33.3 / 50.0 ms | 231,078 / 225,313 |
| Cockpit | 50.0 / 66.7 ms | 49.9 / 66.7 ms | 101,660 / 110,402 |

Triangle counts are snapshots of the streaming banks. Their contents vary with tile readiness. In particular, the additional close cover can raise geometry cost even with smaller meshes. The sequential comparisons did not show a median or p95 loss at this site. A preliminary run beside the steeper valley face varied between 16.7 and 33.3 ms median in Explorer. Long-flight performance and a region-wide frame-time guarantee remain unverified. The supplied Eikesdal image informed the vegetation shapes and grouping. No new external art was imported.
