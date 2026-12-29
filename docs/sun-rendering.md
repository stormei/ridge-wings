# Sun and glare

## M38 · Babylon WebGPU

### Visual direction

The second pass uses the [Norway MSFS 2024 flight](https://www.youtube.com/watch?v=F-7i6U45bZQ&t=110s)
for bright cloud tops against shaded terrain and the [MSFS 2024 sunset gallery](https://steamcommunity.com/app/2537590/screenshots/?searchText=sunset&browsefilter=trend&filterLanguage=default)
for low sun against a dark cockpit and backlit aircraft. These are qualitative
references with unknown display settings. The optical model and shader
coefficients are RidgeWings approximations. No reference imagery ships with
the simulator.

The regional sky and the sea horizon share the same limb-darkened solar
disc with a 0.004675 radian radius. Two forward scattering lobes use the
existing spectral beam and aerosol path. The wider lobe brightens the sky
even when the sun is just outside the frame. Both sit behind the volumetric
clouds. Incident lighting, weather, cloud density, terrain colour
and aircraft materials retain their existing calibration.

The main camera projects a direction through the current view rotation and
perspective matrix. Translation and cockpit origin shifts cancel. The
projected footprint follows zoom, aspect ratio and off-axis projection.
The [sun optics shader](../src/rendering/babylon/sun-optics.js) estimates
transmission from the resolved HDR image after clouds, terrain, aircraft
and canopy. Each vertex of the existing AgX quad samples 21 positions
across the disc with bilinear interpolation. There is no extra render target,
draw, full-frame blur, history or CPU readback. The sample loop is skipped
when the centre is off screen. The effect fades over the last twelve solar
radii to avoid a sudden change at the edge.

The final pass spreads transmitted colour before exposure and AgX. A white
core falls off into a wider glow over bright sky and cloud edges. The
transmitted blue fraction controls how warm this glow becomes at low sun.
The pilot sees a broader veil through the canopy. A direct view of the sun
attenuates scene brightness by up to 11% in the cockpit and 21% outside,
with less attenuation in deep shadows. This responds within the frame and
retains existing cockpit eye adaptation. A fast pass behind an obstruction
can therefore change contrast quickly. Explorer has no camera artifacts.
External aircraft cameras can add a soft vertical streak, two weaker
diagonal pairs and two defocused internal reflections.
Use **Flight setup → Scenery → External lens flare** or the in-flight
setting to switch those reflections and rays off while retaining natural
glare. The default is on. Append `&sunOptics=0` to a flight URL to restore
the earlier atmospheric lobe and disable all M38 output effects for comparison.

These are display-calibrated approximations. Brightness at the solar
coordinates is a proxy for transmission, so a bright overlapping specular
highlight can contribute. An opaque obstruction suppresses direct glare
while surrounding clear sky may still be bright. No particular lens or
canopy's measured scattering function is assumed.

### Completion · depth and cloud scattering

Both Bjorli cameras use the same treatment throughout the regional pack.
Appending `&scenery38=0` restores the preceding cloud lighting and aerial
perspective while keeping the sun and camera optics above. The earlier
daylight opt-outs, editors and other launch sites keep their previous
lighting. The visual references above guided the bright shoulders,
cooler undersides and separation of successive ridges.

* The [cloud march](../src/rendering/babylon/clouds-wgsl.js) concentrates
  the first scattering order towards the sun. Higher orders remain broad.
  A small fill term uses the existing transmitted light and peaks at
  intermediate optical thickness. Local height and sun exposure shape
  the colour of the lit and sheltered parts. The eye and reflections
  share this response. Standard quality now measures the last local
  interval to its boundary before consulting the Beer shadow map.
* Where the existing high or cinematic shaft setting is active, the eye
  samples the shadow map along the path through the air. It uses at most
  48 intervals on rays reaching clouds and 18 in gaps near the sun. The
  previous loop allowed 500 on cloud hits and skipped gaps. Rays stop at
  the cloud, shadow range, layer ceiling or sea level as applicable.
  The integration attenuates directional light and retains diffuse fill.
  Air in a gap uses the sky's depth for compositing. Using the depth of
  the shadow itself caused bright cloud fragments to cross nearer cliffs
  during temporal reconstruction. The corrected approximation deliberately
  omits shafts over nearer opaque surfaces. It has no per-pixel terrain
  depth input during the cloud march.
* [Scenery airlight](../src/rendering/babylon/aerial-perspective.js) uses
  existing optical depth and average ray altitude to separate cooler
  ridges from the brighter air in low valleys. The added response fades
  out at high opacity and is zero inside 1.8 km. Surface extinction,
  visibility, cloud density and motion, weather and flight physics are
  unchanged. No extra textures, render passes or resolution changes are
  required. These are approximate lighting curves without a calibrated
  photometric reference.

### Completion checks

Run the following in order with local historical weather and terrain
available. These commands keep flight logs and captures under ignored
`tmp/` directories. The two inspection runs pin the cloud clock for
matched poses. The route runs use the changing weather and wind clock.

```sh
node scripts/m31-cross-country.mjs --circle --msl=2300 --m38
node scripts/m36-route.mjs --m38=before
node scripts/m36-route.mjs --m38=after
node scripts/m36-route.mjs --m38=after-repeat
node scripts/m36-route.mjs --m38=before-repeat
node scripts/m36-views.mjs control --m38
node scripts/m36-views.mjs final --m38
node scripts/m38-compare.mjs final
node --test tests/m38-scattering.test.mjs tests/m36-light.test.mjs tests/m37-daylight.test.mjs tests/babylon-cloud-march.test.mjs
npm run test:foundation
```

The comparison writes `tmp/m38/views-final/compare.html` for interactive
review on Vite. The production and frozen checks below also apply. Use
fresh M27 and M35 labels. No benchmark generation is required.

On the M5 Air and Chrome 159 setup described below, both versions used the standard
atmosphere profile with cinematic cloud quality, 1440 × 900 output and a
720 × 450 cloud resolve. Median / p95 presentation intervals in ms across
240 samples per pose were unchanged to 0.1 ms.

| Romsdalen view | Explorer | AS 33 Me cockpit |
| --- | ---: | ---: |
| 2,000 m MSL, heading 331° | 16.7 / 16.7 | 16.7 / 16.8 |
| 1,263 m MSL, heading 305°, 20:00, 42% low cloud | 16.7 / 16.8 | 16.7 / 16.7 |

In the fixed backlit cloud patch, the 90th percentile of display luma rose
from 211 to 221 in Explorer and 209 to 222 in the cockpit. Both corrected
views had zero pixels above 204 in the shaded cliff strip. These are
8-bit appearance checks for the specified pose only.

The AS 33 Me flew from Bjorli towards Molde Årø using the [M36 flight
protocol](m36-atmosphere.md#cross-country-reproduction) and archived
11 June 2026 forecast and Frost observations. The 120 Hz JSBSim run began
at 2,300 m MSL, gained 122 m over three thermal turns and reached the 500 m
arrival radius at 1,066 m MSL after 39 min 55 s and 80.31 km. Minimum
terrain clearance was 696 m. All 160 weather updates used observations
and none was flagged stale. No landing was attempted.

The separate WebGPU replay advanced one recorded second per animation
frame, including wind and weather updates. The inspection camera followed
position and heading with a fixed −7° pitch and level wings. Its paused
flight instruments can show POSITION LOST. This is an accelerated graphics
stress test. It cannot establish real-time endurance or identical GPU cost.
Each replay used 2,396 positions and maintained seven terrain levels.

The first control and revised runs each measured 16.7 / 16.8 ms median /
p95. Their p99 values were 33.3 and 33.4 ms. Out of 2,395 intervals, 9
and 12 respectively exceeded 40 ms. Streaming work was variable, with
7,306 and 7,070 loads respectively. The matched static views and these
route measurements give no evidence of a median or p95 regression in
the first pair. They cannot establish identical tail latency.

System load rose during the reverse-order pair. Another Chrome version
was consuming multiple CPU cores when sampled, and macOS reported no
thermal warning. The revised run measured 50.0 / 83.3 / 116.8 ms median /
p95 / p99 with 1,511 intervals over 40 ms and 13,208 loads. The following
control measured 50.0 / 83.4 / 133.3 ms with 1,533 over 40 ms and 11,395
loads. Both were substantially slower than the initial pair. The different
streaming workloads and concurrent activity preclude attributing this
change to any single cause. No terrain loads failed and no browser errors
were reported in any of the four runs.

The production build and Bjorli WebGPU smoke test passed. The 2560 × 2560
atlas comparison found zero changed pixels. Both benchmark files retained
their original SHA-256 checksums. All six M27 production comparisons
passed. The mean patch differences
ranged from 2.04 to 4.51 and detail ratios from 1.036 to 1.117.
Both frozen M35 views passed appearance, geometry, refresh and motion
checks with 142,692 instances, 845,498 triangles and 180 motion frames.
Median / p95 intervals were 16.7 / 16.7 ms in Explorer and 16.7 / 16.8 ms
in flight. All 597 foundation tests passed with no skips on Node 22.23.5.
The separate 51 focused tests overlap with that suite.

## M38 verification

Run the following from the repository root with Node 22 and local Chrome.
Use separate browser runs for each capture. The survey uses a paused AS 33 Me
at Bjorli with the blue thermals preset on June 21, high trees, 1440 × 900
and seven imagery levels. The final two low-sun poses use zero cloud
cover via the weather controls. It aims the normal camera controls through a
test-only Vite transform and saves captures and measurements in distinct
ignored directories under `tmp/m38/`.

```sh
node scripts/m38-sun.mjs --control
node scripts/m38-sun.mjs
node --test tests/babylon-sun-optics.test.mjs tests/babylon-camera.test.mjs tests/m19-sun.test.mjs tests/m37-sea-horizon.test.mjs tests/sun-glare.test.mjs
npm run test:foundation
npm run build -- --outDir tmp/m38/production
node scripts/m35-forest.mjs m38-sun
node scripts/m35-compare.mjs m38-sun
node scripts/m27-visual.mjs tmp/m38/production m38-sun
node scripts/m27-compare.mjs m38-sun
FLIGHTLINE_BUILD_DIR=tmp/m38/production FLIGHTLINE_SMOKE_DIR=tmp/m38/flight npm run test:flight-webgpu
```

Choose a fresh capture label on subsequent M27 and M35 runs.

### Second pass compared with the initial M38 implementation

The same nine camera poses ran with the original M38 shaders saved locally
and with the revised shaders. The `--control` flag instead selects the earlier
pre-M38 path. The table shows mean weighted 8-bit display values in a ring
80–110 pixels from the solar centre. The survey now checks this wider
region as well as the inner 12–18 pixel ring and two opaque obstructions.

| View | Initial M38 | Revised |
| --- | ---: | ---: |
| 20:00 external | 210 | 234 |
| 08:00 cockpit | 201 | 229 |
| 12:00 cockpit | 195 | 231 |
| 22:15 external, clear | 185 | 210 |
| 05:15 cockpit, clear | 210 | 229 |

In the revised inner ring the fuselage and cloud views both measured 147,
while direct morning and evening views reached 250 and 254. The separate
external flare switch retains sky scattering and direct glare.

On an M5 MacBook Air with 16 GB, macOS 26.6, AC power and lid open,
Chrome 159.0.8154.113 WebGPU stayed at render scale 1.00. The 240-frame
windows facing the sun in chase and cockpit, and looking away in chase,
each recorded 16.7 ms median in both versions. The 95th percentiles were
16.7–16.8 ms. These are short presentation measurements at 60 Hz. They
cannot rule out extra shader cost within the frame budget or establish
long-flight performance.

Both M35 checks passed with 142,692 instances and 180 motion frames.
Explorer recorded 16.7 / 16.7 ms and flight 16.7 / 16.8 ms median / p95.
All 12 focused and 594 foundation tests passed on Node 22.23.5 with no
skips. All six M27 comparisons passed with seven imagery levels and
zero reported streaming failures. Both frozen benchmark files retained
their original SHA-256 checksums. The production build and Bjorli WebGPU
flight smoke test passed with zero differing pixels in the 2048 × 2048
terrain atlas check.

### Initial M38 measurements

MacBook Air M5, 16 GB, macOS 26.6, AC power, lid open, Chrome
159.0.8154.113 WebGPU. Browser captures ran sequentially with idle system
and display sleep prevented. Each timed view recorded 240 animation
intervals after settling. All three stayed at render scale 1.00.

| View | Earlier median / p95 (ms) | M38 median / p95 (ms) |
| --- | ---: | ---: |
| External, facing the sun | 16.7 / 16.7 | 16.7 / 16.8 |
| Cockpit, morning sun | 16.7 / 16.8 | 16.7 / 16.8 |
| External, looking away | 16.7 / 16.8 | 16.7 / 16.7 |

In a separate diagnostic, a temporary browser probe added WebGPU timestamps
around 240 swap-chain render passes per view, with normal intermittent GPU
timing disabled. It resolved the queries after sampling. Median times
for external, cockpit and looking away were 5.90, 3.60 and 3.67 ms in the
control, then 0.33, 0.26 and 0.26 ms with M38. The large shift even facing
away, one zero reading and wide variance make these unsuitable for
attributing a speedup or bounding the shader's incremental GPU cost.
The repeatable result is the matched 60 Hz presentation cadence in the
short survey. These runs do not measure cross-country endurance.

A separate local WebGPU check isolated the output math using the same
1440 × 900 synthetic RGBA16F texture with a bright patch in every case.
It rotated the draw order of four full-screen quads with 12 warmups
and 120 timed draws each. The mean / p95 in ms was 1.280 / 2.425 for
AgX alone, 1.234 / 2.490 for external flare, 1.227 / 2.490 for cockpit
glare and 1.293 / 2.490 with the sun away. These differences were small
relative to timing variation. The fixture excludes atmosphere rendering,
terrain streaming and presentation.

The mean display luma in a 12–18 pixel ring around the projected centre
increased from 200 to 247 in the external view and from 191 to 244 in
the morning cockpit view. With the fuselage over the sun it measured
141 and 144, respectively. These are weighted 8-bit display values at
the fixed survey resolution. They measure the appearance of the glow.
The evening cloud-edge view and the flare toggle
were checked separately. The off setting retained the bright solar core.

The 12 focused tests and 594 foundation tests passed on Node 22.23.5,
with none skipped. The production build passed. Both M35 views passed
appearance, instance, triangle, motion, refresh and frame-time checks
with 142,692 instances each. All six M27 comparisons passed with seven
imagery levels. SHA-256 checks matched the original M27 and M35 files.
The production flight passed the WebGPU smoke test with zero changed
pixels in the 2048 × 2048 atlas comparison. In the production planner the
flare switch defaulted to on and retained the off setting across reload
and launch into the AS 33 Me.

## Legacy Three.js preview

The following describes the standalone WebGL reference used before the
Babylon migration. Its render target and metering settings apply only there.

The old overlapping orange sprite and broad painted solar spot were replaced
with a single antialiased HDR disk in the sky shader. Angular radius is 0.004675
radians, matching the default documented by Takram:
https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/atmosphere

The scene-calibrated radiance is not a fully photometric atmosphere. Solar color
warms at low elevation. A compact forward-scattering aureole belongs to the sky;
optical glare belongs to the final output pass, before its tone/color transform.

`sun-glare.js` samples nine positions across the projected solar disk into a
1×1 GPU visibility target, using the final HDR scene including clouds, terrain,
opaque cockpit and canopy. This gates saturated three-scale bloom, broad veiling
glare, subtle six-blade aperture rays and two diffuse lens ghosts. Camera-style
metering reduces exposure by at most 13%. No CPU pixel readback or full-resolution
blur chain is used. Screen-edge fading prevents popping.
Zoom is handled using the camera projection matrix rather than fixed pixels.

This is a camera-like approximation, not a naked-eye view or MSFS's renderer. Visibility
is inferred from HDR brightness, so exceptionally bright reflections overlapping
the projected solar disk could contribute. Rays and ghosts are artistic optical
approximations, not spectral lens simulation or time-dependent retinal adaptation.

The M103 browser check at `/tests/sun-glare-preview.html` uses the flight WebGPU sky and optics for clear, blocked and zoomed views. The original WebGL comparison remains at `/tests/fixtures/webgl-sun-glare-preview.html`, with the corresponding unit tests in `tests/sun-glare.test.mjs`.
