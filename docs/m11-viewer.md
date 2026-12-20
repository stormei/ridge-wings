# Bjorli scenery review

Start `npm run dev` and open [Bjorli scenery review](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=valley). The opt-in route uses the same Babylon WebGPU scene and paused AS 33 Me cockpit replay as the [M9 visual checks](m9-validation.md). It loads no new assets. The review controls do not write positions or control commands to JSBSim.

## Compare views

- Switch between six fixed viewpoints. Let the tile requests, vegetation and lighting settle after each jump. AGL is eye height in metres above CPU contact terrain at the viewpoint, independent of the active imagery level. Heading runs clockwise from north. Positive pitch looks up.
- Landscape places the camera five metres ahead of the airframe origin along the view direction. Cockpit restores the replay seat offset at the same eye position. The camera moves with the selected pitch. The aircraft is level in cockpit mode. A changed aircraft origin can change nearby streaming decisions.
- Change local time in 15-minute steps. The date is June 21, 2026. The viewer requests high trees, low clouds and no lift guide. Clouds, asynchronous imagery and temporal sampling can still vary between captures.
- Trees changes visibility immediately. Terrain detail and Forest detail reload the chosen view using `terrainRealism=0` and `forestRealism=0` for the previous treatment, respectively. Reset view restores the current preset and 14:00, preserving station and layer selections.
- Copy link includes the preset, station, height, heading, pitch, time and layer settings. For reproducible captures leave the simulator's lens zoom unchanged. H or a double-click on the canvas toggles the panel. Append `&clean=1` to open with controls hidden, or `&view=cockpit` for the cockpit station.

| sceneryreview | East m | South m | AGL m | Heading ° | Pitch ° |
|---|---:|---:|---:|---:|---:|
| valley | −620 | −265 | 213 | 122 | −10 |
| runway | −338 | −211 | 4 | 122 | −5 |
| forest | −1500 | −100 | 70 | 180 | −11 |
| canopy | −1150 | 164 | 37 | 60 | −15 |
| ridge | −3200 | 1050 | 269 | 201 | −13 |
| alpine | −650 | 5050 | 130 | 240 | −9 |

The runway follows the existing mapped heading. The other anchors include a forest cell near (−1500, 100), steep terrain near (−3300, 1300) and a bare or sparse cell near (−900, 5200). Coordinates follow the [local frame](foundation-engineering.md). Presets are inspection viewpoints. They do not establish safe flight paths or exact tree locations.

## Checks

Run `node --test tests/m11-viewer.test.mjs` to exercise URL round-trips, bounded values, missing ground, both camera stations, headings and the 14-value replay contract. In browser captures, `#game[data-scenery-review="forest"]` indicates that the forest pose was submitted. Check streaming separately before sampling the image. Use `#scenery-review [data-preset="ridge"]` to change viewpoint without reloading. Review terrain and vegetation at matched times and camera angles. Keep browser checks short.
