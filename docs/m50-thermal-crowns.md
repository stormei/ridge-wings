# M50 · Cumulus crowns and thermal cues

On the Bjorli soaring profile, flight and Explorer share a new upper envelope. Append `&scenery50=0` to restore M49 geometry and density. The experimental Takram Vanilla mode keeps its own density. There are no changes to weather, aircraft, thermal forces or the frozen benchmarks.

The 192 × 192 guide retains the dominant cloud's water, incoming parcel supply and footprint. The crown uses a flatter quartic falloff with three phase-linked folds. These move with the source, stay beneath its physical top and follow the existing vertical shear. The extra fold uses the existing lookup table during guide updates. Each volume sample reuses the original guide read. Fed regions acquire a more coherent, lower shelf. Detached condensate thins first at the edges and base. A reduced regional contribution limits unrelated procedural clouds inside the simulated area during scattered conditions. The reduction fades at the guide boundary and under solid decks. Camera, reflection and shadow use the same media. Shape remains a visual approximation. Strong supply at base cannot guarantee lift underneath a particular pixel or further down a tilted column.

## Verification

Run `node --test tests/m50-thermal-crowns.test.mjs tests/m49-cloud-optics.test.mjs tests/m48-parcel-clouds.test.mjs tests/thermal-*.test.mjs` and `npm run build -- --outDir tmp/m50/build`. The broader suite of 202 checks passed, including atmospheric rendering, terrain and thermal tests. The production build passed. SHA-256 matched the pre-edit atmosphere modules and both M27 and M35 benchmark files.

A separate headless diagnostic samples the Bjorli–Molde corridor every 30 simulated seconds. In strong convection, 100 m below a cap, thermal vertical velocity averaged 1.46 m/s for supply above 0.4 (1,540 samples) and 0.64 m/s below 0.2 (121 samples). Samples can include the same cloud at several times. This checks the simulated signal used in rendering. It does not measure pilot success or validate real weather.

## Visual flights

Run `node scripts/m48-visual-flight.mjs` for the original pilot and add `--shaded-base` for the experimental pilot. Both use the same airborne AS 33 Me start at 2,280 m MSL, strong convection, 48% cover, 2,333 m nominal base and wind from 140° at 4 m/s. Fixed waypoints guide navigation. Lift targets come from 800 × 500 Chrome WebGPU sky captures using the estimated base height, aircraft altitude and configured wind for projection. The test takes intermittent views at eligible whole minutes, stopping searches past 65 km from Bjorli. It runs accelerated JSBSim at 120 Hz to within 500 m of Molde, without a landing. There is no live thermal lookup in target selection. The simulator still samples air for the aircraft and stores thermal components for scoring afterward.

The original M49 pilot flew 90.3 km in 41 min 13 s and finished at 638 m MSL. One of five attempts gained height (+60 m). The other four lost 11, 22, 22 and 22 m. The previous M49 result was one gain in four attempts. The new images changed target choices. This first comparison does not show improved climb success.

The first experimental shaded-base filter required a shaded shelf with contrast beneath it. It lost 22 m on all four attempts. The revised experimental filter also requires 12 pixels of consecutive shade at this resolution and rejects projections with more than 500 m estimated uncertainty. It assumes 40 m base-height uncertainty and 25% uncertainty in the wind offset. These are test heuristics tuned on captures from this route. The flag is opt-in and has no effect in the game.

The revised pilot reached Molde at 834 m MSL after 89.5 km and 40 min 49 s, with a minimum recorded clearance of 821 m. The four attempts produced +38, −22, −22 and +12 m. Both successful climbs averaged over 1.2 m/s thermal component. This is an exploratory result. It changes pilot logic and uses the same weather scenario used during development. Further independent flights are needed before attributing a higher success rate to rendering alone.

## Short performance comparison

Chrome 159.0.8154.113 on Apple M5, WebGPU at 1440 × 900 with the standard atmosphere and cinematic 720 × 450 cloud buffer. Matched fixed cameras after warmup, 126 frame intervals per window. Numbers show M49 → M50, in milliseconds.

| View | Median | p95 | Cumulus motion GPU median |
| --- | --- | --- | --- |
| Cockpit valley | 33.3 → 16.7 | 33.4 → 33.4 | 2.10 → 1.51 |
| Cockpit near | 33.3 → 16.7 | 33.4 → 16.8 | 3.60 → 1.18 |
| Explorer valley | 16.7 → 33.3 | 33.4 → 33.4 | 2.42 → 1.41 |
| Explorer near | 16.8 → 16.7 | 33.4 → 33.4 | 2.88 → 1.64 |

Reverse-order Explorer valley repeats used three consecutive windows per version. Both versions had one 33.3 ms median and three 16.7 ms medians across the original and repeat windows. Of 504 intervals, 192 exceeded 25 ms on M50 and 197 on M49. No persistent regression was evident. These windows include streaming and refresh cadence effects. Cloud occupancy can change shading cost. They do not establish a speedup or verify pacing throughout a continuous flight.
