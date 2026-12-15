# Soaring conditions in Flight Setup

Open Flight Setup → Weather. The selected airfield determines the local terrain,
timezone, draft conditions and named profile list. Save creates a named profile;
Update selected explicitly replaces it. Load restores condition controls and both
previews. Load flight transfers those conditions to the simulator.

Profiles live in browser localStorage under `ridgewings-soaring-conditions-v1-<airfield>`.
They are not shared across browsers/computers. Only weather inputs are stored:
date/time, air-mass model, wind, turbulence, ridge multiplier, low/high cloud
coverage and heights/depth, visibility and rain. Aircraft, water, graphics quality
and audio are not overwritten by a condition profile. Drafts are per location.

The ridge study loads a bounded 18 km square of coarse Mapzen/AWS Terrarium
elevation (zoom 10), with a margin for upwind sampling. It uses the exact same
`ridgeAt` mechanical-flow function as `createSoaringWeather`, evaluated 150 m AGL.
Its input DEM is coarser than the in-flight Swiss/local DTM mesh, so exact lift
strength can differ. No thermal generation runs in the map. Wind arrow points
downwind, while the numeric bearing specifies FROM. Updates are debounced and
network concurrency is capped at three; failed or aborted tiles do not produce
a fake flat terrain map. Changing location aborts the previous terrain request.

Date/time is converted using the selected airport's IANA timezone (including
seasonal daylight-saving offset) and supplies the existing solar-direction
calculation. The flight thermal model already uses this sun direction. Air-mass
presets remain reduced-order authored profiles, not a numerical forecast.

Flights launched from this editor select `conditions` cloud rendering. Native
Takram weather channels, density profiles and 3D erosion are preserved; the
authored/derived base, bounded depth, and separate low/high coverage drive the
layers. Compact thermal masks are NOT injected. Therefore clouds are not precise
thermal markers. Mode 1 remains the untouched diagnostic reference, with fixed
reference heights/coverage. The editor does not use that fixed reference mode.

Verification: unit tests cover normalization, storage isolation/round trips,
storage failure, civil-time conversion, zero/reversed wind on a synthetic slope,
and native-view/shadow shader/layer configuration. Browser tested Schänis saving,
wind changes, loading, separate Bjorli list and terrain refresh. This is a first
editor version; no map panning, cloud-to-thermal validation or forecast import is
provided by this editor. Existing imported-weather UI remains separate.
