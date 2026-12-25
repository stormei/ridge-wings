# Regional rapids around Bjorli

Explorer and flight use the same [regional hydrography](../src/scenery/water/regional-hydro.js) selection and the existing 96-reach budget. The default regional scenery adds detail to streamed ELVIS river strips within 105 km of Bjorli. The dedicated [Rauma panels](m17-validation.md) retain priority. The comparison switch `&rapids=0` disables both sets of detail. Historical water modes, sea, lakes and fjords retain their existing surfaces.

## Model and limits

- Eligibility uses downstream grade above 1.2% from the existing smoothed terrain profile, nominal channel width of at least 1.6 m and wet, indexed rows above sea level. The fitted banks, missing triangles at lakes and original end fades survive subdivision. Displacement tapers at the banks, near sea level and over the last 10 m of the region. The riverbed is shallow, so the lowest trough stays on the original surface.
- [The worker](../src/scenery/water/regional-rapids.js) uses reach ID and downstream distance to seed rocks in 8 m intervals. Local width, slope and remaining water coverage constrain placement. The pressure rise, split current, wake foam, standing and moving waves share the Rauma obstacle and wave calculations. Regional water retains the ELVIS shading model. Individual rocks, discharge and the exact locations of rapids are estimates. No flight, atmospheric or contact terrain heights change.
- One regional worker handles a single job at a time. Admission uses distance including altitude to sections of the river. Preparation starts within 365 m. Detail draws within 275 m, switches back beyond 295 m and retires beyond 535 m. Wave and rock effects fade from 155 to 265 m. Long reaches retain their original triangles outside a moving window of 440 m plus one channel width. After 105 m of movement a replacement is requested while the previous patch remains visible. Identical ring refreshes reuse detail. Changed strips and worker failures fall back to the original water.
- The model depends on terrain and inferred river widths. A mapped reach can include flat stretches, terrain intersections or stretches without visible rocks. Wakes are local to a reach. An abrupt camera jump can show ordinary water while detail loads.

## Reproduction

Run these checks serially with the local scenery packs available. Outputs stay under ignored temporary directories.

```sh
node scripts/regional-rapids-audit.mjs
node --test tests/m26-rapids.test.mjs tests/m17-rapids.test.mjs
npm run typecheck:water
npm run test:water
npm run test:foundation
npm run build -- --outDir tmp/regional-rapids/production
node scripts/rapids-views.mjs control --regional
node scripts/rapids-views.mjs paired-bed --regional
node scripts/m27-visual.mjs tmp/regional-rapids/production regional-rapids
node scripts/m27-compare.mjs regional-rapids
node scripts/m35-forest.mjs regional-rapids
node scripts/m35-compare.mjs regional-rapids
```

The offline audit reads the 20 km ELVIS tiles and samples the local 10 m DEM. It generated rocks and wakes on an outer river in each of eight 45° sectors, at 104.91–104.99 km. It does not model the runtime masks or establish that every reach has been visually inspected.

The WebGPU comparison checks the selected river ID and its rock mesh at three locations, about 86, 100 and 104 km from Bjorli. The valley timing test moves upstream by 0.25 m per frame, discarding 30 frames and timing 240 in each of four passes. Original, detailed, detailed and original draw order keeps buffers resident. This measures drawing cost in short camera replays. Continuous cross-country streaming and live JSBSim flight are outside this measurement.

## Local results

The build, water type check and all 638 foundation checks passed, including 42 water tests. On Chrome 159.0.8154.113 WebGPU, 1440 × 900, scale 1 and cinematic clouds, the six views all loaded the intended reach and its stone mesh. The initial valley view submitted about 114k detailed water vertices. The moving refinement window and narrower admission bounds reduced the same Explorer view to about 34k. The woodland image showed bed exposure under the first version of the troughs. The final capture at the same pose showed continuous water there.

| Final valley replay | Original median / p95 ms | Detailed median / p95 ms |
| --- | --- | --- |
| Explorer, first pair | 33.3 / 50.0 | 33.3 / 50.0 |
| Explorer, second pair | 66.6 / 100.0 | 33.4 / 100.0 |
| Cockpit, first pair | 100.0 / 166.6 | 100.0 / 166.7 |
| Cockpit, second pair | 100.0 / 166.7 | 100.0 / 166.8 |

The worst cockpit intervals reached 366.7 ms with detail and 216.7 ms without. Earlier Explorer runs had a 16.7 ms median in both arms. A separate pass timed out loading cockpit terrain during other checks. The final serial comparison above completed. The variability and long frames prevent a performance guarantee.

Two rendering windows were open during the reported slowdown. Treat the performance results as inconclusive. The first M27 run exceeded colour tolerances at the fjord and inland views. Both passed with rapids disabled and all six passed on the enabled repeat. The M35 Explorer check passed appearance, counts, motion and refresh but missed timing. The initial flight check timed out waiting for terrain and the flight retry passed. Both frozen manifests were left unchanged.

## River surface animation

The shared current shader rotates the short wave field relative to the broad flow and samples it at 6.2 cells per metre. Fine features fade over a projected footprint of 4–21 cm to limit shimmer. A narrow contour of the transported tracer breaks up foam into strands and gaps. Rauma uses the shorter backtrace for the intermediate spray scale, leaving the standing wave geometry and downstream wake lengths intact. A blue-green wash follows aeration beneath the bright foam. This is an optical approximation using existing noise evaluations and estimated currents. It adds no particle system, texture or render pass. The foam has no persistent fluid state.

Run `node --test tests/m1[567]-*.test.mjs tests/m26-rapids.test.mjs tests/river-water.test.mjs`, `npm run test:water`, `npm run typecheck:water` and `npm run build`. With Vite running, use `node scripts/m15-current-check.mjs http://127.0.0.1:4174/` with and without `--m17` (adjust port as needed). Both WebGPU tests measured a seven-pixel shift in each downstream direction in 250 ms at 5 cm per pixel on a 0.003 slope. With zero flow the sampled channel stayed unchanged. These fixtures use a level quad and a neutral reflection.

Use `node scripts/rapids-views.mjs river-verified` for moving Explorer and cockpit checks. Local views now query elevation at the preset coordinates. The probe selects the requested stream so a neighbouring ELVIS reach cannot stand in for a Rauma panel. Captures and timing files stay under ignored `tmp/rapids/`.

Chrome 159 WebGPU at 1440 × 900, scale 1 and Cinematic clouds confirmed Rauma water and stone meshes at both 15 m and 5 m in Explorer and cockpit replay. The two browser runs overlapped during part of verification. No isolated performance comparison was made. All 116 focused tests, water type checking and the production build passed.
