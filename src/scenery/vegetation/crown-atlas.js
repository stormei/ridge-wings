// Each of the two side-by-side azimuths packs 2 × 3 growth forms. Each block contains
// six species across and four views (0°, 30°, 60°, 90°) vertically.
// Warp intermediate heights by h + crownBase[form] * h * (1-h) in
// both the live branches and the offline projection. Both ends stay put.
export const crownBase=[-.39,.18,-.24,.39,-.08,.03];
export const crownTile=96;
export const crownSize=crownTile*12;
// Binary alpha is premultiplied into the normal and occlusion channels.
// After linear filtering and cross-view blending this cutoff keeps total
// leaf area close to the full resolution mask through mip 4.
export const crownCutoff=.45;
