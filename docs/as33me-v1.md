# Flightline AS 33 Me · D-KLME Master v1.1 · Revision 15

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

## Wing flex

In the [Wingtip inspection view](http://127.0.0.1:4173/aircraft/as33-me/view.html#wingtip), open **Test inputs** and move **Wingtip bend** from −18 to +70 cm. Check the wheel under the wing, then select **Airbrakes** and vary blade travel. **Wings** shows the two tips and tail together. The slider applies a symmetric visual displacement. In flight the existing load, speed and roll response still drives each side independently.

The Blender export step in `scripts/as33me_wing_flex.py` marks the wing collection and outboard service fittings with `flexWithWing`. Both hinge seal objects also carry elevator tape. Their **Wing flex** vertex groups separate the wing triangles into their own glTF primitives while retaining the original vertices, material and animation tracks. The runtime reads the flag per primitive for CPU geometry and the colour and shadow shaders. This covers 138 wing primitives, including the turbulator strips, tank fittings, panel edges, wheels and airbrake linkages.

Run `node --test tests/as33me-wing-flex.test.mjs tests/wing-flex.test.mjs tests/as33-triangle-budget.test.mjs tests/as33me-v1.test.mjs` and `npm run build`. The regression test checks both signs of asymmetric bend and intermediate and extreme flap, aileron and airbrake poses against the exported aircraft. The bend is a visual approximation.

## Simulation boundaries

These are Flightline behaviours for a visual simulation. Equipment logic and switch assignments are approximations. The COM, transponder, PTT and receiver volume are local instrument states without a radio network, live microphone or ATC service. The standby supply, harness, wing cleaning, vent, rear-view mirror and canopy release are simplified. The mirror renders the aircraft against the flight reflection cube, with a fixed sky colour in the inspection viewer. The release hides the assembly and disconnects the instruments. There is no detached canopy trajectory. The 40 + 40 + 3 L ballast groups, station positions and drain rates are gameplay estimates. The physical water load affects five JSBSim point masses. LX performance settings are pilot inputs. The electric drive uses Flightline's existing thrust, mast drag, RPM and charge model.

## Asset provenance and checks

The source is the supplied D-KLME Master v1.1 working revision 15 dated 17 December 2026. This version identifies the aircraft master. Flightline 1.2 was the previous simulator finish. The AS 33 Es and the flight and electric drive models are unchanged.

The export checks the Blender scene, animated GLB and pilot against `working.json`. The aircraft GLB records the three source SHA-256 values. The source animated GLB hash is `e22f30a9573aabe147608ec040f2667ba4dfbfcf5fb20c5c61bba8550c3b235a`. The simulator copy keeps 1,497 nodes and 349,998 aircraft triangles. It combines the 17 authored clips with seven simulator clips for the motor, flight controls and wheels. Only the rudder animates its seals. The live 480-triangle yaw string replaces the hidden 492-triangle thread.

The packed simulator scene uses the flight dial faces, carbon weave channels and inward-facing footwell surfaces for the lighting bake. Rebuild from the supplied master directory with Blender 5.2.1. The earlier cockpit and pilot generation scripts are historical and are unnecessary for this revision.

```sh
master="../Blender test/AS33-rebuild/Master-v1.1"
stage=$(mktemp -d)
cp -R aircraft/as33-me/faces "$stage/"
blender --background --factory-startup --disable-autoexec "$master/AS33-Me-master-v1.1.blend" --python-exit-code 1 -P scripts/as33me-v1-export.py -- "$master/AS33-Me-master-v1.1.glb" aircraft/as33-me/AS33-Me-electric.glb "$stage"
blender --background --factory-startup --python-exit-code 1 -P scripts/as33me-v1-visibility.py -- "$stage/AS33-Me-electric-v1.glb" "$stage/master-visibility.bin"
blender --background --factory-startup --disable-autoexec "$stage/AS33-Me-electric.blend" --python-exit-code 1 -P scripts/as33me-v1-pack.py
```

Inspect the staged files and install `AS33-Me-electric.blend`, `AS33-Me-electric-v1.glb`, `AS33-Me-pilot-fit.glb` and `master-visibility.bin` together in `aircraft/as33-me/`. The visibility data is keyed to the flight GLB hash.

## Lighting and materials

- A weather-dependent sun and a diffuse sky light cast shadows into the cabin. The close sun shadow volume is centred between the pilot and the pedals. Exposure follows the actual viewing direction. Bright and shaded views have different adaptation speeds.
- The 1280 × 1024 RGBA16F atlas stores contact within 42 mm, incoming daylight, indirect light and its red/blue bias. Blender traces 48 directions on ten panel surfaces. It caches two diffuse bounces per triangle side, with 12 cosine samples per bounce and estimated mean albedos. The other receivers use paired 16-bit daylight and bounce values followed by a separate pair of signed 8-bit direction coefficients per vertex. The runtime decodes the coefficients before interpolation. Old data without a directional field gives a neutral moment. The packed scene includes the atlas and an exact copy of the compressed sidecar. Missing gzip stream support leaves the authored occlusion in place.
- A 512 × 512 twill tile repeats eight times across the panel UVs. One channel describes fibre orientation, another controls resin roughness. Fine detail fades as it approaches pixel size. Leather grain and highlights on the grip and seat use part coordinates. The existing stitched maps follow the new cushion profile.
- The mechanical pointers cast direct shadows and move the soft occlusion on the dial. The seven instrument covers use separate curvature, gasket shading and reflectivity. The four independently powered screens vary their backlight, contrast and black levels with illumination, sun incidence and viewing angle. Reflected rays use a fitted ellipsoid and the cockpit capture depth. Canopy marks are most visible in grazing sunlight. These are real-time approximations. See the MSFS 2024 SDK notes on [occlusion](https://docs.flightsimulator.com/msfs2024/flighting/models-and-textures/modeling/aircraft/cockpit/textures/ambient-occlusion/) and [translucent surfaces](https://docs.flightsimulator.com/msfs2024/flighting/models-and-textures/modeling/aircraft/cockpit/textures/translucent-elements/).
- The Babylon flight renderer updates a 256 px outdoor cube about once a second and alternates a 512 px eye probe with a 256 px probe near the instrument panel. One interior capture is requested every 380 ms in a steady view, or 145 ms after a change in head position, orientation or sunlight. The first two captures are spaced by at least 90 ms. Frame budgeting can defer a capture. A fitted cabin ellipsoid supplies the first reflection direction before radial depth correction. Optical distortion follows the acrylic surface and increases at oblique angles.
- The 320 × 460 multisampled motor mirror uses a virtual viewpoint just above the shoulder. Its 74° field of view and limited eye parallax approximate a convex mirror. The depth range keeps the closed skin visible.
- In flight the Me cockpit uses four subpixel offsets alongside MSAA. The HDR history is reprojected in aircraft coordinates within 2.05 m of the eye. Prior depth and neighbourhood checks reject moving surfaces. The scene outside the aircraft keeps its existing treatment. Use `&metaa=0` to disable it and `&perf=1` for frame diagnostics.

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

## Revision 15 cockpit lighting in Babylon

The simulator Blender scene and `scripts/as33me_cabin_finish.py` author the carbon clearcoat, painted fascias, nickel, leather, slate liner and carpet. The exporter applies these changes after packing the carbon maps. The pilot fitting study's grip photograph informed the contrast between the dark liner, fabric and hands. The response curves and lighting values are visual estimates. No reference imagery is included in the flight assets.

- The two-bounce bake treats textured leather, slate and gelcoat as dielectrics. A packed texture multiplier of one does not make a surface metallic. Retain local seam occlusion on the liner and use the vertex transfer from the pale seat and sills to estimate diffuse fill in the pedal well. The estimate follows the canopy and hemisphere lights. It excludes the direct solar beam.
- The first two of five receiver-plane shadow taps measure separation in reverse depth. Convert this to texels using each light's orthographic volume. The estimated angular radii are 0.00465 for the sun and 0.016 for the sky opening. The remaining three taps widen away from the caster. A partly lit sample with a wide kernel receives four more comparisons. A bounded filter limits noise. This approximates an extended source.
- The eye-depth pass samples six opposing pairs for the pilot and controls. The inner ring starts at 1.65 mm and the outer ring extends to 26 mm. Jitter rotates the sample pattern through four phases. Depth-tested history permits small variations in contact shading. Static pairs are excluded. Contact is limited to the visible surfaces within 2.05 m of the eye.
- The canopy uses the fitted reflection direction, three depth iterations, a filtered edge and a subpixel displacement in transmission. A second origin resolves rays that cross the sloping instrument panel. Capture depth rejects stray hits. Objects hidden from both probes remain absent. The pilot shader approximates warm scattering in the lit skin and grazing sheen in cloth. These terms use the existing surface maps.
- The exposure meter estimates the sky fraction in a circular field from the camera pitch and vertical field of view. A bright view adapts in 0.28 s and a darker one in 0.86 s (time constants). It uses scene lighting and gaze, without reading the screen or letting an LCD drive adaptation.

The visibility bake records the first horizontal moment of incoming flux in aircraft X and Z. Its value modulates a sunlit rail term that follows the aircraft orientation and cloud transmission. The filtered outdoor cube supplies a broad terrain colour. This is an estimate of reflected light. The two-bounce atlas remains static. The instrument domes use stronger curvature near the gasket, while anti-reflective screens have a weaker, angle-dependent film and a light-dependent black level.

The Blender export runs `scripts/as33me_cabin_relief.py` on the verified source set. The assembled model keeps the same index counts and UV seams. The port quilting, rail shoulder, grips and stitched seat follow the source mesh with millimetre-scale relief. Two procedural 1024 × 1024 maps supply leather grain and roughness. The seat shape represents a loaded cushion and remains fixed with the pilot hidden. The hidden pilot tailoring collection contains the source vertices, finish indices and grip weights for the adjusted parts. The simulator retains the original pilot checksum in `sourcePilot` and records the fitted GLB in `pilot`. Baseline finger closure and nail shape are fitted at rest. The hand follows the stick through the wrist weights. Sleeve relief responds to control travel. Skin shading uses a thickness estimate from the wear map.

Check the WebGPU slope and penumbra fixture at `/tests/as33me-shadow-filter.html`. Run `node --test tests/*as33*.test.mjs tests/babylon-{geometry,materials,temporal}.test.mjs tests/discus2c-interior-reflection.test.mjs tests/lx9070-installed.test.mjs`. After a production build, use `node scripts/babylon-atmosphere-check.mjs cinematic --lighting` for fixed weather and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic` for the moving cockpit. A paused inspection may display POSITION LOST while the flight GPS is stopped.

## Revision 15 cockpit lighting and fit at Bjorli

Use the [Cinematic Bjorli flight](http://127.0.0.1:4174/?location=bjorli&aircraft=as33me&atmosphere=cinematic) on port 4174 or substitute the local Vite port. Compare the pilot and instrument views at midday, under cloud cover and with the sun low. The [manufactured panel and canopy handles](https://www.alexander-schleicher.de/en/flugzeuge/as-33/) informed the finishes. Reflectance, bevels and fit are visual estimates.

- Two spatial weights approximate diffuse return from the cabin floor and pale sill. The direction of the baked opening controls how much reflected sun reaches each side. The exposure meter limits brightening when the pilot looks down with bright sky still in view.
- The eye-depth pass tags skin and nails by scaling their negative distance by 1024. Untagged moving surfaces stay within four metres of the cockpit eye. The resolver restores distance before reprojection and skips skin-to-skin contact samples on the fingers. Baked occlusion, direct shadows and contact against the stick and trousers remain active.
- The four canopy catches and their decals move in the live depth pass. The bake excludes them so their old shadows cannot remain after release. The directional filter averages blocker distances at each tap. It bounds the receiver offset on sloping surfaces. Screen-space contact depends on camera visibility.
- The carbon coat uses a 0.64 weight and 0.185 nominal roughness over filtered fibre normals. The screens respond to incident light and the analogue covers have greater curvature. Check the readability of both the active map and the powered-off motor display.
- The panel reflection uses its captured depth for a second projection onto the raised instruments. The motor mirror changes perspective with eye position. Its virtual camera and the polishing arcs on the acrylic are approximations. The canopy may still lose reflected details near a depth discontinuity.
- The master reshapes the existing rolled paddle sections, recesses the shoe by 0.65 mm and adjusts the rubber lip and upholstery without adding triangles. The transfer face and pivot stay in place. Inspect the canopy closed and open, then actuate each release.
- The Blender fit relaxes the skin by at most 0.48 mm over joined UV islands and calculates area-weighted normals. The fingers share a control-driven target with different joint centres and curl angles. The target limits movement to 2.35 mm. It does not simulate independent finger forces. Check the cuff and nail boundaries in Hands, Left hand and Grip while moving the controls.

Run the checks in the next section and visit \`tests/as33me-shadow-filter.html\` to inspect sloped surfaces and the near and far shadow edges. For performance comparisons, record the internal resolutions of scenery and clouds alongside frame intervals. Run both builds in alternating order under the same GPU load.

## Revision 15 directional lighting and optical details

- Cinematic uses the Takram upward irradiance at aircraft altitude, the local sky direction, bank and cloud transmission to scale the diffuse light entering the cockpit. A reference luminance of 0.065 was sampled at 1.4 km in the simulator. The response and adaptation curve are visual estimates. Direct shadows and the exterior exposure remain separate.
- The new optional `xyz-contact8` field in the version 2 bake stores a cosine-weighted bent normal and short-range visibility for each vertex receiver. The four bytes are biased by 128 and scaled by 127. A closed hemisphere gets a zero vector. Old bakes use neutral defaults. Project the visible opening onto the current sky in the vertex shader, preserving the four material varyings. Contact reprojection narrows its tolerance near moving depth edges.
- The Blender master supplies dielectric return strips and guides with estimated 3 and 5 mm optical paths. Their shader combines two-interface reflectance and absorption over the existing scenery. The vent keeps a single blended layer per moulding. It approximates the polished edge highlight without tracing internal bounces. The panel map stores weave direction, roughness and resin variation in RGB. The resin uses the otherwise unused metallic channel with metallic factor zero.
- The instrument shader estimates a weaker internal reflection from the filtered sky. Direct illumination raises the display black level and washes out saturated colours. The needle's projected ambient shadow broadens towards the tip. The motor mirror uses a radial UV correction and nickel lip. It updates at most every 62 ms from the pilot view and 32 ms in close inspection. Once both cabin probes have run twice, a steady view can wait 570 ms between captures. The 145 ms active interval is retained.
- The hidden Blender pilot collection includes a `stick_curl` vector per grip vertex. The pilot GLB carries this as `_FLEX`. The colour, cast-shadow and eye-depth shaders apply the same control-driven pose before wrist skinning. The finger joints use an authored curl target, without independent finger physics. Clothing compression and knuckle relief are fitted in Blender. The export uses the source's smooth normals and keeps coincident positions on either side of UV seams together through the curl. Skin scattering and nail roughness use the existing wear and grain data.

Run the export and bake commands above. Verify with `node --test tests/*as33*.test.mjs tests/babylon-{cinematic-daylight,geometry,materials,temporal,frame-budget}.test.mjs tests/discus2c-interior-reflection.test.mjs tests/lx9070-installed.test.mjs`, `npm run build` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`. Inspect the Rest, Nordic and Euroglide fits in the viewer. Compare the same Bjorli midday, overcast and low sun cockpit views. Record fixed-view frame times separately from adaptive flight.

## Cockpit daylight refinement

The simulator retains its daylight shader and regenerates the visibility atlas for the Revision 15 surfaces.

The supplied in-flight cockpit stills show the tops of the rails, shaded panel returns and small symbols on the stick. For visual comparison, see the Got Friends AS 33 Me footage in MSFS 2024 at [11m42s](https://www.youtube.com/watch?v=3A_8nVgj1-M&t=702s), [23m21s](https://www.youtube.com/watch?v=3A_8nVgj1-M&t=1401s) and [29m20s](https://www.youtube.com/watch?v=3A_8nVgj1-M&t=1760s). The D-KLME panel keeps its existing equipment arrangement. Finish values and the amount of light returning from the rails are visual estimates.

- Both cheeks use the slate trim finish. The vertex bake estimates low-level diffuse return at enclosed seams on the cheeks, sills and liner. The panel lightmap still uses the original two-bounce trace.
- The Blender script generates variation along individual carbon tows and across the clear resin. It separates the roughness of rubber, polymer, painted trim, metal and nickel. The exported grip symbols clear both screw heads. The same-size placard maps preserve fine strokes in the mip chain. The grip shader tapers the fluting onto the shoulder and leaves the end caps smooth.
- The LX9070 starts with the existing mountains palette. The panel LCDs use less veiling glare. The map and radio have separate contrast curves. Radio, navigation data, power logic and screen dimensions are unchanged.
- Only the Me's formed acrylic receives the earlier rise in cockpit reflection at grazing angles. The sky, instrument and interior captures retain their existing resolution and cadence. A finished crossfade skips sampling the previous cubemap.
- Airspeed, mechanical climb and heading follow the flight frame, independently of the 67 ms screen interval. The compass texture wraps through north. The motor screen reuses its existing pixels until a displayed value, page or power state changes.

Run the checks below plus `node --test tests/as33-triangle-budget.test.mjs tests/as33-cockpit-motion.test.mjs tests/as33me-control-travel.test.mjs tests/lx9070-installed.test.mjs`. With the simulation running, check both selector faces and sidewalls in **Switches**, scroll the panel controls, and look at the grip from **Grip** and **Pilot**. Verify that changing a radio setting does not rewind the needles and a stowed CU-34 still responds to page and power changes. For timing comparisons use identical flight settings, allow terrain and shaders to settle, then collect Pilot and Dashboard frame intervals in both directions. Normal weather and flight variation can change the timings.

## Verification

Run `node --test tests/as33me-v1*.test.mjs tests/as33me-flight.test.mjs tests/discus2c-interior-reflection.test.mjs` and `npm run build`. Check the GLB and lightmap hashes against the built assets. Run `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic` in Chrome with WebGPU to verify the aircraft identity, pilot, exterior and cockpit at Bjorli.

In the [cockpit viewer](../aircraft/as33-me/view.html#dashboard), switch **Lighting** between sun, low sun, overcast and shade. Press **H** to hide the controls. Move the airspeed and climb sliders independently. Verify the shadows on the dials, the rolled rail below each paddle and the transition from the glare shield to the lining. Open the canopy to check the separation of moving and fixed parts. The viewer uses repeatable studio lights. In free flight, check the radio and navigation displays, compass, seat, footwell, handles and side window under varying sun and cloud cover.

### Native cockpit frame cost

Flightline reserves layers 1 and 2 for the aircraft and lighting. The Me foreground and motor mirror use a shorter list of scene roots for these cameras. The list keeps the aircraft, directly matching roots and nested lighting groups registered at the first draw. Scenery loads on layer 0. A mixed-layer camera or a different model hierarchy uses the full list. Any new nested foreground lights should be registered before the first cockpit render or placed directly on the scene.

With the 2× foreground and inline HDR background the multisample pass can clear old tile contents and skip copying unused stencil values. Colour, depth, 4× MSAA, all cockpit lights and live instrument updates remain enabled. Use `node --test tests/as33me-v1-rendering.test.mjs tests/foreground-composite-policy.test.mjs` and `npm run build`. Check Pilot, Dashboard, Left, Right and Wide with `&meretina=1`. Check the canvas foreground scale separately from the adaptive world scale. Frame times depend on scenery, resolution and other system load.

## Fitted cockpit pilot

Revision 15 supplies a separate pilot GLB. The right hand follows the stick, the left rests on the thigh and the shoes follow their own pedals. The default **Rest** setup pairs indigo trousers with Nordic fittings. Select **Nordic** or **Euroglide** in the viewer to reload with the corresponding clothes, hood fittings and mirror angle. The Fly at Bjorli link passes the setup through the `pose` parameter. The mirror angles are visual estimates. The flight mirror retains the simulator's camera.

Rest and Nordic draw 86,042 triangles each. Euroglide adds 536 triangles of stitching. The inactive arm and clothing studies remain in the file and are discarded at load time.

Select Hands, Thumb, Left hand or Pedals in the cockpit menu. Hide pilot restores the empty-seat restraints. Check control motion with `node --test tests/as33me-pilot.test.mjs tests/as33-triangle-budget.test.mjs` and check packaging with `npm run build`. Flight performance depends on the camera, terrain, lighting and render scale.

The Babylon WebGPU pilot material reads three linear maps in the PBR pass. Its vertex shader blends each vertex between rest and one control matrix. The depth wrapper uses the same deformation. The geometry bridge uploads the rest positions once. The optional pilot is loaded alongside the flight deck and restricted to cockpit views.

Babylon combines the four or five active meshes into one indexed draw per pass at load time when material, skeleton and local transform match. The temporal depth pass uses the same control palette. The two aircraft shadow filters rotate five precomputed Vogel offsets per light with one sine and cosine pair, reusing the rotation for the optional edge refinement.

## Exterior finish and pilot

The Revision 15 export calls `scripts/as33me_exterior.py` after wing binding. It authors the finish in the simulator Blender master, keeps the original control hierarchy and emits a separate `AS33-Me-exterior-pilot.glb` beside the airframe. Rebuild the visibility file against the new airframe and run the pack step before installing the matched set.

The clean gelcoat has a coat weight of 0.82. The fuselage uses 0.064 coat roughness. The panel coat uses a 0.076 factor multiplied by the green channel of a 512 × 512 linear polish texture. Its red channel is white to preserve coat intensity. Both this tile and the 1024 × 1024 mould normals at strength 0.18 use the second UV set. Crossed polishing strokes affect the highlights. The paint and its original occlusion and base roughness maps remain independent. These values are visual estimates.

Joint contact uses a 14 mm inner band and a softer 64 mm falloff from fixed lips, seals, rebates and root tape. The top of the sealing tape receives less attenuation. Vertex spacing limits the available resolution. Moving parts still use live sun shadows. The cockpit retains its own visibility bake.

In Babylon, the outer acrylic uses the mean of the two dielectric Fresnel polarizations. A 3 mm absorption path and internal reflections determine transmission. The two reflected directions reuse the outdoor probe. The blend represents the transmitted background with scalar opacity and cannot resolve separate transmitted RGB channels. For the white gelcoat, the broad outdoor lobe is biased toward the captured ground on downward-facing surfaces as the glider banks. A luminance-preserving correction reduces excess blue in diffuse skylight. Specular reflections retain their environment colour. The cockpit optics use their existing composite.

Open `/aircraft/as33-me/view.html#crew` for the canopy detail and empty seat. Check **Airbrakes** and **Wings** with the brake and wingtip sliders extended. **Pristine** is the default. The viewer and a normal flight URL omit insect residue and dirt. Open `/aircraft/as33-me/view.html#wear` for the leading edge under different lighting. The optional **Lightly used** finish remains available only by selection or `finish=used`. The viewer forwards the choice to Cinematic Free Flight at Bjorli.

Exterior views in the simulator and viewer show the empty seat with its restraints. The separate exterior pilot asset remains available for later use and is excluded from flight loading. The cockpit pilot toggle still controls the animated hands and shoes.

Check with `node --test tests/as33me-exterior.test.mjs tests/as33me-pilot.test.mjs tests/as33me-wing-flex.test.mjs tests/babylon-materials.test.mjs tests/babylon-pmrem.test.mjs`, `npm run build` and `node scripts/babylon-flight-smoke.mjs --atmosphere=cinematic`.

### Bjorli Cinematic exterior verification

These measurements predate disabling the exterior pilot. Four Chrome WebGPU launches per build used 1100 × 680 CSS pixels at 2× density. The comparison included the local wing-flex and exterior resolution changes in both builds. The flight used the Free Flight button, chase camera, lift guide off and a five-second warm-up followed by 16 seconds of animation-frame timing. The aircraft stayed at 2200 × 1360. Terrain and clouds were adaptive. Two additional alternating pairs are included in the four runs. The held inspection pose was used separately for matching screenshots.

| Measurement | Before | Updated |
| --- | ---: | ---: |
| Median navigation to ready | 8.41 s | 8.44 s |
| Median navigation to flight telemetry | 9.50 s | 9.67 s |
| Mean frame rate | 35.7 FPS | 30.3 FPS |
| Frames over 34 ms | 18 of 2,288 | 94 of 1,943 |

The first updated launch took 18.33 seconds to ready. The other three took 8.28–8.53 seconds. The remaining frame-time cost was repeatable even when alternating builds. The adaptive controller tended to keep more terrain pixels and fewer cloud pixels on the new build. These short runs measure the whole flight rendering path and do not isolate a GPU pass. No change was made to flight dynamics.

### Clean gelcoat and exterior optics at Bjorli

The comparison used two local production Chrome WebGPU runs per build in each mode. Both builds had the pilot hidden outside, Pristine selected by default, the lift guide off and a 2200 × 1360 aircraft render. The timing window covered 16 seconds of moving Cinematic free flight after a five-second warm-up. In a separate browser diagnostic the landscape stayed at 1650 × 1020 and the clouds at 1518 × 938 throughout the window. The production settings remain adaptive.

| Metric | Previous clean finish | Updated clean finish |
| --- | ---: | ---: |
| Navigation to ready, adaptive | 8.40 s | 8.42 s |
| Navigation through entry into flight, adaptive | 9.45 s | 9.55 s |
| Adaptive FPS | 40.7 | 39.0 |
| Fixed scenery FPS | 41.0 | 39.2 |
| 95th percentile frame interval in each run | 33.4 ms | 33.4 ms |

Average frame rate decreased by about 4% in both comparisons. The two adaptive runs of the updated build ranged from 37.5 to 40.4 FPS. The loading differences are small compared with the run variation. These short trials cannot establish sustained frame rate or attribute the difference to any one material change.

Nine matched images per build used a separate held inspection pose. In the front-quarter view the mean blue minus red channel difference on the shaded belly decreased from 14.2 to 8.5 on an 8-bit scale. The wing highlight and canopy changes were subtle at chase distance. Streaming and cloud motion can change the background. The viewer check covered sunlight and low sun, the canopy, maximum airbrakes and wing flex, and the pilot view. The flight GLB and visibility data matched the production files byte for byte. The rebuilt cockpit visibility samples matched the previous bake. All 243 targeted Node tests and the production Cinematic WebGPU flight check passed.

One additional fixed-resolution run per build timed two cockpit round trips. From starting the automated camera command to the animation frame following the reported cockpit change, the first entry took 758 ms before and 1,187 ms after. The longest frame gaps were 616 and 744 ms. Repeat entry took 176 and 171 ms. These single observations include input automation overhead and cannot isolate shader compilation or predict typical delays.
