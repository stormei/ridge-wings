# M13 · Norwegian landscape, photographic fidelity and environmental depth

M13 is enabled by default at Bjorli. [Open the review scene](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&viewtrack=replay&sceneryreview=village) after starting Vite. Switch **M13 · Landscape depth** off to compare with M12, keeping M12 detail and both M11 treatments on. The scene reloads at the same pose. H hides the panel. The three new camera positions bring the viewer to 15 landscapes and a cockpit inspection.

| View | East, south in m | Height AGL | Heading, pitch | Inspection |
|---|---|---:|---|---|
| Farm | −431, −709 | 39 m | 207°, −21° | Road edge, vegetation, eaves and roofs |
| Bend | −136, −217 | 14 m | 111°, −16° | Close channel, margin fade and tree crowns |
| Pass | −2640, 840 | 560 m | 116°, −16° | Hillside shelter, distant lake and forest depth |

## Scope

- [Photography](m13-imagery.md) uses the existing z18 aerial source. The ENLB centre tile at z19 was unavailable. The local reconstruction improves contrast and blends scanned ground detail without adding survey resolution.
- [Vegetation](m13-flora.md) retains the placement sampler, shapes near branches, grass and heather, and separates species colours. The ground plants add triangles.
- [Water](m13-river.md) uses the existing classified water grid to build a translucent channel mesh. Its animated chop is illustrative. The grid cannot establish exact banks or flows.
- [Lighting and settlements](m13-depth.md) use terrain-based sun occlusion at standard quality and add local contact shading, chimneys, eaves, road draping and roadside guide posts. Building details and posts are inferred from the mapped layout.

The imagery, vegetation and channel specialists owned separate files. The lead integrated lighting, roads, settlements and the viewer. An independent verifier checked image pairs and the aircraft diff. No change to either AS 33 variant, JSBSim data, fixed step, simulated weather or wheel contact. The sole game.js change passes the existing camera and sun direction to the Bjorli scenery.

## Checks

```sh
node scripts/m11-geography.mjs
node --test tests/m13-*.test.mjs tests/m12-*.test.mjs tests/m11-*.test.mjs tests/bjorli-*.test.mjs tests/*vegetation*.test.mjs tests/terrain-grid.test.mjs tests/terrain-stream.test.mjs tests/terrain-tile-loader.test.mjs tests/scenery-polish.test.mjs tests/babylon-ridge-light.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m13-production
```

The geographic audit returned 29,943 accepted tree samples at the same positions across 160,000 points. Focused tests passed 173/173. Foundation passed 169 simulator, 160 Babylon, 42 water and 8 LS8 tests, plus the water type check. These groups overlap. The production build passed. Extended browser performance and endurance tests stayed paused. There are no claims about frame rate, memory drift or streaming latency.

## Short visual checks

Apple M5 MacBook Air, 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108, Babylon WebGPU, Node 22.23.5. Local Vite with the pre-existing interface edits present. Captures use 1440 × 900 at scale 1, high trees, low clouds and 21 June 2026. The M12 reference uses the current build with scenery13=0 so both sides share the viewer and inspection path. The previous engineering checkpoint is 3bdca5a. No historic binary was replayed.

With Vite running, replace DIRECTORY with the folder printed by the first command. Keep images in ignored storage. The last two commands check a small selection at low sun and in cinematic mode.

```sh
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m13
node scripts/m11-compare.mjs tmp/DIRECTORY --m13
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m13 --time=20.5 --views=pass,valley
node scripts/m11-views.mjs http://127.0.0.1:4173/ --m13 --cinematic --candidate --views=village,river,grove,ridge,cockpit
```

The gallery checks settings, pose, seven terrain levels, feature flags, browser and hardware. Each pair must have no recorded errors, pending vegetation, failed tiles, fallbacks, active loading, outstanding height work or blends. The M13 candidate must have populated both terrain shadow grids. A visual review is still necessary. The initial Village reference showed a coarse polygon covering part of the road despite passing the idle check. A fresh standalone pair with an extended wait replaced that reference. This capture workaround does not rule out transient artifacts after jumping the camera.

Independent review passed readiness and matching checks for 16 daytime pairs at 14:00 and two evening pairs at 20:30 (Pass and Valley). The replacement Village pair cleared the visible polygon artifact and showed more continuous roads, roof trim and finer verges. All 16 gallery pairs decoded in Chrome. The keyboard slider and single and split view controls worked. Five additional cinematic views passed as candidate-only checks.

The evening Pass showed stronger separation of lit and shaded slopes. Lower-half encoded luma standard deviation rose from 16.25 to 18.74 at Pass and from 22.83 to 23.15 at Valley. Daytime Ridge fell from 10.05 to 9.43 and still looks mottled. These values describe contrast only. Soft imagery behind buildings, coarse junctions and a conifer appearing inside the channel remain visible. Static captures cannot establish how these features hold up in motion.
