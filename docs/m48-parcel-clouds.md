# M48 — Reading cumulus in flight

In Bjorli **Soaring weather**, the camera, reflections and shadow atlas sample the same condensation field. The existing thermal solver supplies the amount of condensed water, position, current supply and developed top. A growing cloud can form in a gap in the procedural weather. A cap with sustained supply has a more coherent base and fuller crown. Once detached it drifts in the wind, becomes ragged and loses depth and opacity. A dry ascent creates no cap. The flight model, surface heating, atmospheric forces and parcel timing are unchanged.

Use Weather (O) or the Explorer selector to choose **Soaring weather**. A saved **Takram Vanilla** or **Weather profile** preference remains a visual comparison without parcel coupling. Append `&scenery48=0` to a Bjorli URL for the M47 comparison. The M27 and M35 baseline files remain untouched.

## Implementation and limits

The existing 192 × 192 guide covers 19 km around the glider or Explorer camera. It follows the camera in whole texels to keep the world positions stable. At each texel the strongest footprint supplies the parcel channels. R retains the smoothed regional preference, G carries unsmoothed condensate, B stores tapered depth in 8 m increments up to 2,040 m and A carries current supply. The guide is RGBA8 instead of R8, adding 108 KiB per upload at up to 2 Hz in normal flight or 1 Hz in Explorer. The visible, reflected and shadow rays share one guide lookup per low-deck sample. A parcel may require work in previously empty space. No new render passes, ray steps, texture bindings or external assets are required.

The regional weather column supplies the local base and limits the top. The cloud renderer uses Takram shape, turbulence and fine detail textures to erode the envelope. The transfer from supply to shelf thickness, edge breakup and opacity is artistic. It is not a numerical simulation of cloud droplets. In particular, very shallow caps can fall between ray steps. Strongly overlapping sources share a texel. A closed deck, distant weather outside the feathered guide and independent regional clouds still follow the regional model. Visible cloud does not guarantee a climb directly below. Wind shear offsets the lower core and residual condensate can persist after the lift ends.

## Verification

Run `node --test tests/m48-*.test.mjs tests/thermal-*.test.mjs tests/soaring-weather.test.mjs tests/cloud-near-detail.test.mjs` and `npm run build -- --outDir tmp/m48/build`. The deterministic fixture compares the simulated thermal component 100 m below fed caps with samples 700 m to the side. A separate supply cutoff test uses 5 m/s wind and verifies 600 m of drift in 120 seconds, loss of depth and eventual clearing. These checks exercise the solver and GPU input, independent of pilot skill, terrain, weather observations or visibility through the canopy.

### First measurements

The 145 M36–M47 and related rendering checks and 52 parcel, atmosphere and cloud checks passed, as did the production build. SHA-256 checks against the original M27 and M35 files passed. In the flat fair-weather fixture with 3 m/s wind, a separate exact-centre probe at 100 m below base averaged +0.90 m/s of thermal motion at 33 sources with supply above 0.4 and −0.03 m/s at the offset points. At 500 m below base the same vertical projection averaged −0.05 m/s. The displaced core matters.

Local Chrome 159 WebGPU on Apple M5, 1440 × 900, cinematic cloud quality, standard atmosphere, 720 × 450 cloud buffer. The ignored Vite inspection harness pinned time and sampled the solver with the Explorer clock for the paused AS 33 Me cockpit camera. It reported 296 source records. In separate valley / near-cloud windows the M47 median was 16.7 / 33.2 ms and M48 was 16.7 / 16.7 ms. All four p95s were 33.4 ms. The windows vary. In a separate paired shader run using the same frames and shared M48 guide, M47 / M48 cloud motion GPU medians were 1.51 / 1.57 ms in the valley and 2.13 / 2.23 ms near cloud. This is a small measured shader cost. No overall speedup or guarantee of unchanged performance follows from these short windows.

Explorer was also inspected with an isolated simulated source at 1,375 m above the airport datum, a forced supply cutoff, 5 m/s wind and fixed background. The modelled cap depth went from 648 m to 468 m at one minute and 373 m at two minutes, then cleared before the final sample at 490 seconds. The rendered remnant visibly fragmented and drifted. The mature dome still looks overly regular. No continuous cross-country flight or pilot validation was performed in this pass.

## M48 completion — crown shape and wind shear

The model samples horizontal wind at the advected cloud's base and developed top in scene metres (east and south). Their difference displaces the crown using a nominal 4 m/s vertical development speed, at most 140 seconds and 48% of the source radius. These are visual modelling assumptions. The existing parcel transport already advects the base. Uniform wind adds no extra tilt. This changes the rendered response to wind shear without changing the simulated forces on the aircraft.

The local depth channel uses this displacement and two oblique folds oriented by the stable source seed. Both travel with the cap. The shape is bounded by the original condensation footprint and thermal top. The lower condensate and supply channels remain in place. This is a height envelope, so detached anvils and overhanging crowns are outside its scope. The renderer keeps the previous pass count, textures, shaders and sampling resolution. The extra shear calculation and raster work happen on the CPU when the guide is refreshed.

### Visual cross-country check

Run `node scripts/m48-visual-flight.mjs` with Chrome, WebGPU and the local Bjorli terrain assets. The script starts a temporary Vite preview and writes PNGs, a one-second track, decisions and a separate atmospheric audit to an ignored timestamped directory under `tmp/`. It uses the M27 JSBSim glide harness at 120 Hz, the AS 33 Me with wing air samples, the M28 regional field and the strong preset. The surface wind is 4 m/s from 140 degrees and the nominal base is 2,333 m MSL. The simulation starts airborne at 2,280 m MSL over Bjorli with a fixed June 21 noon UTC sun.

The pilot follows fixed valley waypoints. At eligible one-minute intervals it looks up 26 degrees toward the next leg using an unobstructed, HUD-free Explorer camera at the glider position. The preview renders the same modelled cloud sources at the simulation time. The pilot reads only RGB pixels to identify possible lift, estimating the edge of a bright tower over a darker base. It estimates range with the preset base and applies an upwind offset using the configured wind. The controller never searches modelled lift or source coordinates. It uses position, heading, speed and altitude to fly and break off attempts. It skips the narrow valley legs, stops choosing targets after 65 km radial distance, and exits a turn at two circles, 100 seconds, 22 m of altitude loss or 65 m below base. The thermal component is scored after the run. Rendering is sampled at decisions, not continuous cockpit video or a real-time performance run.

Two development flights reached terrain. The first had poor orbit tracking, and the second kept turning in sink. The final controller uses banked turns, a loss limit and valley waypoints through to the fjord. The final run covered approximately 90.42 km in 2,459.625 simulated seconds (295,155 ticks), reaching 500 m from Molde at 909 m MSL. No landing was attempted. The aircraft briefly exceeded nominal cloud-base altitude by 22 m between the first two climbs. This test cannot establish whether the glider entered visible cloud.

| Sky sample | Turns | Altitude gain | Mean thermal component |
| --- | ---: | ---: | ---: |
| 03m 00s | 2.00 | +95.5 m | +2.48 m/s |
| 10m 00s | 2.00 | +49.2 m | +1.76 m/s |
| 24m 00s | 0.78 | −22.0 m | +0.44 m/s |
| 28m 00s | 0.09 | −22.0 m | −3.50 m/s |
| 33m 00s | 0.49 | −22.0 m | −0.02 m/s |

The two climbs gained 106.7 and 59.6 m in total energy height. The final three targets produced no sustained climb. This single preset run is evidence that visual cues can lead to lift. It cannot estimate pilot success rates. The pixel detector can confuse overlapping banks, and the lower core may be offset substantially from the visible base.

### Completion measurements

Matched isolated Chrome 159 WebGPU cockpit inspections on Apple M5 at 1440 × 900 used the same fixed weather, standard atmosphere, cinematic cloud quality and 720 × 450 cloud buffer. Before and after the crown change, both the valley and dense-cloud windows measured 16.7 ms median and 33.4 ms p95. Cloud motion GPU medians were 1.44 / 2.23 ms before and 1.44 / 2.00 ms after. The short samples cannot establish a speedup. An isolated Node raster benchmark with 302 sources increased from 0.17–0.19 to 0.25–0.26 ms median per guide refresh, excluding wind sampling. The lookup table keeps per-texel trigonometry out of the update.

The 145 rendering checks and 54 focused physics and cloud checks passed. Production build used `npm run build -- --outDir tmp/m48finish/build`. Both frozen benchmark hashes were verified unchanged.
