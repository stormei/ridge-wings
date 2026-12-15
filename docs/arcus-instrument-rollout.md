# Arcus cockpit instrument rollout — November 2026

This supersedes the single front ASI reference pass. The current default cockpit
finish covers both seats. The original source GLBs and master are unchanged.

## Result

- Fourteen slimmer stepped cases: matte mounting foot, straight coated case,
  eased face edge and recessed inner well. Large cases use 40 segments and small
  cases 32, keeping the existing seven-instrument hardware batches per seat.
- All ten mechanical hands are thin solid tapered pointers. Pivots, rest angles,
  flight-data units and continuous needle updates remain the source helper's.
  The thousands hand retains its own shorter length and source plane offset.
- Fourteen subtly curved, single dielectric lenses retain normal aircraft depth
  testing, with slightly clearer edge reflection. Lens faces are single sided.
  No canopy shader, reflection probe or global exposure change is introduced.
- Dial, pointer and the two vario LCD overlay planes have explicit separation
  behind the new thinner case. Geometry bounds are recomputed after changes.
- Both panels share the existing 256² powder-coat tile, now applied across the
  face instead of only a circular prototype area. Source normals, contact AO,
  roughness and UVs remain. Restrained macro variation uses the same tile.
- Mounting screws around each gauge receive the shallow filtered driver-slot
  shading and contact treatment. The original screw geometry is retained.
- The five existing computer buttons are refitted to its case arc, outside the
  lens perimeter, so the slimmer lip does not expose a partly floating straight
  row. Their mesh count and triangle count are retained; these remain source
  visual controls, not newly simulated avionics functions.

Case profiles, lens curvature, material finish, pointer thickness and visual wear
are artistic interpretations of the existing asset, not new measured hardware
specifications. The existing preview flight-model and speed-band limitations
remain unchanged.

## Artwork

Seven dial atlases are redrawn at the original 1024² size. Supersampled DIN-style
numerals and narrow printed legends replace the generic repeated captions.
Angular tick positions, units, numerical scales, coloured bands and live-display
window positions are unchanged. Matte face grain is subtle and deterministic.
Radio/compass/computer surrounds now use the same visual family.

The PBR19 four-row checklist/operating-sign atlas is redrawn at its original
2048×1024 size, retaining the original cell rectangles and exact wording. Other
operating placards and identification markings remain the source assets.

The live radio/flight-data screens use consistent monospaced typography and
slightly more restrained display colours. The five shared live canvases still
update on dirty values at at most 10 Hz; real navigation-frame input is retained.
The simulated display layout is not presented as a certified avionics replica.

## Performance and integration

LOD0 is **99,957 triangles** versus 99,996 in the front ASI prototype, and remains
below the original 100,000 budget. Medium/distant aircraft LODs are unchanged.
No extra objects, draw calls, render passes or per-frame geometry work are added.
The dial/sign images replace existing same-size textures in rendering. The single
256² generated paint tile is shared by both seats and released once on unload.

`arcus-instrument-finish.js` owns the new geometry/material preparation and uses
the source layout from `source/panel_hardware16.py` in host coordinates. Physics,
controls and source hierarchy remain separate. `instrumentFinish:false` retains
the earlier single-instrument reference for regression comparisons; public
`asireference=0` bypasses the instrument treatment and retains the prior cockpit
asset patch. Neither option adds a gameplay debug box.

## Checks

Automated checks cover the full triangle budget, unchanged controls/exterior/
canopy buffers, fourteen fitted cases/lenses, all ten needle calibrations in both
seats, lens/LCD/dial ordering, shared texture disposal, existing control travel,
artwork dimensions and runtime display update rates. Browser review checks both
seats in daylight, overcast and low sun, including actual instrument readability
and shader errors. No MSFS-equivalence rating or measured FPS improvement is claimed.
