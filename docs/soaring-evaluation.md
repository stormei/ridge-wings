# Bjorli / Schänis engineering evaluation

Run `npm run audit:soaring`. Downloads 25 z11 public Terrarium DEM tiles per
location from the same elevation service used by the game, caches in
`/private/tmp/ridgewings-weather-dem`, and records SHA256 hashes in
`soaring-terrain-audit.json`. Airport coordinates/elevations match game.js.
No synthetic mountain is substituted. DEM sampling matches the game's
bilinear pixel convention. This is coarser than Bjorli's local DTM overlays.

## Upgrade identified by the audit

Overlapping rising packets previously added their velocities together. Mature
plumes therefore approached the strength cap simply because several vertical
packet envelopes overlapped. The B-profile slice now averages overlapping
samples of the same plume, retaining attenuation for sparse/decaying packets.
The old 0.65 overlap-compensation multiplier was removed: a mature isolated
3 m/s packet now samples at 3 m/s. Regression tests cover both identities.
The A profile and renderer settings are unchanged. Cloud supply uses the same
corrected plume velocity, so cloud evolution can change indirectly.

## Measured results (specified fair-day scenario)

Wind 4 m/s from west, cover 30%, fixed sun vector, 900 m above airport datum.
Choose the strongest eligible sampled core, then prescribe an 80 m radius
circle that follows its centre for 180 seconds, sampling every 2 seconds.

| Metric | Bjorli | Schänis |
|---|---:|---:|
| Mean air lift on prescribed circle | 1.56 m/s | 1.17 m/s |
| Minimum / maximum air lift | 1.22 / 1.91 | 0.72 / 1.65 |
| Missing core samples | 0 / 90 | 0 / 90 |
| Net with assumed 1.1 m/s banked sink | +0.46 m/s | +0.07 m/s |
| Selected ridge lift, 150 m AGL, 8 m/s wind | +2.54 m/s | +3.91 m/s |
| Same ridge, reversed wind | -2.05 m/s | -3.02 m/s |
| Same ridge, 1,500 m higher | +0.26 m/s | +0.33 m/s |

Night-start scenarios have no solar thermal sources at the tested level.
Dry daytime profiles retain lift. Stable cases have no qualifying cores above
the suite's 1,000 m ceiling cutoff; this does NOT mean no low-level lift exists.

Independent JSBSim LS8 straight-flight checks at the suite's default altitude:
still air -0.86 m/s; uniform +2 m/s air produces +1.12 m/s aircraft climb;
uniform -2 m/s air produces -2.85 m/s descent. This verifies sign and response,
not autonomous thermal centring. These flight checks use the installed FDM.

## JSBSim circling and thermal entry

Run `npm run audit:soaring-flight`. The test pilot flies the LS8 with speed,
bank and rudder control. It holds several banks in still air, then enters an
authored asymmetric thermal from the side with a 4 m/s drift. The test records
climb, air lift, sideslip, load factor and the compensated variometer.

| Trial | Mean climb |
|---|---:|
| 25° target bank at 50 kt | −1.24 m/s |
| 35° target bank at 54 kt | −1.55 m/s |
| 43° target bank at 57 kt | −1.90 m/s |
| 35° target bank with 150 kg ballast at 62 kt | −1.84 m/s |
| Drifting thermal entry at 53 kt | +0.62 m/s |

The controller's thermal case is a repeatable synthetic field. Local thermals
and wave still need pilot validation over the real Bjorli and Schänis terrain.

## Remaining uncertainties

- The circles are ideal moving tracks, not autonomous JSBSim manoeuvres.
- Banked sink is not calibrated: at 1.4 m/s assumed sink the Schänis circle
  loses height. Do not call these universally sustainable climbs.
- Terrain is real, but land classes are unknown and water masks are omitted
  from this offline harness. It is not identical to the live scenery feed.
- Sun is a controlled vector, not a site/date ephemeris in this audit.
- CPU timings exclude terrain streaming, GPU clouds and browser frame pacing.
- One selected core and ridge per site cannot establish regional realism.
- No pilot validation, atmospheric observations, wave/rotor validation or
  forecast accuracy is claimed.

Next validation priority: circling through the regional weather field with wind
shear, plus offline land/water classification matching the game. Keep these
gaps separate from the currently passing behavioural regression checks.
