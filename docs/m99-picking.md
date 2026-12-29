# M99 · Cockpit interaction and LS8 trim

Cockpit picks now use Babylon rays in the unreversed display projection. The picker rebases the object pose at the eye before inversion and keeps ray distances in metres through scaled holders. It honors layer masks, sidedness, groups, draw ranges, visibility and the existing two-millimetre tie window. The AS 33 Me panel picker receives the same ray. The LX encoder holds its neutral pick pose during rotation while following its parent.

The LS8 trim plane, click position and projected buttons use the same matrices. Sign, travel and JSBSim command mapping are unchanged. Mesh and camera inputs still use the simulator's authored node interface, including a nonrecursive clone for the moving trim knob. This does not migrate all aircraft assets or GPU-deformed surfaces. The Me pilot covers continue to pass pointer events through.

Run `node --test tests/m99-picking.test.mjs tests/lx-cockpit-interaction.test.mjs tests/elevator-trim.test.mjs tests/m78-panel.test.mjs`. The 19 focused tests passed, including comparisons with reference camera rays, authored Me panel hits, and trim at a distant origin. An additional run of `tests/discus2c-game.test.mjs` passed the interaction disposal test but failed an existing routing assertion. The M95 bootstrap allowlist contains only AS 33 variants. Routing was unchanged.
