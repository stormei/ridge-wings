# M79 · Bjorli close scenery

[Open M79](http://127.0.0.1:4283/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1&field75=1&field76=1&field77=1&field78=1&field79=1) or [compare M78](http://127.0.0.1:4283/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1&field75=1&field76=1&field77=1&field78=1&field79=0). Choose Compare beside Windsock while parked or from setup. Switching reloads the scenery and resets the flight. The URL retains aircraft and weather options. Omitting the M79 parameter keeps earlier comparison pairs available.

## Combined renderer preview

The M79 **scenery** from the local Bjorli scenery worktree is enabled on ordinary Bjorli links. The separate M80 **renderer** remains the default. [Fly with M81](http://127.0.0.1:4283/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&m81=1) or [inspect the clubhouse](http://127.0.0.1:4283/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&airfieldinspect=1&cockpitinspect=1&meacceptance=midday&view=Clubhouse). Explicit field74 through field79 switches select earlier scenery without toggling the renderer's m75 through m81 options. The upgraded field has an open apron with trailers and equipment. Static parked aircraft are absent in this scenery revision. The measurements below predate integration.

Build and verify from the current worktree. Keep the older renderer benchmarks separate.

```sh
npm run build -- --outDir tmp/bjorli-current --emptyOutDir
node_modules/.bin/vite preview --outDir tmp/bjorli-current --host 127.0.0.1 --port 4283 --strictPort
# Separate shell
node --test tests/*bjorli*.test.mjs tests/babylon-*.test.mjs tests/m7*-*.test.mjs tests/m80-rendering.test.mjs
npm run test:foundation
M81=1 M74_URL=http://127.0.0.1:4283/ node scripts/m74-flight.mjs pace
```

Chrome WebGPU at 1440 × 900 loaded all three grounded buildings, five M79 textures and 20 authored trees. Checked Overview, Clubhouse, On the apron and Runway in the inspector and the AS 33 Me launch panel with M81. The focused suite passed 344 checks and foundation passed 651, with overlap. The combined preview is separate from the archived [renderer comparisons](m81-rendering.md).

## What changed

1. Near spruce and pine replace generic shoots with folded, staggered branch tiers. The bark and branch photography is from Poly Haven's Fir Tree 01. This is a visual approximation for Norwegian conifers. Broadleaf meshes retain their previous geometry. A stronger light gradient separates shaded bases from sunlit crowns across the forest LODs.
2. Matching 2K Clean Asphalt colour and OpenGL normal maps cover runway and apron. The runway has worn aggregate, lighter edges and longitudinal wheel wear. Markings retain their positions. Texture sources and CC0 terms are recorded in ATTRIBUTION.md. The five JPEGs add roughly 8.3 MiB.
3. The moving grass batches have taller, greener blades and clumps of yellow, white and purple flowers. Flower heads and blades also grow around the apron and along the gravel access lane. The roadside plants are static. Inspection now updates the existing runway grass for both versions, so the M78 reference includes its in-flight vegetation.
4. A terrain-conforming mesh adds interrupted banks, drainage channels and embedded stones beyond the practice strip. The swale is formed between raised banks. All are decorative estimates. No changes to contact elevations, collisions, aircraft assets, JSBSim parameters, weather or flight integration.
5. Direct sunlight receives a greater share of the available light in clear conditions. Warmer highlights and cooler shade accompany stronger projected tree shadows and contact shadows. The existing shadow maps and adaptive renderer remain in use.

## Verification

Run Vite on port 4175. Keep the timing run separate from captures and building. The flight check records browser animation intervals by coach phase, self-launches until climb, then resets for an assisted dry runway 30 final with right crosswind. The brief climb sample cannot establish sustained climb or cross-country performance.

```sh
npm run dev -- --port 4175
node --test tests/m79-airfield.test.mjs tests/m78-airfield.test.mjs tests/bjorli-verge.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run build
node scripts/m73-check.mjs --m79 --compare
node scripts/m73-check.mjs --m79 --retina
node scripts/m73-check.mjs --m79 --live
```

The 192 focused tests passed, including AS 33 Es and Me WASM regressions. The Vite production build passed. A Chrome check at 1440 × 900 exercised M79 → M78 → M79 from the parked coach. Separate cinematic midday inspections at 1360 × 800 covered Runway, Approach, Forest edge, Access road, Drop zone, Woodland canopy and Apron paint. Chrome initially rejected an implicit derivative lookup for the fir branch mask. Explicit mip selection by projected tree size fixed the issue. The final inspection loaded three grounded facilities with no reported shader errors.

Matched views show new tree profiles, darker aggregate with longitudinal wear and yellow and white flower clusters from runway height. The first banks read as continuous light tracks on approach. The revised banks change height and width, break into shorter sections and carry darker grass. Roadside vegetation is procedural and its edges are still more uniform than natural meadow. The local comparison page retains six pairs of captures, with Access road repeated after adding the lower grass layer. These inspection captures are separate from normal flight timing.

### Flight timing

Apple M5 on AC, headless Chrome 159 with WebGPU on Metal. Standard atmosphere, m66 clouds, adaptive scenery, 1710 × 913 CSS at DPR 2 with a 1710 × 913 composite. Frame times are browser animation intervals. GPU timestamps were unavailable.

| Phase | First M79 FPS | Repeat M78 FPS | Repeat M79 FPS | Repeat M79 p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Takeoff roll | 23.9 | 48.2 | 46.2 | 33.4 |
| Final | 16.8 | 41.2 | 38.3 | 49.9 |
| Flare | 19.0 | 48.2 | 44.3 | 33.4 |
| Rollout | 16.8 | 48.3 | 48.9 | 33.4 |

Another Chrome GPU process was active during the first test. It exited before the sequential M78 and M79 runs. The difference cannot be attributed to a single cause. No simulator changes separated the measurements. Repeat M78 and M79 both sampled 0.69 scenery scale at climb and 0.63 when parked. First M79 sampled 0.63 at both points. The 30 FPS average target held in the sequential pair. Individual frames were slower, particularly on final. Performance under heavy concurrent load remains a limitation.

All three landings reported 56.9 kt IAS, 1.0 m/s down, zero bounces, 246 m rollout, 39 mm compression and 4.5 m maximum offset.
