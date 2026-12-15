# Discover RidgeWings — fourth showcase

Launch from the landing page's **Discover RidgeWings** button or Setup → About → **Discover RidgeWings · Graphics & features**. The three previous showcases remain separate.

Nine shots cover the balloon panorama, Arcus and AS33 introduction, mountain turn, Moldefjord panorama, slope flyby, volumetric clouds, overhead fjord water, the AS33 Me electric motor deploying and starting, followed by powered flight and sunset branding. Captions dissolve after roughly ten seconds to leave the view clear. The final brand card remains to the end.

Uses the original Clear Skies soundtrack and existing attribution. Full duration is about 3m15s; cuts scale to decoded media duration. This is an editorial first cut, not beat-detected editing or an exported video.

The main aircraft shots reuse JSBSim; cameras and the sunset finale are choreographed. Feature captions describe existing capabilities, not professionally validated simulation. No changes to gameplay physics, thermal behaviour, graphics settings or source assets. Shared current environment, water and aircraft rendering are used, with the existing adaptive cloud budget; hardware performance is not benchmarked.

Run `node --test tests/showcase-discover.test.mjs` for timeline, caption and camera-pose isolation checks.


The homepage **original showcase** also introduces the AS33 alongside the Arcus, follows it over the valley, and includes a 24-second electric-motor scene ending under power. **A Flight over Romsdal** includes the AS33 flying and motor takes too. The AS33 also has its own 21-second Blender topology-to-clay-to-finished-model reveal, matching the Arcus intro. The technical showcase loop grows by 57 seconds; its looping music continues independently. The older cinematic, trailer, action and Discover edits keep their existing music endpoints and make room for the motor cycle by adjusting intermediate cuts.

The motor uses the existing AS33 Me model and ElectricDrive simulation, including JSBSim thrust and mast drag. The shaft spins only after full deployment, and stays running through the end of the scene. Motor timing follows each scene's clock, so pauses and seeks preserve the sequence. Run `node --test tests/showcase-as33.test.mjs tests/landing-edit.test.mjs` for the new sequence and camera checks.


AS33 aircraft are shown without a pilot in the showcase and flight views. The authored seat and pedal geometry are retained.
