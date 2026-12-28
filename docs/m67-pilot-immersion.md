# RidgeWings — M67 Pilot Immersion and Cockpit Realism

We are continuing development of **RidgeWings**, a realistic, browser-based gliding simulator focused on Norwegian mountain soaring.

## 1. Project context

- **GitHub:** https://github.com/stormei/ridge-wings
- **Branch:** `main`
- **Frozen baseline commit:** `df17b0e`
- **Local project:** repository root
- **Rendering:** Babylon.js WebGPU
- **Flight physics:** JSBSim WASM at 120 Hz
- **Primary aircraft:** AS 33 Me and AS 33 Es
- **Primary location:** Bjorli airfield, Norway (ENLB)
- **Scenery coverage:** 105 km radius around Bjorli
- **Atmospheric simulation:** M66 thermal transport, moisture, wind, mountain waves and physics-driven Takram clouds.

Read `AGENTS.md`, `README.md`, the relevant documentation and existing implementation before making changes.

The project has completed 66 development milestones. We are now transitioning from graphics, scenery and atmospheric development to gameplay, realism and pilot immersion.

## 2. Frozen baseline — IMPORTANT

We have officially frozen the current graphics and atmosphere.

Read and preserve:

- `docs/m66-baseline.md`
- `benchmarks/m66.json`
- `docs/m66-parcel-transport.md`
- `benchmarks/m27-visual.json`
- `benchmarks/m35-forest.json`

The following systems must remain unchanged unless explicitly authorized:

- Terrain and scenery rendering
- Vegetation and forest distribution
- Rivers, lakes and waterfalls
- Atmospheric lighting and colours
- Takram cloud rendering
- Thermal generation and cloud formation
- Ridge lift, mountain waves and atmospheric physics
- Validated JSBSim flight dynamics
- Existing aircraft geometry and exterior appearance
- Frozen visual and performance references

Do not regenerate or weaken baseline checks to accommodate new changes.

M66 physics-driven Takram clouds must be explicitly selected during relevant soaring tests, since a fresh Bjorli session currently defaults to Takram Vanilla.

## 3. M67 objective

Make RidgeWings feel like sitting inside and flying a real AS 33 Me glider.

The quality target is **9/10 for pilot immersion**, using real glider cockpit recordings, real pilot experiences, Condor 3, MSFS2024 and high-quality flight simulators as references.

The experience should be convincing to experienced Norwegian glider pilots.

Prioritize physical realism, subtlety, consistency and performance.

Avoid exaggerated effects, artificial camera shake, arcade-style vibration and unnecessary interface elements.

## 4. Phase 1 — Investigate existing systems

Before implementing changes, conduct a thorough investigation of the current codebase.

We have already implemented elements of:

- Pilot head movement
- Cockpit camera dynamics
- Aerodynamic sound
- Variometer simulation
- Xbox controller vibration
- Wing flex
- Turbulence feedback
- Electric sustainer simulation
- Cockpit instruments
- LX9070 flight computer
- Flight recording and pilot testing

Identify what already exists, how these systems interact, their limitations and what should be improved.

Avoid creating duplicate systems.

Research real AS 33 Me cockpit footage, glider sound recordings, pilot experiences and relevant technical documentation.

Use this real AS 33 Me video as one reference:

https://youtu.be/NfgJzPyXHTs?t=6

Clearly distinguish verified reference observations from assumptions.

## 5. Phase 2 — Realistic pilot head and body movement

Develop a physically driven cockpit camera model representing the pilot's head, neck and body response to aircraft movement.

Include:

- Head inertia during acceleration and deceleration.
- Natural response to G-load changes.
- Vertical displacement during thermal entry and exit.
- Lateral movement during sideslip and turbulence.
- Realistic response to ridge turbulence and mountain rotor.
- Subtle head movement during coordinated turns.
- Ground vibration during takeoff and landing.
- Aerotow movement and release response.
- Natural head stabilization and damping.
- Subtle breathing movement during calm flight.
- Optional automatic looking into thermal turns.

Use actual aircraft acceleration, angular velocity and aerodynamic disturbances.

Consider a physically based spring-damper model with appropriate filtering, biomechanical constraints and independent rotational and translational responses.

Account for the pilot's natural tendency to stabilize their gaze.

Smooth gliding must feel calm and stable.

Ensure compatibility with manual cockpit looking, mouse, Xbox controller and future head tracking or VR support.

## 6. Phase 3 — Aerodynamic sound realism

Improve the existing sound engine using real glider audio as a reference.

Develop realistic, dynamically controlled sound layers for:

- Airflow over the canopy
- Airflow around the fuselage
- Cockpit ventilation
- Airspeed-dependent wind noise
- Sideslip-induced airflow
- Turbulence and separated airflow
- Approaching stall and aerodynamic buffet
- Airbrake deployment
- Landing gear operation
- Wheel and runway contact
- Structural creaking and cockpit hardware
- Aerotow and release
- Electric sustainer deployment and retraction
- Electric motor RPM and load

Use the browser-native Web Audio API where appropriate.

Sound should respond continuously to actual physical conditions, including indicated airspeed, angle of attack, sideslip, aerodynamic loading, turbulence, control positions and motor state.

Differentiate internal and external acoustic environments.

The pilot should gradually become capable of estimating airspeed and aerodynamic conditions through sound alone.

Use appropriately licensed or original audio assets suitable for a commercial game.

## 7. Phase 4 — Xbox haptic feedback

Improve our existing browser-based Xbox controller vibration system.

Use both low-frequency and high-frequency motors through the native Gamepad API.

Implement and calibrate:

| Flight condition | Expected feedback |
|---|---|
| Smooth air | No vibration |
| Light turbulence | Subtle irregular vibration |
| Strong turbulence | Pronounced irregular vibration |
| Thermal entry | Brief response to changing aerodynamic loads |
| Stable thermal | Calm unless turbulence is present |
| Mountain rotor | Irregular, physically driven disturbances |
| Approaching stall | Progressively increasing buffet |
| Stall recovery | Gradually diminishing buffet |
| Airbrakes | Subtle aerodynamic vibration |
| Touchdown | Short impact proportional to landing forces |
| Ground roll | Speed- and surface-dependent vibration |
| Electric motor | RPM-dependent vibration |

Avoid excessive vibration and continuous artificial effects.

Maintain hardware independence and graceful fallback for unsupported controllers.

Support Chrome on Windows, macOS and Linux without additional software.

## 8. Phase 5 — Unified physical feedback

**This is the most important architectural requirement of M67.**

Create a shared physical feedback model that allows different sensory systems to respond consistently to the same physical events.

Conceptually:

```text
JSBSim flight dynamics + M66 atmosphere
                  │
                  ▼
       Physical feedback model
                  │
       ┌──────────┼──────────┐
       ▼          ▼          ▼
  Head motion    Audio     Haptics
       │          │          │
       └──────────┼──────────┘
                  ▼
       Coherent pilot experience
```

Synchronize these systems with existing wing flex, aircraft movement, cockpit instruments and variometer behaviour.

For example, when entering a turbulent thermal, the pilot should experience coherent changes in:

- Aircraft acceleration
- Head movement
- Wind noise
- Structural sound
- Controller vibration
- Wing movement
- Variometer response

Each sensory system should have its own physically appropriate response time, frequency range and damping.

Avoid independent random effects that contradict each other.

The feedback model must consume existing physics data without influencing or modifying the flight dynamics.

## 9. Phase 6 — Cockpit interaction and pilot presence

Investigate and improve cockpit operation.

Include where supported by the existing aircraft model:

- Interactive cockpit controls
- Accurate switch and lever positions
- Mechanical sounds
- Canopy operation
- Ventilation controls
- Trim adjustment
- Airbrake operation
- Landing gear operation
- Electric sustainer controls
- Instrument startup and shutdown
- Realistic pilot seating position
- Natural cockpit field of view
- Optional preflight cockpit checklist

Use authentic AS 33 Me documentation and references.

Do not invent aircraft controls or operating procedures.

If aircraft geometry modifications are necessary, identify them separately and follow the existing Blender master and export workflow.

## 10. Phase 7 — Immersion settings

Provide a dedicated immersion settings section using the existing RidgeWings interface design.

Include adjustable controls for:

- Head movement intensity
- Head stabilization
- Automatic looking into turns
- Cockpit vibration
- Controller vibration
- Aerodynamic sound
- Mechanical sounds
- Breathing effects
- Ground feedback

Include individual enable/disable options and sensible persistent defaults.

Consider three presets:

- **Comfort**
- **Realistic**
- **Full immersion**

Default to realistic settings suitable for experienced glider pilots.

## 11. Future immersion systems

Prepare the architecture for future development of:

- Norwegian aviation radio communication
- Realistic airfield traffic
- Intelligent AI glider pilots
- Shared thermals
- Multiplayer soaring
- Competition flying
- Pilot career progression
- Head tracking and VR

Keep M67 focused primarily on the physical cockpit experience. Do not prematurely implement entire future gameplay systems.

## 12. Performance requirements

Performance is critical.

- Preserve existing rendering performance.
- Avoid additional rendering passes wherever possible.
- Avoid unnecessary per-frame allocations.
- Avoid introducing garbage collection spikes.
- Keep audio processing efficient.
- Maintain deterministic fixed-step physics.
- Keep the simulator entirely browser-based.

Measure performance before and after changes under equivalent conditions.

If another simulator window is rendering, ask me to close it before conducting isolated performance comparisons. Previous benchmarks have been misleading when multiple rendering windows were open.

## 13. Testing and verification

Open the simulator yourself and evaluate the actual in-game experience.

Do not rely exclusively on automated tests or source code inspection.

Test the following scenarios:

1. Smooth straight flight.
2. Low-speed flight approaching stall.
3. Stall recovery.
4. Thermal entry and exit.
5. Continuous thermal circling.
6. Strong turbulence.
7. Ridge soaring.
8. Mountain waves and rotor.
9. Airbrake deployment.
10. Electric sustainer operation.
11. Aerotow and release.
12. Final approach, touchdown and ground roll.

Perform a continuous real-time cross-country flight from Bjorli to Molde using the M66 atmospheric model.

Use only visible clouds and normal cockpit instruments to locate lift during the soaring evaluation.

Perform a separate complete landing evaluation at Bjorli.

Run all relevant regression checks, including:

```bash
node --test tests/m66-baseline.test.mjs
node scripts/m66-check.mjs
node --test tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run build
```

Run the relevant browser-based visual comparisons documented in `docs/m66-baseline.md`.

Distinguish between actual measurements, automated simulations and subjective evaluations. Do not claim that physical controller vibration has been verified without access to supported hardware.

## 14. Development workflow

- Start with an architecture and realism assessment.
- Identify the most significant weaknesses.
- Implement improvements incrementally.
- Test each subsystem.
- Evaluate how the systems work together.
- Continue improving where measurements or observations identify problems.
- Preserve existing features and all unrelated work.
- Document changes, assumptions, verification and remaining limitations.
- Do not commit or push to GitHub until I explicitly request it.

Use specialist agents where beneficial for independent implementation and verification.

## 15. Final evaluation

When M67 is ready, provide an honest assessment from 1 to 10 for:

- Pilot head movement
- Aerodynamic sound
- Cockpit acoustics
- Xbox haptic feedback
- Turbulence realism
- Cockpit interaction
- Physical feedback synchronization
- Overall pilot immersion
- Performance
- Readiness for experienced Norwegian glider pilot testing

Explain what still separates RidgeWings from a real glider cockpit experience.

Do not inflate the ratings. Identify anything that requires physical hardware testing or feedback from real glider pilots.

**Our ultimate goal is that an experienced AS 33 pilot should immediately recognize the physical sensations, sounds and behaviour of their real aircraft when flying RidgeWings.**

**Start M67 now.**
