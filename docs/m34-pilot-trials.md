# M34 · Bjorli pilot trials

Open [Pilot trials](http://127.0.0.1:4173/?setup=1&section=pilots) in the local Vite build. Share the [Norwegian pilot card](m34-pilotkort-no.md) with testers. Remote pilots need an accessible deployment or their own local build. The loopback address only reaches the simulator on the current machine. No invites, accounts or uploads are part of this workflow.

## Protocol bjorli-1

All three scenarios use the AS 33 Me, cockpit view, the Bjorli runway heading, realistic assistance, no lift guide, 1× simulation speed, 1.5 s vario damping, regional airflow, seed 731 and 24 May 2026 at 14:00 Oslo time. Each scenario link creates a fresh plan independent of the pilot's saved planner conditions. The weather clock resets on restart. The fixed air mass evolves in simulation time. These are synthetic repeatable exercises with no live provider dependency. The thermal case uses the [Frya calibration](m28-calibration.md). The ridge and wave cases use the stable profile. They exercise preset weather, not the archived MEPS replay. No flight model coefficients changed.

| Exercise | Link suffix after the simulator origin | East, south of ENLB in m | Height AGL | Wind from | Turbulence |
| --- | --- | --- | ---: | --- | ---: |
| Thermal centring | `/?location=bjorli&aircraft=as33me&pilot=bjorli-1-thermal` | 2200, −1000 | 2100 ft | 293° at 8 kt | 25% |
| Valley and ridge | `/?location=bjorli&aircraft=as33me&pilot=bjorli-1-ridge` | 500, −1750 | 1800 ft | 210° at 18 kt | 25% |
| Mountain wave | `/?location=bjorli&aircraft=as33me&pilot=bjorli-1-wave` | −3750, −1250 | 4800 ft | 217° at 27 kt | 32% |

Use the same build and controller calibration for repeat attempts. Ground contact and atmospheric relief remain separate. A preset starts the same air mass, but path, pilot inputs, terrain availability and graphics timing can affect outcomes. Rotate the order of exercises across pilots and record repeat flights separately. Avoid presenting model targets before pilots score the experience.

## Debrief and collection

The flight recorder takes a sample every half second of simulated time. Flight analysis retains up to 20 flights in the browser's IndexedDB. Its existing 21,600 sample limit covers about three simulated hours. Use End & review before leaving the page. Closing the tab can lose the current run. The marker button and F8 store up to 100 simulation timestamps. Selecting a marker moves the replay cursor. Each flight has one editable feedback form, with a whole-flight or time-specific comment, optional experience band and optional 1–5 ratings. Enter at least one rating or a comment. Saving again replaces the previous response.

Use Save & download to retain the combined JSON before old logs roll off. The file includes a flight ID, creation and feedback times, trial metadata, settings, terrain snapshot, markers, ratings and notes. Existing track coordinates are metres east, up relative to airport elevation and south. Heading is radians. Airspeed is knots. Additional fields include bank and flap degrees, brake fraction, motor rpm, total-energy vario, wave, rotor vertical velocity, turbulence and valley east/north components in m/s. Components are instantaneous solver outputs while total lift and horizontal winds are filtered. Ratings are subjective. A marker identifies a time of interest, not a verified defect.

Pilots choose whether to send a report using a channel agreed with the organiser. The organiser selects returned files together under **Review returned pilot reports**. The page groups compatible reports by exercise, counts each flight ID once, and shows means and sample counts for rated categories plus individual notes. A later file with the same ID replaces an earlier one in the selection. Aggregation is in memory only. Counts represent flights, not unique pilots. Save original files separately and treat comments as potentially identifiable. There is no backend submission or remote pilot dashboard.

## Verification

- `node --test tests/flight-recording.test.mjs tests/m34-pilot.test.mjs` checks recording, markers, feedback validation and repeated atmospheric forcing at all three starts.
- `node scripts/m34-pilot-smoke.mjs` uses Chrome with WebGPU at 1440 × 900 and a temporary browser profile. It starts each trial, checks the sampled lift and launch position, marks a moment, opens analysis, saves and downloads a Norwegian comment, reloads it and reviews all three files together. Logs and captures are under ignored `tmp/m34/`.
- `npm run test:foundation -- --webgpu` runs the wider regression checks and production build. These are short automated checks. Experienced pilots have yet to assess the exercises.
