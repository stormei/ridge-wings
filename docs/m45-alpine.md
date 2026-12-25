# M45 alpine rock and snow

**Historical note.** [M49](m49-cloud-optics.md) removed the snow and ice overlays. The rock texture scale and middle-distance joint contrast remain.

Bjorli Terrain Explorer and flight use the same WebGPU ground material. Append `&scenery45=0` to the Bjorli URL and reload for the previous M44 material. Older comparison profiles also disable the pass. Visual reference for rock scale and clarity is the Norway sequence in [M42](m42-cliffs.md).

The secondary triplanar projection now spans 76 m instead of 113 m. This gives about 49% more texture samples per linear metre at the finest mip of the [existing Trollveggen material](../ATTRIBUTION.md#m42-trollveggen-material). The source resolution and 1K fallback are unchanged. Gradients use the same shear and scale as the coordinates. Fine contrast fades earlier with pixel footprint. The broad projection stays fixed, with more mineral colour on exposed faces. Some stretched overhead imagery remains visible on sloping cliffs.

Snow starts with the minimum RGB channel of the blended aerial photograph, before mineral tint or direct light. Above roughly 923 m MSL near Bjorli it fades in over 430 vertical metres on open terrain. Shelter from the existing elevation texture and a small north-facing bias favour retention. Chips and fractures break up melt edges. Steep faces shed cover and areas of retained snow soften the rock normal. Direct sun and shadows still act on the resulting material. The refinement fades between 9.5 and 19 km from the eye. It adds no texture reads, render passes, meshes or downloads.

The thresholds approximate seasonal snow in the imagery. Bright grey rock can be mistaken for snow and shaded snow can be missed. Snow depth, glacier structure and weather-driven accumulation are outside this pass. Flight physics, terrain height, vegetation and frozen reference files are unchanged.

## Opening verification

Run `node --test tests/m45-alpine.test.mjs`, `bash tmp/m45/check.sh` for the local regression set and `npm run build -- --outDir tmp/m45/production`. All 132 focused checks passed and the production build succeeded.

Local comparison scripts and captures are ignored. Run `node tmp/m45/inspect.mjs before --crowns explorer` and substitute `final` and `flight` for the other cases. Use `snow.mjs` with the same arguments for the clear snowfield view (x 3600, z 68400, 2813 m MSL, heading 0°, pitch −19°). Open `tmp/m45/compare.html` to compare. Timing used Romsdalen (x −24648, z −26160, 2000 m MSL, heading 331°, pitch −16°) from stationary and moving camera replays. Each 156-frame window excludes 30 warmup frames. These are short camera checks, not a continuous JSBSim flight.

Chrome 159.0.8154.113 WebGPU on the local MacBook Air (Apple M5 per M44 hardware record), 1440 × 900, scale 1, standard atmosphere and cinematic clouds at 720 × 450, one renderer, GPU timestamps enabled. All four comparisons measured 16.7 ms median and 33.4 ms p95 in both versions.

| Frames over 25 ms out of 126 | M44 | M45 |
| --- | ---: | ---: |
| Explorer stationary | 38 | 30 |
| Explorer moving | 29 | 29 |
| Cockpit stationary | 57 | 56 |
| Cockpit moving | 37 | 57 |

The initial moving cockpit difference reversed in a second comparison. Run `node tmp/m45/repeat.mjs final-repeat --crowns flight` followed by the same command with `before-repeat`. After waiting for terrain activity to settle, three moving windows each had 52, 55 and 53 late frames with M45 versus 55, 61 and 55 with M44 (160 versus 171 of 378). Median was 16.7–16.8 ms and p95 stayed 33.4 ms. This shows no consistent regression in these short samples. Individual frame pacing remains variable. Browser runs reported no shader or page errors. M27 and M35 SHA-256 hashes matched the pre-edit files.

## Completion pass

Reload with `&alpineDrifts=0` to compare with opening M45, including its original medium-range contrast. The existing `&scenery45=0` switch still selects M44. The goal follows the M42 visual reference for texture scale, with no imported simulator assets.

* A fixed west-southwest transport direction favours lee slopes over windward ribs. The elongated fracture field already runs along this axis. Its signed bands drive drift placement, reflectance and a subtle change in normal across the wind. Actual changes of wind during the flight do not move old snow.
* Broad scoured areas reveal cooler ice tones. Broken seams fade between 0.9 and 4.6 metres per pixel. The ice mask requires bright source imagery, gentle slopes and elevation (gradual onset at roughly 1,643–2,073 m MSL). This is a visual approximation. It cannot locate actual glaciers or predict crevasses.
* Joint and bedding contrast increases gradually from 850 to 2,450 m. The existing footprint filters, distance cutoffs and bounds remain in place. The original 2K material and noise evaluations are reused.

### Reproduction

The local scripts in `tmp/m45finish/` use separate output folders. Run the following commands in order from the repository root. For the camera pairs use each combination of `before` and `final` with `explorer` and `flight`. The snowfield and cliff positions are the same as above. Timing starts after terrain settles.

```sh
node tmp/m45finish/produce.mjs --circle --msl=2300 --m42
node tmp/m45finish/control.mjs --m42=final --timing
node tmp/m45finish/inspect.mjs final --crowns explorer
node tmp/m45finish/route.mjs --m42=final
node tmp/m45finish/results.mjs
bash tmp/m45finish/check.sh
npm run build -- --outDir tmp/m45finish/production
shasum -a 256 -c tmp/m45finish/start.sha
```

The first command runs the AS 33 Me from Bjorli with archived MET Norway and Frost conditions for 11 June 2026. It advances 287,398 JSBSim steps at 120 Hz over 80.31 km in 39 min 55 s of simulated time. Three circles gained 122 m. The glider ended airborne near Molde at 1,066 m MSL. No landing was attempted. Both accelerated WebGPU runs use this same track with one simulated second per rendered pose. The five settled screenshots are outside timing. No claim of real-time endurance is implied.

### Completion results

Chrome 159.0.8154.113 WebGPU on the same MacBook Air and settings as opening verification. One rendering window at a time. The local `compare.html` in `tmp/m45finish/` shows the snow and cliff pairs and links the five flight views. Snowfields show streaks and cooler patches. The medium-range rock difference is smaller and most apparent on the left wall in Romsdalen.

Explorer medians stayed 16.7 ms across all three 126-frame windows, with 125 frames over 25 ms before and 96 after in total. Cockpit medians went from 16.7 to 16.7–16.8 ms with 170 versus 175 frames over 25 ms. All camera p95 values were 33.4 ms.

| Accelerated replay in run order | Median ms | p95 ms | p99 ms | Peak ms | Over 25 ms | Over 40 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Opening | 16.7 | 16.8 | 33.3 | 50.0 | 26 | 1 |
| Updated | 16.7 | 16.8 | 33.4 | 66.7 | 73 | 9 |
| Updated repeat | 16.7 | 33.3 | 33.4 | 66.8 | 220 | 18 |
| Opening repeat | 16.7 | 33.4 | 50.0 | 83.4 | 500 | 56 |

The reverse pair used `route.mjs --m42=final --timing` followed by `oldrepeat.mjs --m42=final --timing` (control with separate output). Every replay applied all 160 weather fields over 2,396 poses, kept seven terrain levels and reported zero terrain failures or browser errors. Late frames increased with run order, including on the opening material. The changing workload and run-to-run spread prevent attributing spikes to either version. These results do not establish identical tail latency.
