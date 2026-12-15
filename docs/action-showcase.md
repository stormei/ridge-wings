# Alex action showcase — first edit

Open **Action showcase** on the homepage, or **About → Play action showcase · Alex** in Flight setup. The original Clear Skies showcase is unchanged. Exit returns to the homepage; the ending Flight setup button opens setup.

Track: `public/audio/alex-morgan-advertising.mp3`, 119.832 seconds. User-supplied Alex Morgan recording; public redistribution permission remains unverified. Timing is based on measured energy changes (approximately 108 BPM), not a claimed listening/beat-perfect editorial pass.

| Seconds | Shot |
| --- | --- |
| 0–7 | Short RidgeWings introduction |
| 7–27 | Bjorli cockpit winch launch |
| 27–44 | External cloud passage |
| 44–62 | Physics-driven ridge tracking |
| 62–78 | Contour-following slope flyby past a fixed hillside camera |
| 78–100 | Molde side view, rising pullback and right bank; My fjord water2 |
| 100–113 | Final cloud pass |
| 113–119.832 | RidgeWings / Flight setup, held another eight seconds |

The audio clock controls cuts. Muting does not stop playback. Space pauses/resumes when the showcase background has keyboard focus; Escape exits. In development, Home restarts and Alt+Right advances a shot.

## Launch implementation

`ShowcaseWinchDynamics` uses the installed LS8 JSBSim model at 120 Hz. A speed-governed drum applies cable force through `external_reactions/winch_hitch`, directed toward a stationary ground anchor. Elevator/rudder/aileron commands control the aircraft; airborne position and attitude are not overwritten. The pilot eases the nose down before releasing tension at 16.8 seconds into the launch shot. This short cinematic launch reaches roughly 100 m above the field; it is not a complete operational winch simulator or flight-training implementation.

The runway is presentation dressing aligned with the existing Bjorli airport metadata. An action-only terrain flatten covers the strip; other showcase/gameplay terrain is unchanged. The existing cloud corridor fix is shared unchanged.

## Checks

`node --test tests/showcase-action.test.mjs tests/showcase-flight-dynamics.test.mjs tests/showcase-cloud-corridor.test.mjs tests/showcase-music.test.mjs tests/showcase-molde.test.mjs tests/showcase-molde-integration.test.mjs`

Checks include continuous cuts, original-track preservation, a finite/stable launch and release, pause/replay, clean return to normal flight dynamics, Molde framing and the Takram corridor patch.
