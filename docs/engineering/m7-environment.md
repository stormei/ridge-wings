# M7 · Environmental lighting at Bjorli

[Decision and rollback](adr/0023-environment-light.md) · [Lighting research](research/LIGHTING_AND_SHADOWS.md) · [Visual scenarios](VISUAL_QUALITY_CRITERIA.md)

## Scope and reproducibility

The flight renderer shares this change across sites. It applies to scenery receivers using the cloud shadow plugin, daylight forest meshes and impostors, and existing near shadow casters. The foliage transmission model needs botanical optics. Local canopy filtering needs the resident crown field. Switching an airport does not supply missing data or replace its assets. Aircraft, cockpit, water shaders, weather, draw distance and density settings are unchanged.

Run with Node 22.23.5. Use the Vite production build with matching public files and local ENLB geometry and material packs. Use a new ignored label for each run. The review driver pauses physics. Its recording and the 80 second timing replay are separate. Run the runway variant with the runway route and the additional --runway-five flag.

```sh
flags="--terrain-flight --probe-bands --exterior-queue --terrain-v2 --terrain-m2 --terrain-m3 --terrain-m4 --terrain-m5 --terrain-m6"
node scripts/bjorli10-lowpass.mjs "$build" "$label-visual" forest --takram $flags
node scripts/bjorli10-lowpass.mjs "$build" "$label-forest" forest --takram --sustained $flags
node scripts/bjorli10-lowpass.mjs "$build" "$label-runway" runway --takram --sustained --runway-five $flags
node scripts/m140-validation.mjs "$build" "$label-live" --native $flags
node --test tests/babylon-sky.test.mjs tests/babylon-scenery-shadows.test.mjs tests/babylon-cinematic-*.test.mjs tests/babylon-lighting.test.mjs tests/te6-*.test.mjs tests/m7-*.test.mjs tests/m3-visual-ground.test.mjs tests/m139-lighting.test.mjs tests/cinematic-canopy.test.mjs
```

133 focused checks passed. The hardware reference was a 16 GB Apple M5 MacBook Air, Chrome 159.0.8154.113 WebGPU at 1280 × 800, native resolution. The [pacing criteria](p0-frame-pacing.md) include at least 59.5 fps, P99 at most 17.5 ms, at most 0.5% of intervals over 25 ms, no interval over 50 ms and no ten-second window below 58 fps.

## First comparison

The control te51b used the same airfield data. In the first candidate te52 the near canopy brightened slightly, with a stronger change in the darker birch pixels. Forest frame 195 had mean display luma 73.96 → 76.09 over the spruce and 51.89 → 53.18 around the roots. This was a modest change. The 80 s forest replay at 59.565 fps failed on misses and a maximum gap of 66.8 ms. Build activity during this intermediate run is a possible confounder. The control runway also failed, so a slow frame cannot automatically be attributed to M7.

The subsequent draft te52b restricted the crown change to the cinematic shader. The revised te52c uses it across daylight variants. No render scale or population budget was changed.

## Image checks

Compare native PNGs from the separate visual runs. The rectangles below are x, y, width and height in pixels from top left. Report mean display luma using 0.2126 R + 0.7152 G + 0.0722 B on 8-bit output. This is a screen comparison, not a radiometric measurement. Weather, foliage movement, raster sampling and texture arrival may differ slightly between runs.

| Frame and approximate subject | Rectangle | te51b | te52c |
| --- | --- | ---: | ---: |
| 195 spruce | 410,230,210,260 | 73.96 | 77.79 |
| 195 forest floor and roots | 330,622,460,130 | 51.89 | 55.90 |
| 450 birch | 560,314,200,126 | 88.89 | 91.58 |
| 450 open ground | 880,566,300,142 | 76.63 | 77.08 |
| 450 sky | 580,16,160,80 | 139.58 | 139.63 |

The spruce crop's tenth and ninetieth percentiles moved from 35.12 and 106.08 to 36.71 and 115.82. The wider range comes mainly from stronger highlights. Lower branches read more clearly. Yellow-green broadleaf crowns, straight boughs and simplified silhouettes remain apparent. This comparison does not establish a match to MSFS 2024. No new meshes, materials or external assets were imported.

## Frame delivery

All rates below use the complete session, including slow intervals. Short scripted replays are distinct from live flight. No discrete GPU, hour-long endurance, calibrated photometry or full weather sweep was tested.

| Session | FPS | P99 ms | Max ms | Intervals over 25 ms | Worst 10 s FPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| te51b forest | 60.002 | 16.8 | 16.8 | 0 | 60.0 |
| te51b runway | 59.265 | 33.2 | 83.3 | 50 | 58.0 |
| te52c forest | 58.140 | 33.3 | 66.7 | 143 | 51.0 |
| te52c runway | 58.253 | 33.3 | 300.0 | 110 | 56.4 |
| te52c live | 58.892 | 33.3 | 83.4 | 55 | 55.0 |
| te52c forest after cooldown | 60.002 | 16.8 | 16.8 | 0 | 60.0 |
| te52c runway after cooldown | 59.940 | 16.8 | 33.4 | 5 | 59.7 |
| te52c live after cooldown | 59.130 | 16.8 | 250.0 | 24 | 56.5 |

The initial te52c runs started and ended with fair thermal status. The two 80 s replays each passed after over a minute of idle time, starting nominal and ending fair. The 63 s AS 33 Me live flight first covered 2.32 km and missed frame pacing. The repeat after 65 seconds idle also failed, despite meeting P99 and native resolution. It averaged 58.34, 59.81 and 59.24 fps across the three camera legs. Lid open on AC for all runs. The variation is consistent with load sensitivity, but repeated runs alone cannot isolate heat, graphics cost or streaming. The shader work remains experimental. Do not claim sustained live 60 fps. Profile the first exterior leg before considering further rendering passes.

Ignored evidence is under tmp/bjorli10 with labels m7base51visual, m7base51forest, m7base51runway, m7cand52forest, m7cand52cvisual, m7cand52cforest, m7cand52crunway, m7cand52cforestcool and m7cand52crunwaycool. The live reports are in tmp/m140/m7cand52clive and tmp/m140/m7cand52clivecool.

## Other sites

`node scripts/forest-sites.mjs tmp/p1/te52c lighting52c molde schanis` exercised the ordinary high-altitude free flight entry at Molde and Schänis. Both displayed the landscape, loaded the botanical packs and reported hardware WebGPU without browser errors. This covers distant forest rendering. It does not validate near shadows at every airport.

The separate 20 s station replay used the visual command with route station and label m7station52c. Three inspected frames showed no conspicuous roof shadow striping. Some foundations and distant structures still have weak contact. This was a qualitative check, without a matched station control.
