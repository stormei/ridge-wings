# M52 · Reading cumulus development

Bjorli's **Soaring weather** mode uses the same parcel lifecycle shading in flight, Explorer, reflections and cloud shadows. Add `&scenery52=0` to compare M51. The Takram Vanilla comparison remains independent. MSFS2024 is a visual reference. No external art or simulator code was imported.

## What a pilot should see

- **Growing** cumulus has distinct rising lobes above a compact shaded base. Supply exceeds recent condensate.
- **Mature** clouds retain broad, coherent shelves. Individual turrets merge into a fuller mass as the stored column deepens.
- **Dissipating** clouds have thinning, ragged bases and lose their upper lobes. Residual moisture can remain visible after lift has moved or weakened.

In the existing guide, A stores incoming supply and G stores retained condensation. Both use the same footprint and spatial fade. Their difference is a proxy for the direction of the 45 s growth and 150 s decay response. The shader blends the two departures from equilibrium continuously with a dead band of 0.06 / 3.8, before deck suppression. Very low weather coverage also attenuates G, so the difference is less reliable there. No new volume samples, textures or march loops were added. The shader reads the existing simulation without changing parcel transport, lift or wind. It cannot locate a tilted thermal core at an arbitrary altitude.

## Continuous flight

Run `node scripts/bjorli-molde-realtime.mjs --visual` with one Chrome WebGPU window. Keep the laptop open. The AS 33 Me started airborne at 2,280 m MSL at Bjorli in the June 21 strong cumulus preset at 14:00 with 48% cover, 8 kt from 140° and a nominal 2,333 m MSL base. The pilot used RGB cockpit screenshots to identify candidate clouds. It now checks for blue sky under the shaded shelf to reject bright overlapping clouds. The projection uses aircraft position, preset base, wind and camera angles. Ordinary instruments control the turn. Terrain can veto a diversion. Fixed waypoints guide navigation. No lift overlay, thermal coordinates or atmospheric sampling enter selection.

An initial attempt ended during lid-closed sleep after two unsuccessful turns. The blue-sky test was added after that attempt. Only the complete restart is counted. At 1× speed the browser flew 86.13 km in 2,036.59 simulation seconds and 2,036.43 elapsed seconds with zero hidden frames. The flight ended airborne within 500 m of Molde at 854 m MSL. Minimum clearance was 812 m. There was no landing. Sixteen scans between 130 and 550 m below base led to two turns. The first gained 29.0 m in two circles (+44.5 m energy height). The second lost 22.0 m in 0.32 turns (−5.1 m energy height). The pilot followed waypoints below the scan range. M51 had one climb in three attempts. This sample is too small to infer a change in success rate and the pilot also changed.

Chrome 159.0.8154.113 on Apple M5, 1440 × 900 cockpit, cinematic clouds. Over 121,199 intervals the median was 16.7 ms, p95 and p99 were 16.8 ms. There were 28 intervals over 40 ms and three over 75 ms, with a maximum of 183.3 ms. No reported browser errors or terrain fetch failures. This flight includes screenshot costs and is not a controlled renderer comparison.

## Independent check

Run `node scripts/m52-cloud-audit.mjs` separately. It samples modelled thermal air velocity directly below cap centres at 30 s intervals along a fixed corridor. It has no connection to flight control. Clear growth and decay cases have a supply difference above +0.10 or below −0.10. Mature samples have a difference within ±0.05 and condensate above 0.4. These bins are for analysis. The renderer uses continuous weights.

| Stage | Samples | Mean 100 m below base | Mean 400 m below base |
| --- | ---: | ---: | ---: |
| Growing | 52 | 1.80 m/s | 0.45 m/s |
| Mature | 1,349 | 1.44 m/s | −0.02 m/s |
| Fading | 105 | 0.70 m/s | 0.23 m/s |

Repeated samples can include the same cloud. These are simulated thermal components before aircraft sink, ridge lift and other contributions. At 400 m below base the stage alone is a poor predictor of lift directly underneath. Independent real-flight measurements and blind pilot evaluations would be needed to assess real-world accuracy.

## Visual and performance checks

The Vite inspection used one fixed parcel in Explorer. The four illustrative settings (condensate, supply, top above base in metres) were (0.37, 0.68, 780), (0.62, 0.62, 1140), (0.52, 0.10, 910) and (0.23, 0.01, 520). Each capture checked that one source was active with the requested amount. The fading example breaks into wisps. Growing and mature examples still share a similar underside. This fixture compares controlled stages, without simulating elapsed time. The visual target has no calibrated image metric or matched MSFS2024 capture.

Paired passes used the M51 protocol with the pre-edit shader and a shared guide and shadow atlas. The following are median cloud colour GPU times in ms across three windows per camera, M51 → M52.

| First draw | Cockpit valley | Cockpit near | Explorer valley | Explorer near |
| --- | --- | --- | --- | --- |
| M52 | 1.64 → 1.57 | 2.29 → 2.29 | 1.97 → 2.03 | 2.29 → 2.29 |
| M51 | 2.03 → 2.03 | 2.88 → 2.88 | 2.03 → 2.03 | 2.29 → 2.29 |

No repeatable regression appeared in those views. These timings exclude other passes. Captures and the temporary paired Vite harness remain under ignored local storage.

Run `node --test tests/m52-*.test.mjs tests/m51-*.test.mjs tests/m50-*.test.mjs tests/thermal-*.test.mjs` and `npm run build -- --outDir tmp/m52/build`.
