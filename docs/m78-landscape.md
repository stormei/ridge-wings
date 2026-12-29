# M78 · Bjorli landscape

[Open M78](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1&field75=1&field76=1&field77=1&field78=1) or [open M77 for comparison](http://127.0.0.1:4175/?location=bjorli&aircraft=as33me&cloudMode=m66&m72=1&m73=1&field74=1&field75=1&field76=1&field77=1&field78=0). The coach button next to Windsock is available while parked. Switching reloads the shader set and returns to setup. Choose the same launch or landing again. URL options survive. Live weather history and flight state reset. The inspection switch retains the named view.

The normal location URL retains its previous defaults. Supplying `field78=1` enables the M77 foundation unless explicitly disabled. With the M78 parameter absent the previous M77 versus M76 switch still works. Other locations and the vegetation and water editors stay on their existing paths.

## Visual scope

1. Tree crowns lean and taper per stem. Lower branches in dense stands receive less fill. Exposed leaves and needles have distinct colour and sun response.
2. Irregular capped stones share the gravel batch beside the apron. A visual ditch, coarse ground relief and colour variation run outside the paved strip. These are estimated details with no collision surface.
3. Unmeasured stems in sparse woodland can become younger, shorter birches. The habitat exclusions, authored trees and measured heights remain authoritative.
4. Warmer direct sun, cooler skylight and greener ground bounce use the existing sky probes. The first two colour changes preserve luminance.
5. A wider sun-facing region and a stronger low-angle response use the cloud march's integrated shadow length. Shafts depend on cloud gaps, direction and high or cinematic cloud quality. The high preset uses coarser integration steps.
6. Both river paths model lighter gravel shoals and darker deep channels. The detailed path adds broken water downstream of bars. Bank colours and submerged gravel are procedural.
7. Field masks carry parcel-dependent cut rows, drying colour and paired wheel marks. Frequency filters fade fine lines on approach.
8. Exposed slopes gain erosion channels, mineral colour and small simulated snow patches on high shelves. Snow is inferred from relative height and slope, without live snow data.
9. A linear HDR adjustment ahead of AgX softens highlights, lifts dark detail and reduces strong green saturation. Display output stays sRGB.
10. The vegetation streamer prioritises forward tiles under 350 m AGL and retains the near ring, existing turn buffer, LOD crossfades and adaptive quality controls. Direction follows camera gaze. The effect is strongest looking along the runway.

No imported assets. These details are illustrative, with no surveyed field props or changes to JSBSim, aircraft, wind, lift, ground contact or timestep.

## Reproduction

Use Node 22 and Vite at port 4175. Run flight timings separately with no concurrent build, inspection or benchmark. The exercise self-launches through liftoff, resets, then flies an assisted dry runway 30 landing with 10 kt right crosswind. The sample ends shortly after entering climb. It does not measure a sustained climb or cross-country flight.

```sh
npm run dev -- --port 4175
node scripts/m73-check.mjs --m78 --compare
node scripts/m73-check.mjs --m77 --retina
node scripts/m73-check.mjs --m78 --retina
node scripts/m73-check.mjs --m78 --live
node --test tests/m78-airfield.test.mjs tests/m77-airfield.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run typecheck:water
npm run test:water
npm run build
```

Chrome switched M78 → M77 → M78 at 1440 × 900. A separate 1360 × 800 cinematic midday preview covered Drop zone, Access road, Overview, Approach, Club parking and Forest edge. The first pass exposed an invalid gravel variable in the simplified river shader. The repeat after correction logged no shader errors and loaded all three grounded facilities. The focused Node suite passed 188 tests, including both AS 33 variants. The water suite passed 42 tests. Water type checking and the production build passed.

## Matched flight timing

One sequential pair, M77 first, Apple M5, headless Chrome 159 WebGPU on Metal, 1710 × 913 CSS pixels at DPR 2, composite capped to 1710 × 913. Standard atmosphere, m66 clouds and adaptive scenery. Animation callbacks measure browser frame intervals. GPU timestamps were unavailable.

| Phase | M77 FPS | M78 FPS | M77 p95 ms | M78 p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Takeoff roll | 57.9 | 51.7 | 16.8 | 33.4 |
| Final approach | 42.8 | 42.9 | 33.4 | 33.4 |
| Flare | 50.5 | 50.3 | 33.4 | 33.4 |
| Rollout | 53.2 | 50.3 | 33.3 | 33.4 |

The landscape scale sampled at climb was 0.90 in M77 and 0.70 in M78. Both ended at 0.69. This reduces sharpness and limits direct equal-resolution comparisons. Each phase averaged above 30 FPS. The 95th-percentile intervals indicate some slower frames. These short runs cannot guarantee a minimum across machines or weather conditions. The 0.1 FPS final difference is too small to infer any speedup.

Both landings reported 56.9 kt IAS at touchdown, 1.0 m/s descent, zero bounces, 246 m rollout, 39 mm compression and 4.5 m maximum offset.
