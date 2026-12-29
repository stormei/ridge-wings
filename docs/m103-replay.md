# M103 · Flight analysis

`/flight-analysis.html` now draws recorded terrain, the aircraft marker, the thermal core and replay ribbons through the Babylon scenery layer. The controller uses the same right-handed perspective as the forest viewer. Orbit, zoom and pan remain available. Fitting a saved flight includes the full terrain and track. Thermal turn framing includes the drifting core.

The terrain snapshot keeps its north-first vertex rows and original triangle split. Once imagery has loaded, the UV stream and painted map update without reconstructing the elevation geometry. The WGSL ribbon shader retains CSS pixel line widths, per-vertex tint, opacity and dash lengths in metres. The old source lights were ignored by the flight renderer. The existing Babylon sun and fill still provide scene lighting.

Storage, replay sampling, graph, thermalling comparison, feedback and JSON export formats are unchanged. Switching flights releases the previous terrain, tile map and path resources. Leaving the page cancels pending redraws and drops stale imagery completions.

## Verification

Run `node --test tests/{m103-replay,flight-recording,babylon-materials,advanced-thermalling,thermalling-replay-cues}.test.mjs`. All 33 checks passed, including a 21,600-sample route with 32-bit indices.

Headless Chrome on macOS at 1056 × 680 ran the Vite analysis page with two synthetic Bjorli recordings in an isolated IndexedDB and locally supplied test imagery. Checked flight switching, orbit, zoom, fit, playback, the advanced thermalling ribbons and core marker, core-aligned mode, graph seeking, return to 3D, JSON download and navigation away. No existing user recordings or live imagery services were used.
