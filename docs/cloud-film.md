# Cloud edge

Open **Cloud edge · 20 s** from the homepage or use [the direct flight link](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&cinematic=clouds) on the default Vite server. Escape returns home. The closing frame offers Replay and Flight setup. Browser autoplay rules may require a click for flight audio.

The film runs in the production Bjorli game with the AS 33 Me, normal weather sampling, terrain streaming, instruments and WebGPU cameras. It replaces the separate showcase player. The original landing films, Romsdal, Trollveggen preview, trailer, Discover and action edits retired with that player. The planner and simulator still use shared scenery code under `src/showcase`.

The 2,400 JSBSim steps start after the usual departure checks and ten warmup frames. The aircraft starts 620 m west and 265 m north of Bjorli, 36 m above the nominal condensation level of the strong cumulus profile. The film sets 60% cover and adds a local condensation guide to the game's thermal cloud field. The pilot feedback controller uses bank, pitch, indicated speed, sideslip and body rates. Three scripted gusts add vertical and lateral air velocity before integration. Takeoff, propulsion and landing are outside this sequence.

The opening wing view cuts to the normal cockpit at 3.5 seconds. The cockpit retains its head motion with extra camera vibration and a glance into the turn. Reduced motion disables the extra movement. At 16 seconds the camera pulls away from the forward quarter. The simulation stops at 20 seconds. The flight clock caps long frame gaps and pauses in hidden tabs, so elapsed wall time can exceed 20 seconds. The film skips user flight recording and weather preference writes. Scenery availability and evolving cloud detail can vary between runs.

## Verification

- Run `npm run dev` and inspect the menu, exterior view, cockpit, cloud base and closing frame in WebGPU Chrome. Check that `#game` reports `data-film-time="20.000"` at the end. Check Escape, Flight setup and regular Bjorli free flight separately.
- Run `node --test tests/cloud-film.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs tests/as33me-v1.test.mjs tests/as33-pilot-fit.test.mjs tests/landing*.test.mjs tests/showcase*.test.mjs`.
- Run `npm run build`. The headless checks exercise timing, cue signs, camera targeting, AS 33 flight models and reusable components. They do not evaluate cloud appearance.
