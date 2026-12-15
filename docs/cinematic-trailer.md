# Cinematic trailer

Launch **Cinematic trailer** from the landing page, or **Play cinematic trailer · Clear Skies** from Flight setup → About. Original and Alex showcases remain separate.

This is a live-rendered cinematic, not an exported video. It uses the original Clear Skies recording and its existing attribution, the shared current environment and water renderer, aircraft materials and wing flex, and adaptive cloud-resolution budget. No higher texture or ray-marching settings were introduced.

Timeline (seconds):

- 0–40: original balloon panorama and opening titles.
- 40–64: JSBSim LS8 cloud-edge tracking shot.
- 64–88: JSBSim ridge turn.
- 88–106: terrain-clearance-checked JSBSim slope flyby.
- 106–160: JSBSim Moldefjord flight and choreographed camera.
- 160–195.03: original scripted sunset finale and closing title.

Music time controls cuts; actual media duration scales the timeline. This is an editorial first cut, not automatically beat-synchronised. Cameras, balloons, companions and the sunset finale are choreographed; it is not a full autonomous soaring flight. The game thermal engine is unchanged.

The trailer uses display-rate updates for tracking shots instead of the original scenic 32ms frame gate, so it can cost more rendering time despite retaining the adaptive cloud budget. Performance has not been benchmarked across hardware.

Tests: `node --test tests/showcase-trailer.test.mjs tests/showcase-director.test.mjs tests/showcase-action.test.mjs tests/showcase-flight-dynamics.test.mjs tests/showcase-music.test.mjs`.
