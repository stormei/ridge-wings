# Flightline AS 33 Me · D-KLME v1.2

[Start a flight at Bjorli](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me) or [inspect the live panel](http://127.0.0.1:4173/aircraft/as33-me/view.html#dashboard) with the Vite server running. The game, planner and showcase use `AS33-Me-electric-v1.glb` under the existing `as33me` aircraft ID.

## Using the cockpit

Press **C** to enter the cockpit. The pilot camera looks 8° down with a 69° nominal horizontal field of view. Select **Wide** for the previous 20° down and 77° field of view. These are visual estimates from the horizon and panel framing. Narrow windows retain the simulator's aspect limit. Use **Cockpit views** at bottom left to lean in to the CU-34, side consoles, window, pedals, harness or another instrument. **Home** returns to the pilot view. Flight continues while looking at controls. Hover for a label. Click buttons and switches. Turn a dial with the wheel. Shift reverses a step. Drag empty space to look around.

| Group | In the simulator |
| --- | --- |
| Flight controls | Drag the grip for pitch and roll. Hold or drag either rudder pedal. Releasing the pointer centres the input. Keyboard and gamepad take precedence. |
| Left console | Click or scroll the flap handle through eight detents. Drag the blue airbrake or click for full travel. Scroll the trim control or green trim paddle. The yellow toggle uses Flightline's tow command. |
| Right console | Click the gear lever. Scroll the backrest and seat adjustment to move the pilot eye. Drag the air outlet to aim it. Click or scroll for flow. The harness buckle moves its release bar. |
| Water ballast | Click or scroll the schematic when stationary on the ground to add or remove a quarter load. The three switches control the outer pair, inner pair and tail. The tail also drains with the inner pair. The simulation starts dry. |
| Canopy | White paddles open and close the canopy. Click, drag or scroll the side pane. Each red handle arms a separate simulated release. Both together remove the canopy and attached panel until restart. |
| Instruments | The two mechanical hands and compass follow live flight data. Click the V8 face for netto, the centre key for another page, and the outer keys to change MacCready. |
| LX9070 | The map opens the larger flight panel. The four encoders and eight keys operate the same device. Hold key 4 for four seconds to switch off. Press it to restart. Stick buttons send page, mode and softkey commands. |
| ACD-57 | Select volume, channel, transponder or barometric setting with the top keys. Turn the concentric knobs. Click the display to exchange frequencies. In XPDR mode the inner click advances a digit. Hold PTT on the stick for TX. |
| Electrical | The two selectors connect the flight and COM buses to main, reserve or off. The centre buttons switch each source. The breakers isolate the radio and motor controls. The panel toggles run timed wing cleaning and the anti-collision lamp. |
| CU-34 | Use the red starter on the lower module to deploy or stow. Drag the lever or turn the encoder for power. Click the screen or encoder for the second page. The red stop above the compass isolates the drive and clears commanded power. A second click resets it. The small mirror looks aft at the motor. |

The inspection page uses a test flight at Bjorli with adjustable readings. Its **Test inputs** drawer also controls the exterior animations. Press **H** to hide or show the tools.

## Simulation boundaries

These are Flightline behaviours for a visual simulation. Equipment logic and switch assignments are approximations. The COM, transponder, PTT and receiver volume are local instrument states without a radio network, live microphone or ATC service. The standby supply, harness, wing cleaning, vent, rear-view mirror and canopy release are simplified. The mirror renders the aircraft against the flight reflection cube, with a fixed sky colour in the inspection viewer. The release hides the assembly and disconnects the instruments. There is no detached canopy trajectory. The 40 + 40 + 3 L ballast groups, station positions and drain rates are gameplay estimates. The physical water load affects five JSBSim point masses. LX performance settings are pilot inputs. The electric drive uses Flightline's existing thrust, mast drag, RPM and charge model.

## Asset provenance and checks

Flightline 1.2 is a simulator variant. The approved v1.0 archive remains separate. The source master GLB hash is `0b311b4945b8dadbd03fadd700b21cf4a7baf626680050b725ae0a97e9d417d6`. The simulator's packed scene is `aircraft/as33-me/AS33-Me-electric.blend`. The flight GLB has 347,736 triangles and 24 animation clips. The propeller disc and the yaw string bring the aircraft total to 349,018 of the 350,000 triangle budget.

The authoring script takes the two **previous flight files** from commit `c4ddfca`. It keeps the original pivot hierarchy and animation channels. It reshapes the liner and cushions, adds two rolled sill seals, bevels hardware, doubles the circumferential samples on 18 turned parts, finishes the inboard face of the canopy rim and builds the carbon maps in Blender. It checks seal clearance at frames 1 through 82. The profiles, surface roughness and light levels are visual estimates.

To rebuild in isolation, run the following from the simulator root with Blender 5.2.1 on the path. Inspect all three results in the new output directory before replacing the simulator copies. Keep the GLB and visibility data together. Any change to mesh vertices or their ordering requires a new bake.

```sh
stage=$(mktemp -d)
mkdir "$stage/output"
git show c4ddfca:aircraft/as33-me/AS33-Me-electric.blend > "$stage/base.blend"
git show c4ddfca:aircraft/as33-me/AS33-Me-electric-v1.glb > "$stage/base.glb"
blender --background --factory-startup "$stage/base.blend" --python-exit-code 1 -P scripts/as33me-v1-cockpit.py -- "$stage/base.glb" "$stage/output"
blender --background --factory-startup --python-exit-code 1 -P scripts/as33me-v1-visibility.py -- "$stage/output/AS33-Me-electric-v1.glb" "$stage/output/master-visibility.bin"
blender --background --factory-startup "$stage/output/AS33-Me-electric.blend" --python-exit-code 1 -P scripts/as33me-v1-pack.py
```

## Lighting and materials

- A weather-dependent sun and a diffuse sky light cast shadows into the cabin. The close sun shadow volume is centred between the pilot and the pedals. Exposure follows the actual viewing direction. Bright and shaded views have different adaptation speeds.
- The 1280 × 1024 RGBA16F atlas stores contact within 42 mm, incoming daylight, indirect light and its red/blue bias. Blender traces 48 directions on ten panel surfaces. It caches two diffuse bounces per triangle side, with 12 cosine samples per bounce and estimated mean albedos. The other receivers use paired 16-bit daylight and bounce values. The packed scene includes the atlas and an exact copy of the compressed sidecar. Missing gzip stream support leaves the authored occlusion in place.
- A 512 × 512 twill tile repeats eight times across the panel UVs. One channel describes fibre orientation, another controls resin roughness. Fine detail fades as it approaches pixel size. Leather grain and highlights on the grip and seat use part coordinates. The existing stitched maps follow the new cushion profile.
- The mechanical pointers cast direct shadows and move the soft occlusion on the dial. The seven instrument covers use separate curvature, gasket shading and reflectivity. The four independently powered screens vary their backlight, contrast and black levels with illumination, sun incidence and viewing angle. Reflected rays use a fitted ellipsoid and the cockpit capture depth. Canopy marks are most visible in grazing sunlight. These are real-time approximations. See the MSFS 2024 SDK notes on [occlusion](https://docs.flightsimulator.com/msfs2024/flighting/models-and-textures/modeling/aircraft/cockpit/textures/ambient-occlusion/) and [translucent surfaces](https://docs.flightsimulator.com/msfs2024/flighting/models-and-textures/modeling/aircraft/cockpit/textures/translucent-elements/).
- The weather probe uses 256 px faces and a one-second update interval in the cockpit. Add `&reflectiondetail=128` to the flight URL for 128 px faces and 1.5 seconds on slower hardware. Interior reflections update one face at a time. Capture interval and crossfade shorten as the pilot turns or the glider banks. Weather captures take priority.
- The 320 × 460 multisampled motor mirror uses a virtual viewpoint just above the shoulder. Its 74° field of view and limited eye parallax approximate a convex mirror. The depth range keeps the closed skin visible.
- In flight the Me cockpit uses four subpixel offsets alongside MSAA. The HDR history is reprojected in aircraft coordinates within 2.05 m of the eye. Prior depth and neighbourhood checks reject moving surfaces. The scene outside the aircraft keeps its existing treatment. Use `&metaa=0` to disable it and `&perf=1` for frame diagnostics. GPU timings require WebGL disjoint timer queries.

### Dashboard clarity

On high-density displays the game can draw the AS 33 Me cockpit at the viewer's density (up to 2×). The world retains its independent adaptive scale. At native density the cockpit uses 4× MSAA without temporal jitter. The physical acrylic samples native colour and depth while shading at scenery density. The final HDR pass combines pane coverage and the native cockpit before tone mapping. The solar visibility probe reads the same combination. The presentation canvas omits redundant MSAA on the full-screen quad.

Automatic mode requires three consecutive one-second windows at 59 FPS or higher with the world at maximum scale. A window below 58 FPS releases the extra pixels before the normal scenery budget reacts. It waits 45 seconds before trying again. A resize or view change restarts qualification. The native path requires the volumetric compositor and the cockpit view. It does not apply to fixed 1080p tests, XR or other aircraft. Use `&meretina=1` to force the native foreground for inspection, or `&meretina=0` for the previous path. Forced density can cost FPS. On the flight canvas compare `data-me-panel-scale` with `data-render-scale` to see the actual foreground and world settings.

At reduced density, the Retina path samples dial printing and live displays up to half a mip level finer, using the same texture lookup. The temporal filter stabilizes fine detail. Native density, chase view and the diagnostic mode with the filter disabled use the ordinary texture level.

At the ordinary game density the flight camera moves the cockpit sample by a fraction of a pixel each frame. The temporal filter subtracts that deliberate shift from the history lookup. A fixed head position now samples the same resolved texel through the four phases, even when the aircraft banks. Actual head movement, zoom, depth rejection and moving-pointer checks still apply. A small contrast correction on the current sample reuses the four existing neighbours and stays inside their colour range. This adds no texture reads or render passes. The filter runs only in the Me cockpit.

To check, compare **Dashboard** and **Pilot** in free flight and in the HTML viewer at the same window size. Look at D-KLME, the radio digits, LX9070 footer and airspeed ticks. Pan slowly across the gauges, change view and resize. Use `&metaa=0` on a diagnostic launch to bypass the cockpit filter. Check a transition to chase view and back, and confirm that the world stays at its adaptive 1–1.5× cockpit scale. Run `node --test tests/as33me-v1-rendering.test.mjs tests/as33me-v1-optics.test.mjs tests/render-scale.test.mjs tests/authored-transmission.test.mjs tests/sun-glare.test.mjs` to check sample alignment, camera transforms and render-scale behaviour.

## In-flight rendering cost

The Me draws fixed siblings together when they have matching materials, attributes, local transforms and shadow settings. Vertices stay in their original coordinate space. If a part moves or disappears independently, that group renders individually. Picking, animation, the ground shadow and the viewer keep the original meshes. The motor mirror uses the same grouping during its existing render schedule. Each interior reflection face skips objects outside its view.

The three Me panes still use the physical transmission shader and the full-resolution HDR scene and depth. The flight compositor bypasses Three's redundant glass-layer capture and the unused gelcoat crop. Shadow sizes, reflection sizes and intervals, geometry MSAA, PBR materials and the aircraft assets stay unchanged. The reduced-density path retains temporal filtering.

The opaque cockpit, motor mirror and glass share a separate scene for Three's lighting state. They retain the world transforms and active camera layers. For PCF shadows, identical rigid transforms and face modes can share a depth draw across opaque paint materials. Deformed, cutout, custom depth and independently moving casters retain their own draws. The HDR cloud background can draw first in the same multisampled target, saving an intermediate resolve.

The separate inspection viewer redraws a stationary aircraft twice per second after 4.5 seconds of inactivity. Input and moving components wake it immediately. The simulator has no such limit. Open inspection windows can otherwise take GPU time from the simulator. Bjorli land classification now tests only polygon edges that cross the query row. Wind samples used by the flow display skip unused cloud appearance calculations and reuse the existing parcel state when they are read-only. The flight step, live instrument rate, weather settings and graphics quality controls remain unchanged.

For Me flights the photographic terrain draw checks 32-cell blocks against the current camera's lateral planes and the existing shader hole for the finer ring. The tests include a two-metre margin and refresh elevation bounds after terrain morphing. Two GPU index ranges serve the pilot and auxiliary views. The CPU retains the complete source index for stitching, normal calculation and picking. This assumes the row order and triangle winding emitted by the photographic grid builder. There is extra memory for cached indices. Flight terrain detail, texture resolution, reflection cadence and sample counts stay unchanged.

Run `node --test tests/terrain-visibility.test.mjs tests/as33me-v1*.test.mjs tests/bjorli-land-index.test.mjs tests/soaring-weather.test.mjs tests/lift-flow*.test.mjs tests/terrain-morph.test.mjs tests/flight-performance.test.mjs` and `npm run build`. For a frame-rate comparison, use the same browser, power mode, screen size and flight, and allow the idle viewer to settle. Use `&gputiming=0` with `&perf=1` to avoid timer-query overhead. Record the native drawing buffer, cloud resolution, frames, elapsed time and 95th percentile frame interval. Compare with a normal launch as well. GPU load from other windows and streamed scenery can change the results considerably.

To check performance, open [Bjorli with frame statistics](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me&perf=1), enter free flight, press **C** and let shaders and terrain settle. Compare Pilot and Dashboard with the same drawing buffer and cloud settings. Take frame intervals and draw calls over several alternating runs. Per-pass GPU queries can perturb the frame rate, especially on tile-based GPUs. Check the separate mirror, both shadow maps, the vent and the live instrument views at normal and grazing angles.

## Cockpit daylight refinement

This is a finish revision of Flightline 1.2. The simulator Blender scene and flight GLB carry the tag `daylight 2`. The source for a rebuild remains the pair of files from commit `c4ddfca` above. The master archive is independent.

The supplied in-flight cockpit stills show the tops of the rails, shaded panel returns and small symbols on the stick. For visual comparison, see the Got Friends AS 33 Me footage in MSFS 2024 at [11m42s](https://www.youtube.com/watch?v=3A_8nVgj1-M&t=702s), [23m21s](https://www.youtube.com/watch?v=3A_8nVgj1-M&t=1401s) and [29m20s](https://www.youtube.com/watch?v=3A_8nVgj1-M&t=1760s). The D-KLME panel keeps its existing equipment arrangement. Finish values and the amount of light returning from the rails are visual estimates.

- Both cheeks use the slate trim finish. The vertex bake estimates low-level diffuse return at enclosed seams on the cheeks, sills and liner. The panel lightmap still uses the original two-bounce trace. The cockpit retains its 347,736 flight mesh triangles, existing UVs, 24 animation clips and original texture dimensions.
- The Blender script generates variation along individual carbon tows and across the clear resin. It separates the roughness of rubber, polymer, painted trim, metal and nickel. The exported grip symbols clear both screw heads. The same-size placard maps preserve fine strokes in the mip chain. The grip shader tapers the fluting onto the shoulder and leaves the end caps smooth.
- The LX9070 starts with the existing mountains palette. The panel LCDs use less veiling glare. The map and radio have separate contrast curves. Radio, navigation data, power logic and screen dimensions are unchanged.
- Only the Me's formed acrylic receives the earlier rise in cockpit reflection at grazing angles. The sky, instrument and interior captures retain their existing resolution and cadence. A finished crossfade skips sampling the previous cubemap.
- Airspeed, mechanical climb and heading follow the flight frame, independently of the 67 ms screen interval. The compass texture wraps through north. The motor screen reuses its existing pixels until a displayed value, page or power state changes.

Run the checks below plus `node --test tests/as33-triangle-budget.test.mjs tests/as33-cockpit-motion.test.mjs tests/as33me-control-travel.test.mjs tests/lx9070-installed.test.mjs`. With the simulation running, check both selector faces and sidewalls in **Switches**, scroll the panel controls, and look at the grip from **Grip** and **Pilot**. Verify that changing a radio setting does not rewind the needles and a stowed CU-34 still responds to page and power changes. For timing comparisons use identical flight settings, allow terrain and shaders to settle, then collect Pilot and Dashboard frame intervals in both directions. Normal weather and flight variation can change the timings.

## Verification

Run `node --test tests/as33me-v1*.test.mjs tests/as33me-flight.test.mjs tests/discus2c-interior-reflection.test.mjs` and `npm run build`. Check the GLB and lightmap hashes against the built assets.

In the [cockpit viewer](../aircraft/as33-me/view.html#dashboard), switch **Lighting** between sun, low sun, overcast and shade. Press **H** to hide the controls. Move the airspeed and climb sliders independently. Verify the shadows on the dials, the rolled rail below each paddle and the transition from the glare shield to the lining. Open the canopy to check the separation of moving and fixed parts. The viewer uses repeatable studio lights. In free flight, check the radio and navigation displays, compass, seat, footwell, handles and side window under varying sun and cloud cover.

### Native cockpit frame cost

Flightline reserves layers 1 and 2 for the aircraft and lighting. The Me foreground and motor mirror use a shorter list of scene roots for these cameras. The list keeps the aircraft, directly matching roots and nested lighting groups registered at the first draw. Scenery loads on layer 0. A mixed-layer camera or a different model hierarchy uses the full list. Any new nested foreground lights should be registered before the first cockpit render or placed directly on the scene.

With the 2× foreground and inline HDR background the multisample pass can clear old tile contents and skip copying unused stencil values. Colour, depth, 4× MSAA, all cockpit lights and live instrument updates remain enabled. Use `node --test tests/as33me-v1-rendering.test.mjs tests/foreground-composite-policy.test.mjs` and `npm run build`. Check Pilot, Dashboard, Left, Right and Wide with `&meretina=1`. Check the canvas foreground scale separately from the adaptive world scale. Frame times depend on scenery, resolution and other system load.

## Fitted cockpit pilot, surface revision 4

The working AS33-Me-electric.blend contains the pilot. Keep the frozen archive separate. Run scripts/as33me-export-pilot.py in background Blender with the working file and pass `-- aircraft/as33-me/AS33-Me-pilot-fit.glb`. The surface authoring script can also upgrade a V3 source to a separate V4 working file.

The pilot uses six skinned sections with 86,042 triangles. The three original texture dimensions and UV layout are unchanged. Skin pigmentation, nail crowns, ring finger compression, directional knee wear, sleeve gathers, cuff shaping, shoe wear and 96-ray vertex contact shading are estimated from the supplied cockpit photograph. The thumb and middle finger retain trim clearance. Contact shading is fitted at neutral and does not dynamically rebake as controls move.

Select Hands, Thumb, Left hand or Pedals in the cockpit menu. Hide pilot restores the empty-seat restraints. Check control motion with `node --test tests/as33me-pilot.test.mjs tests/as33-triangle-budget.test.mjs` and check packaging with `npm run build`. Flight performance depends on the camera, terrain, lighting and render scale.

The Babylon WebGPU pilot material reads three linear maps in the PBR pass. Its vertex shader blends each vertex between rest and one control matrix. The depth wrapper uses the same deformation. The geometry bridge uploads the rest positions once. The optional pilot is loaded alongside the flight deck and restricted to cockpit views.

Babylon combines the six original meshes into one indexed draw per pass at load time when material, skeleton and local transform match. The temporal depth pass uses the same control palette. The two aircraft shadow filters rotate five precomputed Vogel offsets per light with one sine and cosine pair.
