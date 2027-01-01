# Visual regression protocol

Use the [versioned scenario manifest](visual-scenarios.json) for a baseline and candidate from the same experiment. A change to a view, input dataset or weather profile requires a new version and a fresh pair of captures. Existing [M0 imagery](../next-generation-scenery/visual-baseline.md) provides historical context. Its static wind and camera heights differ from this suite.

## Resolve the scene

Merge each row over `defaults`, then resolve its weather over the named parent if present. Coordinates are metres east and south of ENLB (62.235° N, 8.245278° E), with absolute simulator MSL altitude. A positive pitch looks up. Heading increases clockwise from north. Use zero roll and the AS 33 Me landscape camera. The aircraft follows the eye with the exact offset and orientation in [reviewPose](../../src/ui/scenery-review/presets.js). This is visual replay with synthetic aircraft poses. It cannot validate collision clearance, lift or handling.

Run `node scripts/rendering-reference.mjs` from the repository root on Node 22.12+ on the 22 line. The [capture tool](../../scripts/rendering-reference.mjs) checks preset origins and resolves the 19 unique rows, including four planned views. Each output line gives the desired conditions and a 14-number pose for aircraft and eye, each with XYZ and quaternion XYZW. A zero terrain datum plus absolute altitude keeps the camera fixed across terrain changes. Planned views cannot be captured until verified and promoted.

| Scenario IDs | Inspect | Current support |
| --- | --- | --- |
| bjorli-airfield, farmland | Runway width, grass edge, track wear, field scale and farm clearances | Replay stills and separate runway pass |
| bjorli-rauma | Bank relief, gravel separation, channel continuity and tree grounding in the ENLB square | Fixed view plus separate river pass |
| low-ridge, trollveggen, exposed-rock | Ridge parallax, cliff continuity, near-vertical texture stretch and scree | Stills, separate alpine pass. Low ridge motion awaits clearance checks |
| eikesdalen, andalsnes | Eikesdalen lake margin, Åndalsnes valley mouth and settlement placement | Regional stills, verify loaded terrain and mapped coverage |
| molde-approach, moldefjord, romsdalsfjord | Molde approach from ENML, fjord coastlines, water depth cues and distant ridges | Two fjord presets. ENML view is proposed, confirm city visibility independently |
| dense-forest | Crown scale, understory, repeated silhouettes and contact shade | Still, canopy and near-ground meadow passes |
| clear-high, mountain-haze | Valley layering, horizon falloff and distant tile continuity | Still with weather override |
| sunrise, sunset | Low sun, shadow direction, exposure and ridge occlusion | 04:00 and 23:00 CEST are near-horizon solar samples. Mountains may hide the disk |
| cloud-base, cloud-edge, in-cloud | Base softness, extinction, internal contrast, entry continuity | Planned volume fixtures, blocked pending renderer verification |

Remote camera altitudes use fixed datums. A fjord view cannot certify a town model. Before approving a regional image check coordinates, feature placement and data provenance against [regional coverage](../m14-validation.md). If a camera intersects terrain, report a blocked scenario and version any correction.

## Matched stills

1. Use two independent clean production builds with recorded revision, local changes, lockfile, asset hashes, cache state and identical packaged or pinned imagery. Preserve local edits. Use separate ignored outputs, for example `npm run build -- --outDir tmp/visual/before`. Repeat for `after`. Keep live network comparisons separate if tile versions differ.
2. Use a fresh Chrome profile on the same machine. Record OS, Chrome build, adapter, display refresh rate, power, lid, battery, thermal conditions, viewport, render resolution and internal scale. Use AC, lid open and a single foreground page. Run each hardware profile independently. Pin native scale and verify WebGPU and horizontal FOV 69° in the game diagnostics.
3. Use the same tool revision against both builds. Provide the build directory, scenario ID and a unique label. The tool opens a fresh Chrome WebGPU session, applies date and controls after the review panel mounts, sets the landscape pose, waits for terrain and vegetation readiness plus five seconds, and rechecks control values, FOV and scale. It writes `frame.png` and `capture.json` under `tmp/visual/<label>/<id>/`. The tool refuses to overwrite an existing scenario directory. On failure keep the diagnostics and retry under a new label.
4. Compare both capture records and verify visually that terrain, weather and imagery are present and settled. A successful readiness check cannot detect a blank tile or prove that all history buffers agree. Keep the source revision, acquisition information and hardware details with each pair. Repeat an unchanged build to assess noise. Keep ungraded full-resolution frames.
5. The seed and simulation time describe intended inputs. The tool does not force every internal clock, random number generator or provider tile. Verify effective atmospheric state and elapsed time before making pixel-level claims. Mark unpinned layers qualitative. Browser controls express heights in metres. The script checks their stored values, which cannot establish rendered cloud membership.

```sh
node scripts/rendering-reference.mjs tmp/visual/before bjorli-airfield airfield-before
node scripts/rendering-reference.mjs tmp/visual/after bjorli-airfield airfield-after
```

The three proposed cloud tracks use a candidate strong cumulus source from [the M28 field](../../scripts/m28-field.mjs), ID `0:-1` at 600 s, approximately east −238 m, south −1726 m with nominal base 2333 m MSL. A source radius cannot establish visible cloud membership. For each proposed track interpolate from camera to plannedEnd over 20 seconds at 30 Hz with a frozen weather field. Validate actual rendered optical depth and location along the path before promoting any track. [M36](../../scripts/m36-route.mjs) illustrates route testing. The current replay has no confirmed fixed-time Takram volume fixture.

## Motion and performance

Run the same harness revision against both build directories. Use a distinct label per run. The following example uses an existing route's own camera sequence and default weather. Keep these checks separate from manifest stills.

```sh
node --test tests/m11-viewer.test.mjs tests/bjorli10-track.test.mjs tests/bjorli10-pacing.test.mjs
node scripts/bjorli10-lowpass.mjs tmp/visual/before before-runway runway --takram
node scripts/bjorli10-lowpass.mjs tmp/visual/before before-time runway --takram --timing-only
```

Repeat for `meadow`, `canopy` and `alpine` where relevant. Inspect `tmp/bjorli10/<label>/pass.webm` at speed and frame by frame. Compare stills at indices 0, 195, 300, 450 and 585 where available. Save the raw per-frame timing log independently of the recorded pass. Use the 20-second unrecorded `lowpass.json` gaps to compute nearest-rank percentiles and counts above both thresholds. Alternate builds A/B/B/A after warm-up. Report each run and worst stalls. Browser frame intervals include scheduling. GPU time requires supported timestamps in a separate instrumented pass. Record unavailable counters explicitly. Apply the [performance budget](PERFORMANCE_BUDGET.md) to normal and demanding flights and run sustained tests separately before claiming 60 FPS.

## Evidence and acceptance

Use the [local photograph and simulator reference register](../next-generation-scenery/reference-research.md). Compare the Bjorli airfield photographs for scale and placement. Use authorized MSFS 2020/2024 imagery for material separation, depth and stability under comparable conditions. Record source URL, author, date accessed, timestamp, location, season, sun direction and camera differences when known. Mark inaccessible references unavailable. Do not redistribute protected captures or treat a different valley as geographic evidence.

For every applicable row record **improved**, **unchanged**, **regressed** or **unverified** with image coordinates or clip time, visible evidence, reference, potential confounders and follow-up. Explain exclusions. Use no aggregate quality score.

| Criterion | Evidence to compare |
| --- | --- |
| Geographical accuracy | Shoreline alignment, ridgeline profile, field boundaries and landmark offsets |
| Material realism | Physical grain size, moisture response and transitions at grazing angles |
| Lighting consistency | Directional shadows, indirect light under trees, roofs and water highlights |
| Atmospheric depth | Near-to-far contrast, haze against skylines and cloud shadow visibility |
| Cloud realism | Shape variation, soft extinction, silver lining and continuity through entry |
| Terrain detail | Relief parallax, ditch continuity, cracks and floating objects |
| Texture repetition | Recurring motifs, grid boundaries and cliff stretching across scales |
| Temporal stability | Flicker, ghost trails, LOD changes and streaming stalls in motion |
| Vegetation realism | Botanical variation, density gradients, road clearance and plausible ground contact |
| Water appearance | Bank contact, reflection alignment, wave scale and stable shore masks |
| Overall immersion | Whether visual discontinuities obscure height, speed, landing cues or navigation |

Approve a change only with reproducible evidence for its intended benefit and explicit review of regressions, open coverage gaps and performance. Keep missing comparisons visible in the decision record.

## First paired browser check

On 31 December 2026, the capture tool exercised `bjorli-airfield` in the M1 build and the [working M2–3 candidate](../next-generation-scenery/materials.md). Both Chrome 159.0.8154.113 WebGPU captures reported the same requested pose, 69° horizontal field of view, 1280 × 800 native scale and identical weather control readbacks, with no reported browser errors. Local evidence is in `tmp/visual/check-baseline/bjorli-airfield/` and `tmp/visual/check-revised/bjorli-airfield/`. Both show the runway centreline, two unobstructed verges and the mountain horizon. The change to verge colour variation is subtle in this view. Camera agreement does not pin live cloud history. The remaining manifest rows were checked for pose generation only.

## Waterline detail

For [Terrain Engine 2.0 M2](terrain-engine-2-m2.md), add `bjorli-bank` with `--geometry-detail` to both sides of the comparison. The version 1 detail extension to [manifest v2](visual-scenarios.json) fixes the same plan position as Rauma at 578.2 m MSL, heading 160° and pitch −9°. Check the profile against the water, submerged stone bases, repeated deposits and shore vegetation. Keep the existing overhead view and moving river pass to test continuity. Keep recording and timing separate.
