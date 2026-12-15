# ASK 21 cockpit pilot source

`pilot-base.fbx` and the `textures/` directory are generated from MakeHuman
core CC0 assets. `scripts/build_ask21_pilot.py` fits the character to the
front seat, freezes the pose, builds the harness/headset/sunglasses, limits
textures to 2K, and exports the runtime GLB.

The output is intentionally a static pilot: it avoids a runtime skeleton and
keeps cockpit-view hiding trivial. Re-run the Blender build script after any
pose or material adjustment.
