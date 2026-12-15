# Atmospheric profile A/B trial

Weather → Soaring atmosphere selects the original model (A, default), or B:
fair, blue/dry, stable. Selection is saved with weather settings. B uses a
regional mixed-layer condensation height, independent inversion and a bounded
dry-parcel buoyancy-depth approximation. Wind speed/direction varies smoothly
with height. Heights in the implementation are relative to airport elevation;
the live weather summary converts them to MSL.

The legacy cloud-base slider controls only A. B passes its condensation height
to the existing cloud renderer; shader, cloud shape, water and imagery are
unchanged. Cloud occurrence still uses the existing cover/lifecycle gates.
This is not a saturated parcel solver, forecast, or full boundary-layer model.
Model B now retains per-trigger heat, releases bounded rising parcels, and
advects existing parcels through height-dependent wind. Ten-second state steps
use continuous position extrapolation between updates. Shading cools stored heat
gradually. New/long-inactive regions are equilibrated over 900 seconds using the
current conditions, not historical weather. At most 1024 sites and 18 parcels
per site are retained. Profile changes reset this experimental state.
The altitude slice blends overlapping packets into one representative core;
it is not a resolved multi-core fluid field. Valley circulation, complete
land-cover coverage and saturated ascent remain future work.
Scripted first-thermal training overrides weather lift; use free flight for A/B.

## Repeatable baseline

Run `node --test tests/atmosphere-profile.test.mjs tests/soaring-weather.test.mjs`.
Run `node scripts/benchmark-soaring.mjs` for fixed-seed, fixed-time flat, ridge
and valley sampling, including a map-like grid. Timings are CPU-only and exclude
real terrain lookup, rendering and network. Do not interpret them as FPS.

In-game `#game` has a `data-weather-profile` diagnostic containing model,
column, cached terrain cells and latest weather-update milliseconds (including
cloud-source sync on those updates). The existing `data-soaring-weather` gives
the sampled local air. These are diagnostic snapshots, not a GPU profiler.

Compare A/B in free flight with the same time, sun, wind and aircraft position:
1. Fair: find a core and climb toward its independent lift ceiling.
2. Blue: lift remains but thermal cloud caps are absent.
3. Stable: weak/shallow convection, with windward ridge lift still available.
4. Reverse wind across a ridge: windward/lee roles must reverse.
5. Repeat with Soaring Explorer on/off; record frame-time percentiles separately.
6. Return to A; legacy settings and cloud base must return unchanged.

Automated tests cover deterministic reversal and representative physical
relationships; real-airport flight performance and climb polar validation still
require manual testing. No claim of real-world meteorological accuracy is made.

## Thermal-driven volumetric clouds

### B-profile thermal structure validation

`node --test tests/thermal-core.test.mjs tests/thermal-parcels.test.mjs`
checks core lift, surrounding sink, integrated cross-section balance,
determinism, temporal continuity, dilution, ceiling slowdown and post-heating
decay. B profiles use an unequal two-lobe core with slow source-stable motion;
pulsing scales both updraft and return flow. Packets have deterministic release
variation and bounded height-dependent dilution/rise-speed taper. A remains
unchanged for comparison. These are original reduced-order approximations,
inspired by FlightGear's documented thermal/sink/lifecycle behaviour, not
copied implementation or empirically calibrated meteorological parameters.
Cross-section balance does not establish 3D mass conservation of the complete
field (vertical taper, overlapping sources and global caps remain).
Pilot evaluation of turn centring, climb rates and ceiling behaviour is still
required. No cloud shader, water, scenery or control bindings changed here.

Nearby scattered cumulus uses the condensation field from the lift simulation,
before native 3D erosion. An initialized empty field means blue thermals;
uninitialized setup previews and distant areas retain native regional weather.
The 19 km guide blends at its boundary. Above 65% requested cover, regional
weather progressively takes over (fully by 95%): a solar-only model cannot
generate an overcast deck after its own shading shuts off surface heating.
High cirrus remains independent. Test cover 0 -> 40 -> 100 -> 0 in setup and flight: layer
density must refresh as well as the coverage uniform, without reloading.
Ridge cloud sources trace 12 short upwind-to-downwind steps using the SAME
slope/shelter flow as aircraft lift; only upward condensation-level crossings
form caps. Calm, reversed/descending flow and insufficient ascent produce none.
This is a reduced-order 1.8 km streamline approximation, not CFD or a forecast.
Ridge sources are cached for five simulation seconds; thermal cloud updates
remain at 2 Hz. Ridge cap decay/transport and a terrain-backed setup preview
remain limitations. Native weather can still erode a weak cap out of visibility.
Red and green native weather channels are merged before shadow masking because
Takram's generator subtracts taller green cumulus from the red low-cloud field.
One physical cumulus layer avoids independently overlapping base/tower shells.
Half-float guide storage avoids quantization. Native shape repeat .0003, detail
repeat .006, density .2, detail amount 1, height bias .35 and filter width .6
follow the installed Takram defaults. Weather exponent .65 is the existing
coverage tuning. Custom erosion and primary-march patches
are no longer installed in gameplay; coordinate precision correction remains.
Profile B caps graphical cloud depth at the inversion above condensation;
legacy A still uses its cloud-depth slider. The non-volumetric performance
fallback has not been brought onto this lifecycle yet.

Condensed cloud supply responds over 55 seconds and evaporates over 150 seconds,
remaining wind-advected after the supplying parcel disappears. These are
reduced-order response times, not a liquid-water microphysics simulation.
The Soaring Explorer's **Cloud links** toggle shows the ground trigger, current
altitude core and cloud centre for up to four nearby linked sources. It is a
diagnostic aid; a lingering cloud does not guarantee usable lift below it.

Browser checks at Bjorli covered orbit views and the cloud-links toggle without
shader errors. Cloud appearance still needs visual validation; passing model
tests does not establish photorealism or acceptable GPU frame times.
