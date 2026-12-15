# LS8 launch equilibrium

The original launch mixed 48 KTAS / alpha 3.4 degrees / gamma -1.4 degrees
with a -0.42 centred-stick elevator command. In the installed LS8 model this
does not represent a steady glide. The fixed initialization uses 46.8 KCAS,
alpha 7.58 degrees and gamma -1.9 degrees with the same elevator neutral.
Controls are applied before runIc, not after it. No damping coefficients or
in-flight feedback controllers were added.

`node --test tests/ls8-launch-trim.test.mjs` runs the real JSBSim WASM model
for 120 simulated seconds at 1/120 s, dry default mass, 4913 ft MSL, calm air,
no control inputs. Sampled at 1 Hz:

| Setup | Pitch range | CAS range |
|---|---:|---:|
| Old launch attitude/speed, elevator preinitialized | 8.45 degrees | 5.80 kt |
| Matched launch conditions | 0.30 degrees | 0.21 kt |

This is a model-internal consistency test, not real-aircraft certification.
It does not establish phugoid damping after pilot input, turbulent-air response,
or trim for loaded ballast/other CG conditions. The original aero model remains
unchanged. Normal hands-off speed/height exchange after a disturbance remains
possible; this change is not altitude hold.
