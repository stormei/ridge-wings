# M132 — Terrain shading and water reflections

The frozen reference is [M131](https://github.com/stormei/ridge-wings/commit/dc632a642b9713e3acf5002a9a4606f6c821070e). Local builds use the same public scenery, aircraft and flight model. No terrain resolution, vegetation density, texture size, reflection resolution or material quality setting changed.

## Terrain and water shaders

- Preserve the M131 terrain discard order and compute the coastal blend weight once. At footprints of 20 metres per pixel and above the overview has full weight, so the shader bypasses all nine detailed coastal boxes and their texture lookups. At smaller footprints the original filtered samples and overlap order remain.
- Lake, river and fjord fragments bypass reflection texture fetches at zero contribution. Fjord UV derivatives still run before the branch. The river keeps the original sky or ridge fallback and the same plane-height and ray fades.

## Mirror geometry and time

The mirror tests the full terrain grid box after sphere culling. Each normalized frustum plane tests its most positive box corner, with a one-metre guard and the terrain's vertical offset. Missing or outdated bounds keep the tile eligible. The packed grid additionally rejects blocks below the oblique clipping plane using a one-metre margin on top of the existing two-metre block padding. The mask applies to both WASM and JavaScript visibility results. Mirror-only rings avoid building an unused primary index range. The main camera, ground queries and cube probe keep their own geometry.

For a perspective view at least 450 m above the same flat water level, the renderer may keep a projected capture when its age is below 160 ms, translation is below 6 m, each basis dot product is at least 0.99996 and the lens and offsets still match. For both poses it finds the steepest downward ray in the overscanned rectangle at unit view depth. Dividing the lower eye height by the larger downward component estimates the nearest water depth. The focal length in reflection texels limits translation to a nominal 1.5 texels at that depth. This is a scheduling estimate. Actual parallax depends on scene geometry and water distortion. Projection and pose stay paired with the original image. The existing stationary, camera cut and river rules remain. Use `?flatReuse=0` to disable the new temporal rule alone.

The first candidate used eye height alone as a depth estimate. It recorded 67 Molde water timestamps versus 66 for M131 in 300 callbacks, despite skipping some refresh decisions. The final version accounts for pitch and adds the submerged block and mirror-only range checks. A second candidate with additional rock and local mask texture branches reported Bjorli landscape medians of 10.75 and 11.34 ms, versus 9.11 and 9.57 ms on M131. I removed those two branches. The tests do not isolate either branch individually. The next build still measured 11.21 ms at Bjorli. I restored the original discard order as well. All experimental versions are excluded from the final comparison below.

## Protocol

Apple M5, macOS arm64, Node 22.23.5, headless Chrome 159.0.8154.113 WebGPU, 1280 × 800, DPR 1. Power and lid state unrecorded. Runs used the AS 33 Me. M131 used the existing production directory at the frozen revision. M132 used a new Vite production build with the public asset tree cloned locally on APFS. Browser runs were serial. The timed flights use ordinary adaptive settings. The GPU diagnostics use the M131 profiler with fixed primary scale, separate launches and the same 832 × 520 mirror. Raw logs and images stay under ignored local storage.

## Normal flight

Each sample covered 16 seconds of motion. Bjorli pools two runs per revision. Molde and the opening glide of the advanced thermalling lesson have one run each. Intervals are between animation callbacks, measured in milliseconds. Each pair goes from M131 to M132.

| Scene | Intervals | Median | p95 | p99 | Over 25 ms | Over 50 ms |
|---|---:|---:|---:|---:|---:|---:|
| Bjorli, 600–601 m each | 1,853 → 1,832 | 16.7 → 16.7 | 16.8 → 16.8 | 33.4 → 33.4 | 67 → 86 | 1 → 2 |
| Molde, 606–607 m | 934 → 936 | 16.7 → 16.7 | 16.8 → 16.8 | 33.3 → 33.4 | 22 → 22 | 1 → 1 |
| Bjorli cockpit, 551 m | 954 → 953 | 16.7 → 16.7 | 16.7 → 16.8 | 16.8 → 16.8 | 5 → 7 | 1 → 0 |

Bjorli had 21 and 46 intervals over 25 ms on M131, compared with 47 and 39 on M132. The pooled share rose from 3.62% to 4.69%. The eight comparison flights reported no browser errors. M132 loaded fewer trees early in both Bjorli runs, reaching about 69,370 visible trees at the end. Streaming variance and the small sample prevent a causal conclusion. Keep M131 as the performance reference pending investigation of the slower airborne landscape and frame pacing.

## GPU diagnostics

Moving windows followed 180 warmup callbacks and ran for 300 callbacks. The runway row uses the restored 100-callback window after the forest, terrain and sky omission checks. M131 ran twice and the final M132 build once for each scene. The two M131 numbers show the separate runs. All durations are milliseconds. The mirror only runs intermittently, so the count column gives the number of asynchronous timing observations in each window, in run order.

| Scene | Pass | M131 median | M132 median | M131 p95 | M132 p95 | Observations |
|---|---|---:|---:|---:|---:|---:|
| Bjorli | Landscape | 9.11 / 9.57 | 10.09 | 12.06 / 13.57 | 13.57 | 279 / 290 / 283 |
| Bjorli | Reflection | 7.01 / 8.06 | 6.36 | 9.04 / 11.21 | 8.72 | 24 / 25 / 25 |
| Molde | Landscape | 7.93 / 8.32 | 8.52 | 9.63 / 11.34 | 10.22 | 274 / 274 / 273 |
| Molde | Reflection | 5.64 / 6.23 | 6.29 | 7.01 / 8.52 | 8.13 | 66 / 63 / 63 |
| Bjorli cockpit | Landscape | 5.37 / 2.36 | 4.85 | 7.80 / 8.13 | 8.13 | 282 / 286 / 288 |
| Bjorli cockpit | Reflection | 5.31 / 6.82 | 6.42 | 6.23 / 7.86 | 7.93 | 9 / 8 / 12 |
| Bjorli runway | Landscape | 11.14 / 11.21 | 10.09 | 13.11 / 13.17 | 11.53 | 97 / 94 / 97 |
| Bjorli runway | Reflection | 12.39 / 12.26 | 10.16 | 14.68 / 14.88 | 11.08 | 11 / 11 / 10 |

The M131 profiler counts all observations and retains up to 240 recent values for percentiles. Pass medians cannot be added. The landscape includes sky, clouds, vegetation and scenery alongside terrain. Omitting terrain on the runway gave a landscape median of 8.91 ms on the first M131 launch and 8.06 ms on M132. Streaming, adaptive cloud resolution and overdraw vary, so subtraction cannot isolate material cost.

Across the full diagnostic launches, including setup, M132 rejected 182 additional tile submissions at Molde, 101 at Bjorli, 22 in the cockpit and 673 on the runway. Molde also recorded 48 decisions to retain the flat reflection. Multiple decisions can refer to one capture. These counters cannot be converted directly to milliseconds saved. The other cases recorded no new flat-water reuse. The original river policy stayed active. Both Bjorli runway passes and Bjorli airborne reflections were faster in these samples. The airborne landscape medians at Bjorli and Molde exceeded both baseline measurements.

## Verification

The Vite production build passed with the existing large chunk warning. All 497 focused checks and all 653 foundation checks passed, with no skips. Suites overlap. Water type checking passed. The production directories were exercised directly instead of the optional foundation WebGPU rebuild. Visual comparison covered Bjorli hills and lake, Molde coastline and fjord, runway exterior and lesson cockpit. No obvious missing terrain, shoreline gaps or loss of detail appeared in those captures. Separate launches differ in streaming and lighting. Still images cannot establish temporal parity during rapid manoeuvres. Sustained turns, other GPUs and cross-country endurance were outside this short comparison.

## Reproduction

```sh
node --input-type=module -e "import {build} from 'vite'; await build({build:{outDir:'tmp/m132/m132',copyPublicDir:false}})"
cp -cR public/ tmp/m132/m132/
node --test --test-concurrency=6 tests/*forest*.test.mjs tests/*vegetation*.test.mjs tests/*terrain*.test.mjs tests/babylon-*.test.mjs tests/m{7-schedule,15-mirror,76-rendering,85-rendering}.test.mjs tests/m12[2-9]-*.test.mjs tests/m130-load.test.mjs tests/lift-*.test.mjs tests/thermal-vision.test.mjs tests/m132-rendering.test.mjs tests/m111-light-history.test.mjs tests/m{18-coast,20-geology,21-geology,41-rocks,42-cliffs,45-alpine,90-water,119-water}.test.mjs tests/fjord-material.test.mjs tests/gameplay-coast-mask.test.mjs tests/summer-water.test.mjs
npm run test:foundation
export FLIGHT_REPORT_DIR=tmp/m132
for run in base1 base2 m132a m132b
do
  case "$run" in
    base*) build=tmp/m131/release ;;
    m132*) build=tmp/m132/m132 ;;
  esac
  node scripts/m121-vegetation.mjs "$build" "$run" bjorli
done
node scripts/m121-vegetation.mjs tmp/m131/release base1 molde
node scripts/m121-vegetation.mjs tmp/m132/m132 m132a molde
node scripts/m121-vegetation.mjs tmp/m131/release thermbase bjorli --thermal
node scripts/m121-vegetation.mjs tmp/m132/m132 m132lesson bjorli --thermal
node scripts/m122-compare.mjs tmp/m132/{base1,base2,m132a,m132b}-bjorli
node scripts/m122-compare.mjs tmp/m132/{base1,m132a}-molde
node scripts/m122-compare.mjs tmp/m132/{thermbase,m132lesson}-bjorli
FLIGHT_REPORT_DIR=tmp/m132/baselineGPU node scripts/m131-profile.mjs tmp/m131/release bjorli-shared molde-shared thermal-shared runway-shared >tmp/m132/baselineGPU.log 2>&1
FLIGHT_REPORT_DIR=tmp/m132/m132GPU node scripts/m131-profile.mjs tmp/m132/m132 bjorli-shared molde-shared thermal-shared runway-shared >tmp/m132/m132GPU.log 2>&1
FLIGHT_REPORT_DIR=tmp/m132/repeatGPU node scripts/m131-profile.mjs tmp/m131/release bjorli-shared molde-shared thermal-shared runway-shared >tmp/m132/repeatGPU.log 2>&1
```

### Distant forest flicker follow-up

The shared visibility shader mirrored the previous offscreen depth image vertically. Babylon already flips clip Y when drawing to a WebGPU render target. Testing the opposite row hid exposed forests until a frame bypassed occlusion. Use the matching row for scenery and forest visibility and discard depth history for direct presentation targets that disable the flip. A WebGPU fixture checks a gap at row 144 of 193 against objects at opposite heights.

Billboard crowns also shimmered under the four-phase landscape jitter. The forest shader progressively cancels this displacement over 2.2–3 km on both billboard levels. Close meshes, shadow geometry, tree density and range are unchanged.

In Chrome WebGPU at 1280×800, a fixed Bjorli Terrain Explorer view highlighted 63,179 LOD 3 instances. Before correction one frame switched 61,728 pixels in the debug mask. After correcting depth, 40 frames averaged 4,469 changed pixels per frame with camera jitter and 341 with centred crowns. Centred coverage averaged 68,030 pixels with both GPU culling and direct drawing. These counts measure the resolved colour mask, not individual visible trees or frame rate. The earlier performance comparisons predate this fix.

With Vite on port 4178, run the following checks. The foliage probe uses a separate development server and saves local captures under `tmp/m132/foliage`.

```sh
node --test tests/m125-depth.test.mjs tests/babylon-cinematic-land.test.mjs
node scripts/m125-webgpu.mjs http://127.0.0.1:4178/
node scripts/m132-foliage.mjs
FLIGHT_REPORT_DIR=tmp/m132 node scripts/m121-vegetation.mjs tmp/m132/stable stable bjorli
```
