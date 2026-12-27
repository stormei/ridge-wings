# M64 thermal continuity

Choose **M64 · Takram thermal continuity** in Cloud mode in flight or
Terrain Explorer, or pass `cloudMode=m64`. Thermal Vision offers the
same choice in flight. Vanilla remains the Bjorli default without a saved
preference. M63 remains available as `cloudMode=moisture`.

## Scope and assumptions

* Only the input to the existing Takram moisture renderer changes. The
  underlying parcel motion, thermal velocity at the wings, condensation
  altitude, reservoir, wind solver, cloud appearance shaders, noise,
  sampling grids and adaptive quality policy are unchanged. Local density
  and position can change. A fixed pixel match is neither expected nor
  used to assess continuity.
* Sample net thermal motion at the advected centre of the same site
  400, 800 and 1,200 m under the nominal base. Retain the terrain and
  regional base checks. A break in the upper plume limits the contribution
  from lower levels. The weighted signal is a dimensionless estimate of
  sustained inflow, with greater weight near condensation. It cannot
  create lift or bridge a dry thermal to manufacture a cloud.
* The active foot follows the incoming side of the upper stream. Estimate
  the displacement from its measured horizontal tilt over at most one
  core radius of rise. Limit it to 40% of the cloud radius. The local
  weather patch and volume use the same target with their existing blend
  weights. Neither the camera nor the pilot's aim enters the estimate.
* The feed has a 20 s growth and 12 s decay time constant. Stored cloud
  water evaporates on the existing parcel clock. A weak reading need
  not mean evaporation. Short-term history is keyed by site, discarded
  on loss, time reversal, gaps over 10 s, model changes, or a base
  shift of at least 100 m. Probe values expire after 5–8 s, 45 m of
  core movement or a height change. The thresholds are simulator
  assumptions, pending calibration against measured trajectories.

## Verification

Run from the project root with Node 22. The last command takes the
directory printed by the route runner. The audit assumes the June 21
strong afternoon test conditions below and writes only to stdout.

```sh
node --test tests/m62-thermal-weather-map.test.mjs tests/m63-moisture.test.mjs tests/m64-continuity.test.mjs tests/thermal-vision.test.mjs tests/m51-cockpit-pilot.test.mjs
npm run build -- --outDir tmp/vision/m64/build
caffeinate -is node scripts/bjorli-molde-realtime.mjs --m64 --cover=44 --wind-from=135 --wind-kt=9
node scripts/m64-continuity-audit.mjs tmp/bjorli-molde-XXXXXX
```

348 tests passed in the expanded cloud, weather, cockpit and lift guide
suite. Production bundling passed. All 24 historical atmosphere and
M27/M35 baseline hashes matched. The visual pilot, atmosphere sources,
Takram renderer and M63 moisture volume also matched their pre-M64 hashes.

## Matched reconstruction

Both models received the same caps at the recorded one-second track
points. This separate Node reconstruction uses the regional atmospheric
surface and alternates evaluation order. It measures sampling through
moisture rasterization after the first minute, excluding the common
weather solver, presentation and GPU. The flight normally refreshes
the input twice per second. Counts can differ from the browser observer.

| Recorded track | Model | Feed state changes | Sum of absolute feed changes | CPU median / p95 ms | Median offset | Directly below above +1 m/s |
|---|---|---:|---:|---:|---:|---:|
| Previous M63 | M63 | 208 | 158.1 | 1.18 / 1.76 | 829 m | 29/81 |
| Previous M63 | M64 | 195 | 104.7 | 1.11 / 1.63 | 682 m | 42/81 |
| Revised M64 | M63 | 153 | 136.4 | 1.23 / 1.95 | 961 m | 31/79 |
| Revised M64 | M64 | 152 | 82.3 | 1.15 / 1.81 | 767 m | 36/79 |

The last two columns include sites judged feeding by both models at
the same closest reservoir approach within 2.5 km. The positions must
clear atmospheric terrain by 10 m. Compare the base to the advected
centre at aircraft altitude. M64 is more selective. On the revised
track it classified 81 of 124 sites as feeding versus 102 for M63.
Of these, 77 and 84 respectively had centre lift above +1 m/s. Higher
precision comes with fewer marked opportunities.

## Continuous cockpit flights

AS 33 Me airborne at Bjorli at 2,280 m MSL, 14:00 local, 44% low
and 18% high cloud, base 2,333 m MSL, wind from 135° at 9 kt.
These are controlled conditions. The existing automated pilot used
cockpit screenshots, camera geometry and the weather briefing to
select clouds. Terrain could veto a diversion. Instruments could guide
centring after commitment. For both M64 runs an ignored local copy of
the runner also logged Thermal Vision after draws with the guide off.
The observer never sent a target or lift reading to the pilot. Images
reproduced all 49 initial and 48 revised scan decisions offline.

| Version | 1× time | Distance | Positive turns | Combined height | Frame median / p95 / p99 ms | Frames >40 / >75 ms |
|---|---:|---:|---:|---:|---:|---:|
| Previous M63 | 42:10 | 106.43 km | 5/11 | +86 m | 16.7 / 33.3 / 33.4 | 402 / 21 of 138,224 |
| Initial M64 | 34:35 | 88.49 km | 2/5 | −18 m | 16.7 / 33.3 / 33.4 | 261 / 14 of 112,751 |
| Revised M64 | 36:45 | 93.31 km | 2/6 | −33.9 m | 16.7 / 33.3 / 33.4 | 313 / 19 of 120,485 |

Apple M5, AC, lid open, Chrome 159.0.8154.113 WebGPU, 1440 × 900,
high trees. The revised flight had 2,205.34 simulated seconds and
2,205.19 elapsed seconds. No page or renderer errors, hidden frames,
tile failures or LX sample gaps. The worst interval was 233.3 ms
versus 166.7 ms on M63. The existing adaptive cloud grid ran at
490 × 306 for five of 2,206 quality samples, around 32:03–32:07.
The rest were 720 × 450. Different trajectories and observer overhead
limit performance conclusions. Neither flight included a landing.
The revised flight reached the 500 m Molde gate at 860 m MSL with
654 m minimum terrain clearance. The LX showed Terrain conflict on
arrival, so this does not establish a clear final glide to the runway.

The first trial counted transient net sink as evaporation. On the M63
track it produced 326 feed state changes and higher CPU cost. The revised
model separates weak feed from drying and adjusts probe timing. The
revised browser observer recorded 76/81 feeding sites above +1 m/s
at the same-ID core and 39/81 straight below the diagnosed foot. At
500–1,200 m below base this was 33/35 and 11/35 with a 1,269 m
median offset. These internal readings include off-screen sites.

The two gains were 6.3 and 47.8 m. At 06:37 and 14:21 the pilot
encountered lift but stayed inside the likely core for only 13/67
and 3/19 samples respectively. At 09:48 no diagnosed base matched
the projected edge. At 12:10 two bases overlapped and the turn
stayed at least 335 m from the nearer candidate's core. Each failed
turn lost about 22 m under the pilot's exit rule. The revised result
does not demonstrate improved visual climb success. A single dark
edge is a poor estimate of the centre of a broad or overlapping base.

A separate Chrome check exercised the flight shortcut from Vanilla,
Explorer switching among M64, Vanilla and M63, camera rotation, Thermal
Vision opacity, keyboard toggle and close. The Explorer view showed
a feeding base 880 m from the core at 850 m AGL. The overlay stayed
off throughout the timed flights.
