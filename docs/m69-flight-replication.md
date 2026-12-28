# M69 · Frya flight replication

Open [the Frya exercise](http://127.0.0.1:4174/?location=frya&aircraft=as33me&m69=1)
on the active Vite port, or choose **M69 · Fly a recorded track** at the Frya
AS 33 Me briefing. The local default is the **ASG 29E 18m**, 24 May 2026.
The log begins at 12:10:50 UTC and spans 2 h 09 min 49 s. Playback begins
at the first detected climb. Select **Start of log** for the entire track.

## Data and controls

1. **Import local IGC** reads a local file up to 16 MB in the browser.
   Use the [ASG flight](https://www.soaringspot.com/en_gb/download-contest-flight/5426-10924064778?dl=1)
   or other [Frya competition logs](m28-calibration.md). Local development
   uses ignored files under tmp/m69-compare, with 778.igc for ASG and 779.igc
   for the Discus browser test. No raw records are bundled. A fresh build
   can use the file picker. The current exercise covers tracks within
   50 km along each axis of Frya. It uses the Starmoen Kartverket grids
   reprojected to ENRI. Distant imagery can load after a seek.
2. **Historical weather** uses the M28 fixed 12 UTC study of Bjorli,
   Fokstua and Venabu for the contest date. Near-ground background wind
   at the aircraft is corrected to the station coordinate frame. Terrain
   flow, cloud structure, inversion and thermals remain estimates.
   Other dates use the fair preset. The game does not change the pilot's
   saved weather preset here.
3. **Ghost** toggles the cyan reference glider, bearing marker and map dot
   during a challenge. The reference is synchronized to simulation seconds.
4. **Replay** offers chase and overhead cameras, 1–60×, climb jumps and a
   scrubber over the altitude profile. The existing AS 33 Me represents
   the recorded aircraft visually. Track and altitude drive position.
   Heading, bank and pitch are approximations from motion. Only valid A
   fixes are used. Times roll over midnight. Long gaps are labelled and
   excluded from takeover and circle fitting. The first eight pressure
   heights at an apparent runway departure are levelled to ENRI + 1 m.
   GPS height is the fallback for a constant pressure channel. These
   are estimates of MSL. GPS ground speed differs from indicated airspeed.
5. **Reconstructed lift** is optional training assistance. The detector
   examines 90 s windows every 15 s, requiring at least 1.5 consistent turns
   and 0.3 m/s net climb. A velocity-circle fit estimates drift. Median
   distance from the drift-corrected centre estimates orbit radius, used
   as an assumed Gaussian width. The proxy adds 0.8 m/s for circling sink.
   Use the strongest nearby estimate with height and time fades. Only lift
   in excess of positive model thermal strength is added. This cannot
   identify actual core width, launch power or the cause of every climb.
6. **Comparison** shows reference and pilot altitude, ground speed, climb,
   separation and altitude difference. The 3D marker reports slant range.
   **Weather & calibration → Save comparison** exports the scores, fitted
   orbits and paired samples locally. Save before restarting or importing.
7. **Fly from here** starts the AS 33 Me 85 m behind the selected airborne
   reference on its track heading, at its altitude, with standard trimmed
   AS 33 start speed and the existing 120 Hz model. R restarts this leg.
   Select Replay to leave the cockpit. The challenge is free flight with a
   time-matched reference, without steering or position correction.
8. **Independent air** is the default. The calibration pass uses a separate
   weather instance, nine positions per non-overlapping 90 s window and
   estimated circling sink. Fit one thermal multiplier bounded to 0.65–1.35
   by least squares on the earlier half. Evaluate mean absolute climb error
   on later windows. **Calibrated trial** applies this tentative factor
   only for the chosen attempt. The historical preset previously used
   competition aggregates. Later windows are held out of the M69 fit only.
   Large errors can reflect missing or misplaced cores. They do not justify
   changing overall lift strength. Reconstructed assistance does not feed
   the fit. The rolling detector differs from the stricter M28 benchmark.

## Verification

Use Node 22 and Vite. Keep test captures, comparison exports and raw
flight logs in ignored local storage.

- `node --test tests/m69-replica.test.mjs` checks time, rejection, interpolation,
  wind, drift, climb, width, reconstruction limits and holdout isolation.
- `M69_URL=http://127.0.0.1:4174/ node scripts/m69-check.mjs` exercises
  Chrome with the two local logs. It creates a new tmp/m69-browser-* folder.
- `node scripts/m66-check.mjs` checks the frozen inventory and air replay.
  The shared game.js integration is expected. Run `npm run build` separately.

The local Chrome run at 1440 × 900 loaded the 7,777-fix ASG record, switched
camera, sought to 14 minutes, entered reconstructed flight, toggled the
ghost, downloaded a comparison and imported the Discus record. Six early
and five later windows yielded a multiplier at the lower bound. Later
mean absolute error changed from 1.61 to 1.57 m/s in this run. Another
run gave 1.33 to 1.35 m/s. Terrain detail and scene state can differ
between runs. The gain is exploratory and independent air stays selected
by default. Neither run validates the weather over the whole flight.
