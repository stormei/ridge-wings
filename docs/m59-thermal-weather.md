# M59 · Thermal weather with native Takram cloud density

At Bjorli, Soaring weather in flight and Explorer uses the native Takram cloud layers, weather texture, curl, erosion, scattering and ray schedule. Takram Vanilla remains the unmodified optical comparison. Weather profile keeps its regional shader. Use `?location=bjorli&aircraft=as33me&preview=cockpit&cloudMode=soaring`. Append `&scenery59=0` for M57 or `&scenery58=1` for the experimental M58 volumes. Explicit M57 and M58 comparisons take precedence over M59.

## Condensation

The existing 19 km square guide follows the observer in whole texels. Its 192² RGBA8 weather variant stores sheared crown moisture, base moisture, column depth in 8 m increments and incoming supply. Each column takes the strongest of the two moisture samples across sources. The two endpoints move with the simulated parcel. The renderer interpolates the influence with height, fades it before the simulated top, and compares supply with stored condensate. Ridge and training sources without a supply history have zero trend. This field modifies the probability of condensation in the native two low layers. It never directly assigns optical density or forces an ellipsoid into the volume. It fades at the guide boundary and in overcast air. Ambient clouds can remain without lift. The renderer uses the local forecast base and limits only the thermal contribution by the parcel depth. Adjacent sources can still exchange ownership.

The eye, mirror and shadow passes share that function. M59 omits the M58 volume worker and the M57 roof and activity convolution. In adaptive low quality, the thermal path uses the 38% temporal scale introduced for M58 in place of 34%, about 25% more new rays at this setting. Other tiers retain the existing targets. Vanilla keeps its original budget. No flight, lift or weather integration code changed. This is a visual moisture response, not a measured forecast of climb rate.

## Verification

Run with Node 22 and the existing M42 route archive. Each replay uses the M36 cockpit test server hook that advances weather with the recorded poses and refreshes the cloud sources during inspection.

```sh
node scripts/m36-route.mjs --m59=control --timing
node scripts/m36-route.mjs --m59=final --timing
node --test tests/m{39,40,43,47,48,49,50,51,52,53,57,58,59}*.test.mjs tests/*cloud*.test.mjs tests/babylon-{sky,temporal}.test.mjs tests/*thermal*.test.mjs
npm run build -- --outDir tmp/m59/build
```

The archived Bjorli to Molde track covers 80.305 km in 2,396 cockpit poses with 160 weather fields. This is an accelerated WebGPU replay at one pose per simulated second. The map shows POSITION LOST in this inspection mode. In the separate running AS 33 Me check near Bjorli, the map displayed normally. Reports go under `tmp/m59/`.

Apple M5, Chrome 159, 1440 × 900, cinematic with a 720 × 450 cloud target. Measured frame intervals in milliseconds.

| Profile | Median | p95 | p99 | Peak | >25 ms | >40 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| M57 | 16.7 | 33.3 | 33.4 | 83.3 | 181 | 13 |
| M59 | 16.7 | 33.3 | 33.4 | 66.6 | 205 | 11 |

The M59 run logged 2,391 guide updates and active shader coupling. Neither replay reported a browser error. A single pair cannot establish GPU cost or performance parity, especially under adaptive low quality. The 215 focused tests passed. The 22 atmospheric sources and two frozen benchmark files matched the M51 hash list. Tests exercise moisture, source shear, fading supply, a mixed ridge and thermal field, and optical equivalence after weather insertion. They do not establish how often real pilots can find lift by eye.

The production bundle built successfully. The 1800 × 900 live flight check covered cockpit, chase rotations and 38% / 53% cover. A separate fixed-clock comparison in Explorer and cockpit used two poses at 38% / 52% cover, 1440 × 900 with 720 × 450 history and 180 × 113 fresh rays. The same uploaded guide peaked at 217/255 with shader coupling 1 for Soaring and 0 for Vanilla. The matched views retained similar silhouettes with local changes in shade. Some bases still look flat or too dark, particularly under larger banks.

## M59 follow-up · cloud bases and visual navigation

The [AS 33 Me cockpit footage at 0:06–0:08](https://youtu.be/NfgJzPyXHTs?t=6) guided the broad, pale transition toward the sun. Soaring now returns more diffuse light on low, partially transmitting folds. The view and solar directions set the angular response once per ray. Local extinction, normalized height and the existing sunward optical depth vary it along the ray. This is an approximation to multiple scattering. It adds no samples, passes or ray steps. The cockpit and mirror share it. Camera exposure, canopy, aircraft and atmospheric physics remain unchanged.

A replenished column retains a more connected foot. When supply falls behind stored moisture, the foot opens unevenly using the existing weather texture. The supply difference has a small dead band for RGBA8 quantization. An ambient or ridge cloud can still look promising. A visible base cannot guarantee lift.

Run `node scripts/bjorli-molde-realtime.mjs --visual` for a continuous JSBSim crossing. The test pilot looks for a shaded shelf with a bright crown and blue sky below it. It accepts a brighter shelf if its red channel is below 145 and at least 58 levels below the peak. It estimates range from the configured base and corrects for wind. The pilot uses flight instruments and waypoints for navigation. Terrain can veto a diversion. Only cockpit pixels select lift targets, and only within 130–550 m below the nominal base. Arrival means passing within 500 m of Molde while airborne.

### Continuous crossing and final lighting check

The 1× air start at 2,280 m MSL used 48% cover, wind from 140° at 8 kt and strong soaring weather. Chrome 159 WebGPU at 1440 × 900 flew 85.49 km in 2,044.54 simulated seconds and 2,045.47 wall seconds. The flight ended 499.5 m from Molde at about 592 m MSL with no hidden frames or browser errors. Across 118,001 frames, median / p95 / p99 were 16.7 / 16.8 / 33.4 ms. There were 214 intervals over 40 ms, with a maximum of 383.3 ms. This run included screenshot capture and concurrent reference viewing.

Eleven scans selected two targets. Two circles at the first cost 12.1 m of altitude (0.2 m of energy height). The second triggered the loss cutoff after 6.8 s (22.0 m lost). Neither produced a useful climb. The final report records both turns. The interim turns file previously lagged until the next scan, so the harness now also writes it at completion. Reaching Molde does not establish cue reliability.

The continuous run used the updated moisture response and an earlier, weaker diffuse fill. Final sunward lighting was checked separately in Explorer and cockpit at 38% and 52% cover with three fixed poses per mode. Bases appear paler and less blue. Some overlapping banks retain a second flat shelf. The visual comparison is qualitative and the Alps footage is a lighting reference only.

The final matched replay compared the pre-follow-up M59 shaders saved locally with the revised M59 shaders, both with Soaring enabled. It used the M36 timing harness with a local Vite transform for the control, separate from the M57 comparison above. After interrupted attempts, the complete pair logged 2,396 poses, 160 weather fields and 2,390 guide updates each, with no browser errors. At 1440 × 900 cinematic, median and p95 were 33.4 and 66.7 ms in both. The p99 changed from 99.9 to 83.4 ms and intervals above 40 ms from 997 to 960. Both runs were slower than earlier measurements. This pair cannot establish absolute performance parity or attribute stalls to a particular subsystem. All 216 focused checks passed. The completion-time turns file write was syntax checked after the crossing.
