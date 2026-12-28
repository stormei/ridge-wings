# M71 · AS 33 Me ground practice at Bjorli

Open [Ground, self-launch & landing](http://127.0.0.1:4174/?location=bjorli&aircraft=as33me&cloudMode=m66&m71=1)
on the active Vite port and select the M71 button. The normal Bjorli Me
briefing also links to the exercise. Selecting a tab starts a new run.
R repeats the current start. Save any evaluation notes before changing runs.

- **Launch** starts with a cold cockpit on the right tip. Close and lock
  the canopy after checking the controls. The optional runner raises the wing
  after locking. Release the brake and apply power with the coach.
- **Asphalt** and **Grass** start rolling without motor power at 19 kt
  on the centreline or 12 m to its right. Use Q/W or rudder, arrows or
  stick and B or the controller wheel brake. C switches view.
- **Landing** begins 620 m before the threshold at 50 m above runway
  elevation, gear down. The simulator flies the approach, flare and
  rollout by default. Select Take control or move the stick or pedals.
  A/Z adjust airbrakes. The coach displays first-contact sink rate,
  bounces and travel since contact.
- Once parked, stow any deployed drive, isolate the CU-34 and drive
  breaker, stop the LX, disconnect supplies, open the canopy and release
  the harness. Pilot evaluation exports a local event log.

## Model and limits

The baseline already had wheel springs and dampers, fixed wheels, a belly
contact and two tip contacts, rolling and impact cues, a 30% moving brake
limit and the M68 checklist. M71 keeps the stored aircraft XML and other
starts outside this exercise unchanged. The exercise loads an in-memory
variant with an estimated 9° steerable tailwheel and three additive terms.
The existing 120 Hz JSBSim solve determines motion throughout.

1. The initial bank is 5.55° with the low tip close to the ground. Subsequent
   settling uses the original gear and structure contacts.
2. The runner is a damped roll moment capped at 780 lb ft, fading between
   5 and 8 m/s. It has no character model.
3. Steering fades between 8 and 18 m/s and requires tail contact.
4. Grass adds up to 0.052 of main-wheel brake demand. Grass is an off-strip
   approximation, including beyond the ends of the 850 × 12 m pavement.
5. A distance-based ripple loads the wheels and feeds cockpit, audio and
   controller cues. The grass amplitude is about four times the asphalt one.
6. Brake pressure ramps with held duration, releases progressively and
   remains capped at 0.30 when moving above 1 m/s.
7. Ground effect reduces an estimated induced drag component smoothly
   below 9 m. No change is made to the high-altitude glide polar.
8. Wheel contact captures pre-impact sink. A new contact after more than
   80 ms airborne at speed counts as a bounce. The native springs determine
   rebound. The landing controller uses normal surface and brake commands.
9. Tip contact drives scrape cues and the existing friction response. The
   ground-loop flag indicates over 55° accumulated heading change on the
   wheel while moving. This can include a deliberate sharp turn.
10. Shutdown uses live cockpit controls and requires a stopped glider.

These are simulator estimates for light wind. The exercise initially selects
260° at 3 kt and 8% turbulence without saving a weather preference.
Stronger winds, slope, gear-up landings and collision damage are outside
the validation. The guided approach applies only to the Landing practice
start. Return from a normal launch is manual.

## Verification

Run `node --test tests/m71-ground.test.mjs tests/m68-launch.test.mjs` for
the 120 Hz flat-ground fixtures, reset regression and event logic. For the
rendered terrain, start Vite and run `M71_URL=http://127.0.0.1:4174/ node scripts/m71-check.mjs`.
Chrome saves captures in a unique ignored tmp folder. Run
`node scripts/m66-check.mjs` and `npm run build` separately.

In Chrome at 1440 × 900, the assisted practice landing after both surface
runs showed 0.8 m/s descent at contact, no bounce, 251 m rollout and a
stop 1.2 m left of centre. After shutdown and restart the powered departure
reached 5 m AGL at 63 kt, 0.6 m right of centre. The browser test used
keyboard and coach controls. Physical controller vibration was not measured.

## Ground shadows

The AS 33 Me at Bjorli retains Babylon's existing directional shadow.
The runway paint now receives light and shadow. Soft contact shading under
the fuselage, wheels and each wing fades independently with clearance.
This uses approximate local points on the airframe and the flat airport
datum, with a separate height for the raised pavement and paint. A patch
can clip at the pavement edge or on uneven ground. The effect is limited
to the runway and nearby grass and does not feed back into JSBSim.

Run `node --test tests/m71-shadow.test.mjs` to check height selection and
fade. In Chrome press C and drag to look down at the parked glider. Compare
the low right tip with the raised left wing, then select Grass and observe
the rolling glider alongside the runway.

## Runway edges

The flight scene previously drew asphalt at 35 cm and paint at 38 cm
above airport datum. Bjorli cuts out the terrain below the runway, so the
gap was visible from the side. All paved starts now draw the top at 5 cm
(1 cm above the normal 4 cm terrain lift), with paint at 5.5 cm. A narrow
bevel around the perimeter extends below the terrain. The flat runway
width, length, texture coordinates, JSBSim ground and grass starts are
unchanged. The bevel assumes graded ground near airport elevation. It
does not adjust separate apron meshes or correct missing elevation tiles.

Run `node --test tests/m71-pavement.test.mjs tests/m71-shadow.test.mjs`.
The geometry checks cover ten paved dimensions. Chrome checks covered the
Bjorli parked and grass rollout views and the parked Me at Molde.

## Rudder direction

On the AS 33, positive JSBSim rudder command means left pedal. Convert
the right-positive controller axis once after applying the saved profile.
The stick now matches Q (left) and W (right). The control indicator uses
positive right. The Me pedal and rudder clips have opposite endpoints,
so the flight controls sample them in opposite directions. No flight model
coefficients, assistance commands, clip data or saved bindings changed.
If Reverse was enabled to compensate for the old mapping, clear it.

Run `M71_URL=http://127.0.0.1:4174/ node scripts/m71-rudder-check.mjs`
on the active Vite port. Chrome with a simulated Xbox axis and Q/W showed
the expected heading and indicator signs on asphalt and on short final.
The test holds each input for 1.5 seconds. It does not check physical hardware.
