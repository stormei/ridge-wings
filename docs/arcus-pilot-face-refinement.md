# Arcus pilot face refinement v1

Generated with the built-in image generation tool from the existing ASK21 donor atlas. This is a derivative visual asset; retain the donor attribution and licensing notices. Original crew GLBs and master assets are unchanged.

## Production prompt

Use case: identity-preserve. Asset type: UV texture atlas for an existing low-poly sailplane pilot. Edit target: attached 512x512 image. Produce a 1024x1024 square version with EXACTLY the same UV island layout and feature coordinates, scaled uniformly 2x. Primary request: improve ONLY the face/neck photograph in the TOP LEFT rectangle x=0..106,y=0..181 of the input. Preserve the same adult man's identity, expression, facial feature positions, half-face UV projection, ear, nose, mouth and neck alignment EXACTLY. Reconstruct natural realistic skin detail: subtle pores, fine lip detail, restrained stubble, natural tonal variation. Reduce the blurry orange horizontal illumination and harsh black baked shadows on this face; use neutral softly lit diffuse albedo suitable for physically based game rendering, no painted specular highlights. Keep enough original shading to retain the existing anatomical fit; no new facial features or objects. The right half of the face remains cropped by the edge at x106 of the original; do NOT make a full frontal face or recenter it. Every part of the atlas OUTSIDE this top-left rectangle must stay unchanged, including hands, clothes, hat textile, shoes, equipment, white/black areas and labels. No new borders, no captions, no new text, no watermark. This must be a usable UV atlas, not a portrait, not a rendered character.

## Integration

Only the top-left UV island (crop U 0–0.209, V 0–0.35; mask through U 0.211 to include the donor centre-seam vertices at U 0.2082) is read from the generated atlas. Other generated regions are ignored. At load time it is cropped/resampled into a single shared 224 × 384 sRGB CanvasTexture (flipY=false, mipmapped, anisotropy 2), owned by the crew lifecycle. The full atlas is decoded once, not uploaded as a GPU material map. Both seats reuse the same face patch, matching the donor's shared face. No per-frame texture processing, geometry changes or motion changes. One conditional face-only texture fetch is added. Atlas download is ~1.8MB; resident GPU face patch is ~448KiB including mipmaps. This is not a measured FPS guarantee.

The original low-detail head geometry, photographed UV projection and donor sunglasses remain limitations. Generation reconstructs plausible detail; it does not recover missing original photographic pixels or produce a physically scanned character.

## Files

- Runtime source atlas: public/textures/aircraft/arcus-pilot-face-atlas-v1.png
- Face-island loader: arcus-crew-face.js
- Material routing: arcus-crew-finish.js


## Validation

40 targeted Arcus, crew, reflection and chase-camera checks pass, as does the production build (existing chunk-size warning). Regressions cover the actual donor centre-seam UVs, texture crop/orientation/colour space, failure cleanup, shared ownership/disposal, original atlas retention, head/bank motion and whole-hand stick travel. Browser close-up daylight inspection shows the refined face with the thin forehead seam corrected and no observed shader/texture-loading errors. No measured frame-rate improvement is claimed.

Final browser validation also checked the corrected face mapping under the overcast acceptance fixture, without observed console errors. Evidence: `reports/arcus-pilot-faces-refined.png` and `reports/arcus-pilot-faces-overcast.png`. The daylight inspection tab remains open for review.
