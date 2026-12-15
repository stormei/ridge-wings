# Shared LX navigation instruments

The Discus 2c LX9000 and both AS33 variants' LX9070 use the same local navigation implementation under `instruments/lx/`. This is simulator software with a shared LX-style interface, not the manufacturer's firmware.

- `navigation.js`: installation profiles, independent instrument instances, telemetry conversion and navigation defaults.
- `navigation-actions.js`: map/page/waypoint selection, zoom, orientation, MacCready, brightness and softkeys. Both the Discus cockpit state and standalone instruments call these commands.
- `navigation-renderer.js`: moving map, scenery geography, terrain, task, trail, flight data and task pages. A common logical layout scales to the aircraft's authored display area.
- `map-geography.js`: airport, land, roads, labels and projection helpers.
- `control-panel.js`: optional accessible controls and screen popout.

## Install in another glider

Create one `LXNavigation({profile:'lx9070',onMacCready})` per instrument. Feed `update(frame, nowMilliseconds)` with speedKts, altitudeM, varioMps, headingDeg, bankRad, pitchRad, and world x/z (east/south metres). Pass taskPoints, mapGeography, mapWater, mapTerrain and mapThermals from the game. `taskWaypointIndex` follows game task advancement when its value changes while still allowing manual waypoint browsing.

Draw into the aircraft's own canvas texture with `draw(ctx,width,height)`. Keep the mesh/UV atlas, materials, bezel dimensions and screen surface in its aircraft adapter. Bind physical input to `action(name,direction)`, or use the shared control panel. Profiles describe installation drawing sizes, not an assertion about the physical device's native LCD resolution.

Use `onMacCready` to publish cockpit edits back to the game's performance setting; pass that setting back as `frame.macCready`. Keep the glider's polar, propulsion, ballast, switches and circuit breakers in its aircraft systems. Set `instrument.powered` from those systems if available. Call `reset()` on a new flight; dispose the optional panel when removing the aircraft.

## Current adapters

`discus2c-aircraft.js` uses the shared telemetry conversion. Its existing CockpitState keeps electrical wiring, animations and 3D control bindings, delegates navigation commands, and its screen-artwork compatibility export delegates rendering.

`aircraft/as33/avionics.js` owns the LX9070 canvas/atlas binding and an independent navigation instance. `aircraft/as33/flight.js` exposes that instrument. The game supplies the same geography as the Discus and mounts shared popout controls for AS33 Es and Me. AS33 Es and Me both bind their physical bezel meshes through `aircraft/as33/lx9070-controls.js`. It supplies exported/sanitized mesh aliases and local press/turn animation; shared `instruments/lx/hardware.js` and `instruments/cockpit-interaction.js` provide commands, ray picking and pointer handling. The Discus binding catalogue uses that same hardware description and pointer handler while retaining its original animated controls.

Existing Discus import paths and the legacy AS33 `createNavigationMap()` API remain as compatibility adapters.

## Scope

Shared functions include scenery terrain/roads/water/place names, route and selected waypoint, flight trail, bearing/distance/IAS-based ETE, map/flight/task pages, zoom/style/orientation, supplied thermal overlay, MC and brightness. The standalone evaluation viewer uses labeled demonstration data. Full polar/wind-based final-glide calculations, airspace, automatic task validation and navigation-screen traffic are not implemented here; adding them to the shared modules will make them available to each adapter.

Verification: `node --test tests/lx-navigation.test.mjs` plus the existing Discus controls, state, artwork, geography, game-integration and AS33 flight tests. The AS33 Me evaluation viewer is `/aircraft/as33-me/view.html#navigation` and includes cockpit, exterior and powerplant views with orbit/zoom.

## Cockpit interaction

Click 3D softkeys; scroll over each of the four corner encoders to turn it. Shift reverses scroll direction. Encoder presses animate independently of rotation and do not invent additional menu behavior. Hover identifies each control and gesture. Click the LCD or its designated cover glass to open the shared floating navigation panel; close it with its Close button or Escape. Both surfaces use the same instrument state. Clicking the LCD does not change the page.

Only the closest visible control can capture input. Opaque panels block controls behind them. Ordinary camera drag/zoom remains available elsewhere; a drag starting on a captured control never triggers a button. Cancellation, inactive cockpit state and disposal release capture. The same bindings are installed in gameplay and the AS33 Es/Me and imported Discus evaluation viewers. `tests/lx-cockpit-interaction.test.mjs` covers actual Es/Me exported node names (including Three.js sanitization), physical commands, capture/cancel/occlusion, power, rotation centres and Discus routing.

The normal LX9000 and LX9070 floating views contain the enlarged LCD and a small upper-right × only, with no floating instrument command buttons or persistent launcher. Open them by clicking the 3D screen; operate navigation with the 3D hardware and its hover tooltips. The shared panel can still explicitly opt into `showControls:true` for a diagnostic surface.
