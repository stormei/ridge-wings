# M78 · AS 33 Me native cockpit batches, animation and picking

## Migration boundary

M78 extends [M77](m77-rendering.md) on the AS 33 Me at Bjorli. Use `&m78=0` to return to M77, or `&m77=0` to use the earlier bridge. The comparison uses separate production builds of M76 (1ce3343), M77 and M78. No flight model, Blender asset, texture, camera, quality preset or scenery changes.

[The panel](../src/rendering/babylon/me-panel.js) takes ownership of 285 direct children of the revision 15 flight deck. Of these, 239 share 20 indexed Babylon draws. The other 46 include the original independent fittings, knobs, switches and the airspeed and variometer hands. This gives 66 native draws when all groups are joined and visible. The former renderer already batched compatible siblings, so these are transfers of ownership. Changing a member’s pose, visibility, layer, material or shadow settings splits its group. Compatible members can rejoin on the next draw.

Geometry uses the existing GLB buffer views with the prepared contact and daylight attributes. The native path shares the original batch eligibility and checks the source fields before admission. It assumes immutable vertex and index data after preparation. Skinned, morphing and glTF animation targets stay with the original loader. The panel detaches the selected leaves after the foreground sets have been built and restores them on disposal. It retains the original handles for material and control references. Three.js still parses the aircraft, drives the parent pose and supplies the remaining scene, material and control infrastructure. This step does not eliminate the original geometry from memory.

The Babylon matrix path shares a common pose where possible and keeps the camera-relative shift separate from absolute picking and shadow coordinates. The same indicated speed and climb samples now drive Babylon quaternions for the two hands. Babylon ray tests use individual part triangles even when the visible draw is merged. They join the remaining cockpit hits by distance before the existing occlusion and gesture rules.

## Visual acceptance

An experimental 310-part selection darkened the panel below the glare hood. The LX9070 comparison against M77 showed a mean absolute channel difference around 2.32 and p95 of 16 on a 0–255 scale. The matched geometry, transforms and light membership did not explain the difference. The smaller selection retains the carbon board, compass card and printed dial faces on the previous path. The cause of the wider selection's lighting change remains open.

The paused production captures at 1440 × 900 used the same inspection poses and daylight. The mean absolute RGB differences are in channel levels out of 255. Clouds and temporal histories vary across fresh loads.

| View | M78 vs M76 | M78 vs M77 | p95 vs M77 |
| --- | ---: | ---: | ---: |
| Pilot | 0.295 | 0.321 | 1 |
| Dashboard | 0.347 | 0.116 | 0 |
| LX9070 | 0.531 | 0.254 | 1 |
| Radio | 0.389 | 0.174 | 1 |
| Switches | 0.418 | 0.177 | 1 |
| CU-34 | 0.069 | 0.253 | 1 |
| Wide | 0.231 | 0.202 | 1 |
| Exterior | 0.866 | 0.692 | 3 |

The darker band was gone in the selected build. No visible loss of labels, reflections, fittings or exterior detail in the sampled views. The M78 fallback registered the expected 71 M77 fittings. All M78 frames checked had 66 active native meshes with no duplicate registration in the bridge or simultaneous joined and individual draws. Click and wheel checks on the two bus buttons and two battery selectors reached the same named controls on both builds. This covers a limited set of poses and gestures.

## Live ownership probe

The 120-frame probes instrument the local renderer separately from flight timings. Counts below are per frame except for the resident object snapshots.

| Quantity | M76 | M77 | M78 |
| --- | ---: | ---: | ---: |
| Generic foreground calls at startup | 775 | 704 | 647 |
| Native calls at startup | 0 | 71 | 128 |
| Generic foreground calls on final | 616 | 597 | 550 |
| Native calls on final | 0 | 19 | 66 |
| Combined foreground sync on final, ms | 2.60 | 2.43 | 2.43 |
| Scene nodes on final | 3,085 | 3,085 | 2,799 |
| Bridge entries on final | 1,208 | 1,137 | 1,089 |
| Babylon meshes on final | 1,376 | 1,376 | 1,394 |

M78 owns 18,632 vertices and 20,610 triangles. The generic path does less work, but the overall foreground call count is unchanged. A split can allocate separate meshes that remain available for reuse. The probe found no duplicate entries and logged the existing 58 kt reset trim warning. Instrumentation has overhead and these timings exclude the separate native traversal and pose work.

## Bjorli profiles

[Same M74 sequence](m74-profiling.md), production Chrome 159.0.8154.113 headless on Apple M5, 16 GiB, macOS 26.6.2, WebGPU via Metal, power connected and lid open. AS 33 Me, 1440 × 900 at scale 1, M66 clouds with normal adaptive scaling. Each browser flies a cold start, takeoff and 12 seconds of powered climb, then resets to a dry Runway 30 approach in a 10 kt right crosswind. Chase view starts 2.2 seconds into final except for the separate cockpit control.

The earlier first flights began at nominal thermal state. M78 began at fair. Different loads, thermal histories and adaptive render resolutions limit comparisons. CPU and rendering values measure elapsed milliseconds. Draw counts are sampled. Writes and KiB measure queue uploads per frame. Target timings are rolling medians. The graphics queue measurement samples every fifteenth callback. Separate diagnostic flights cannot be added together. RSS can include shared and reclaimable memory. GPU process RSS does not measure VRAM.
M76 → M77 → M78. Each plain flight is shown separately.

| Phase | First FPS | Repeat FPS | First p95 ms | Repeat p95 ms | Gaps >50 ms, both runs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 59.97 → 59.72 → 49.50 | 52.62 → 50.26 → 48.51 | 16.80 → 16.80 → 33.40 | 33.40 → 33.40 → 33.40 | 0 → 1 → 3 |
| Climb | 59.92 → 58.75 → 46.37 | 51.89 → 49.72 → 47.26 | 16.70 → 16.80 → 33.40 | 33.40 → 33.40 → 33.40 | 2 → 0 → 2 |
| Final | 50.78 → 47.05 → 35.77 | 40.58 → 38.40 → 37.20 | 33.40 → 33.40 → 33.40 | 33.40 → 33.40 → 33.40 | 3 → 13 → 21 |
| Flare | 57.60 → 53.41 → 46.16 | 48.79 → 48.05 → 45.16 | 16.80 → 33.30 → 33.40 | 33.40 → 33.40 → 33.40 | 0 → 0 → 0 |
| Rollout | 58.16 → 58.98 → 47.62 | 53.95 → 49.08 → 48.92 | 16.80 → 16.80 → 33.40 | 33.30 → 33.40 → 33.40 | 0 → 2 → 1 |

| Phase | CPU ms | Render ms | Draws | Writes | KiB | Mirror passes/s¹ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Runway | 14.14 → 18.14 → 19.52 | 11.82 → 15.18 → 16.25 | 1001 → 897 → 880 | 1105 → 1110 → 1111 | 645 → 663 → 657 | 7.58 → 7.59 → 7.51 |
| Climb | 15.67 → 20.46 → 20.89 | 12.21 → 16.33 → 16.74 | 888 → 896 → 848 | 1075 → 1092 → 1091 | 834 → 834 → 807 | 10.97 → 10.76 → 10.77 |
| Final | 21.64 → 26.09 → 26.18 | 17.87 → 21.77 → 21.75 | 1162 → 1164 → 1157 | 1660 → 1660 → 1665 | 1240 → 1270 → 1219 | 8.07 → 8.10 → 7.83 |
| Flare | 19.98 → 20.89 → 22.07 | 16.53 → 17.51 → 18.69 | 1177 → 1153 → 1158 | 1656 → 1665 → 1661 | 1238 → 1238 → 1205 | 9.10 → 9.26 → 9.09 |
| Rollout | 17.38 → 21.41 → 19.98 | 14.92 → 17.72 → 16.52 | 1055 → 1048 → 1056 | 1555 → 1555 → 1553 | 973 → 1002 → 1048 | 5.77 → 5.88 → 5.90 |

¹ Approximation from mean phase FPS and mirror count between polls.

| Phase | Landscape ms | Mirror ms | Graphics median ms | Graphics p95 ms | Over 16.67 ms / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Runway | 5.77 → 7.73 → 7.14 | 8.26 → 9.14 → 8.13 | 11.60 → 11.73 → 11.40 | 19.66 → 19.20 → 20.97 | 12/107 → 13/108 → 16/107 |
| Climb | 5.11 → 7.21 → 6.29 | 7.08 → 8.42 → 7.41 | 10.88 → 11.08 → 11.40 | 16.32 → 21.17 → 21.56 | 2/40 → 6/39 → 8/40 |
| Final | 8.59 → 10.68 → 8.78 | 8.52 → 9.24 → 8.06 | 13.50 → 14.42 → 14.55 | 22.54 → 24.12 → 21.95 | 13/52 → 15/51 → 13/49 |
| Flare | 7.37 → 9.99 → 9.14 | 8.59 → 9.37 → 8.45 | 10.68 → 11.66 → 11.73 | 21.23 → 23.53 → 25.17 | 2/15 → 4/15 → 3/15 |
| Rollout | 8.55 → 10.49 → 9.40 | 9.37 → 10.42 → 9.18 | 11.93 → 12.26 → 11.99 | 23.59 → 20.05 → 21.23 | 5/55 → 5/50 → 5/51 |

| Memory in MiB | Preflight after GC | Peak | Parked after GC |
| --- | ---: | ---: | ---: |
| heap | 279.89 → 278.26 → 279.23 | 485.82 → 468.25 → 472.75 | 295.14 → 289.03 → 287.64 |
| backing | 693.37 → 692.87 → 688.95 | 1148.77 → 986.85 → 1135.92 | 745.09 → 740.57 → 740.54 |
| workerHeap | 62.38 → 45.19 → 39.19 | 84.15 → 59.08 → 67.19 | 32.03 → 54.44 → 31.85 |
| rendererRSS | 2417.17 → 1662.28 → 3264.23 | 2565.86 → 2036.39 → 3395.97 | 1469.78 → 1811.56 → 2064.33 |
| gpuRSS | 1248.14 → 819.19 → 1190.92 | 1259.14 → 840.42 → 1236.53 | 353.22 → 413.31 → 520.05 |


The whole-frame timer gave zero samples in all three series. The GPU figures above come from the independent queue and render-target probes. Mirror refers to the lake reflection. Every M78 flight registered 285 native parts, completed the landing at 56.9 kt with zero bounces and 246 m of roll, and recorded no page exceptions. Several runs logged aborted requests (0–4 per M78 run), as did the older builds. The harness counts these by error type only, so asset completeness cannot be inferred from this check.

## Additional controls

One consecutive uninstrumented flight per build in M76, M77, M78 order, with thermal state fair at both ends. The separate cockpit-only final comes from the original eight-mode series on each build.

| Phase or metric | M76 | M77 | M78 |
| --- | ---: | ---: | ---: |
| Runway FPS | 48.01 | 48.73 | 49.62 |
| Climb FPS | 46.82 | 46.47 | 47.64 |
| Chase final FPS | 36.01 | 36.55 | 36.86 |
| Flare FPS | 47.31 | 45.06 | 48.18 |
| Rollout FPS | 47.89 | 48.14 | 49.29 |
| Chase final p95 ms | 33.4 | 33.4 | 33.4 |
| Chase final gaps over 50 ms | 9 | 6 | 9 |
| Separate cockpit final FPS | 43.00 | 46.55 | 41.02 |

Transform time in the CPU flight on final was 0.704, 0.726 and 0.410 ms across the three builds, but the native traversal runs inside object sync. Transform plus sync was 4.14, 4.77 and 4.58 ms respectively. Scene rendering took 12.68, 15.53 and 16.34 ms. The first and repeat M78 flights were slower on final than the archived series. The additional warm controls clustered within 0.85 FPS, and the slowest frames did not consistently improve. There is no demonstrated frame-rate win.

Memory repeats ran in reverse order, M78, M77, M76. All began and ended at fair. Values in MiB.

| Metric | M76 | M77 | M78 |
| --- | ---: | ---: | ---: |
| Peak renderer RSS | 3025 | 2994 | 2977 |
| Peak GPU process RSS | 1154 | 1183 | 1289 |
| Peak JS heap | 475 | 442 | 479 |
| Peak backing storage | 1125 | 970 | 1135 |
| JS heap after GC | 290 | 290 | 288 |
| Backing storage after GC | 742 | 741 | 742 |

The first renderer RSS gap did not recur. Peak backing storage stayed 149–165 MiB above M77 and close to M76. In both M77 traces the backing store dropped around landing or rollout. Both M78 traces continued growing into braking before dropping to about 750 MiB. This is a temporary memory cost worth tracking. Sampling does not establish allocation source or long-term retention.

## Reproduction

Use Node 22 and the archived M76 and M77 production previews on ports 4277 and 4278. Serve M78 on port 4279. Keep profiling serial. Save the eight printed directory names in order, including both pace flights.

```sh
npm run build -- --outDir tmp/m78-production --emptyOutDir
node_modules/.bin/vite preview --outDir tmp/m78-production --host 127.0.0.1 --port 4279 --strictPort

# In a second terminal
node --test tests/m7{4,5,6,7,8}*.test.mjs tests/babylon-*.test.mjs tests/as33me-*.test.mjs tests/as33-flight.test.mjs tests/lx-cockpit-interaction.test.mjs
npm run test:foundation
node scripts/m78-controls.mjs
node scripts/m77-views.mjs --m78
node scripts/audit-three-flight.mjs http://127.0.0.1:4279/
for mode in pace gpu cpu memory timer pace queue cockpit; do
  M74_URL=http://127.0.0.1:4279/ node scripts/m74-flight.mjs "$mode" || break
done
for port in 4277 4278 4279; do
  M74_URL="http://127.0.0.1:$port/" node scripts/m74-flight.mjs pace || break
done
for port in 4279 4278 4277; do
  M74_URL="http://127.0.0.1:$port/" node scripts/m74-flight.mjs memory || break
done
# Substitute the new capture directories when rerunning
node scripts/m74-report.mjs tmp/m74-{pace-T46nwD,gpu-XmsuTZ,cpu-C0BrfB,memory-5kLxbZ,timer-hWbihK,pace-GPTfgX,queue-xlTEms,cockpit-PUfaQS} >tmp/m78-summary.json
node scripts/m75-compare.mjs --m78 tmp/m76-summary.json tmp/m77-summary.json tmp/m78-summary.json
```

The production build, 293 focused tests and 648 foundation checks passed with zero skips. Suites overlap. The three native panel tests also passed after adding explicit coverage of the retained faces. Browser verification used the production flight harness. The separate foundation WebGPU smoke and extended endurance suite were not run. Raw captures and archived bundles remain local. M77 and M78 share the M76 Git HEAD because they are working-tree builds. Verify the recorded native inventory to distinguish them.

## Decision

Keep this selection scoped to Bjorli and the AS 33 Me. The next migration should isolate the panel daylight and material bindings against the retained reference surfaces before moving them. For performance, measure the cost of material binding and scene submission separately from transforms, including cockpit-only controls in alternating build order. Keep the existing adaptive quality policy and track temporary buffer growth through braking.
