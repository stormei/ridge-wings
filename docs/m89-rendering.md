# M89 geometry, materials and textures

The baseline is M88 at `35c378c`. The CPU scene still supplies geometry attributes, bone poses, material descriptions, decoded glTF images and live canvases. The renderer can bind existing Babylon materials and textures without taking ownership of them.

## Conversion and ownership

- [Geometry](../src/rendering/babylon/geometry.js) keeps packed float streams by reference. Babylon buffer utilities decode interleaved and normalized attributes. RGB colors expand to RGBA with opaque alpha. CPU skinning applies morphs first, then uses one Babylon matrix palette per mesh. Positions include translation and normals exclude it. The existing GPU pilot path remains independent.
- [Materials](../src/rendering/babylon/materials.js) use Babylon face orientation and alpha modes. The [texture library](../src/rendering/babylon/texture-library.js) translates the numeric sampler and pixel tags on existing source assets. Revision-based uploads, UV transforms, sRGB filtering and terrain atlas updates remain separate from material disposal.
- [Scenery loading](../src/rendering/babylon/scenery-textures.js) uses Babylon textures for KTX2 and original JPEGs. The runway and terrain builders still set repeat, anisotropy and color space synchronously. Compressed scans retain their prepared orientation. JPEGs use vertical inversion. Where compressed cliff maps are unavailable, browser image decoding and canvas channel packing feed a Babylon raw texture.
- [Pixel fields](../src/rendering/babylon/pixel-field.js) keep the shoreline mask and aircraft lighting lookup in linear textures with clamped bilinear sampling and no mipmaps. Each library owns its own GPU copy. The aircraft table retains all 512 original half-float values. Its offline generator and reference tests still use the installed Three.js data and the existing [attribution](../ATTRIBUTION.md).

## Dependency audit

A static traversal of literal imports from `renderer.js` reached 123 local modules with no Three.js package import. The same inspection covered geometry, materials, scenery loading, texture management and shoreline generation. Direct Three.js imports under `src/rendering/babylon` fell from seven files to two. The separate water entry points `water.js` and `moldefjord.js` construct CPU scene meshes. The app also uses Three.js for scene construction, asset parsing, animation and picking. This audit measures source dependencies only.

## Verification

Node 22.23.5 syntax checks on changed JavaScript, Git whitespace checks and static import inspection passed. The generated coefficient array was compared directly with M88. Runtime testing remains paused. The following checks are pending.

```sh
node --test tests/m89-resources.test.mjs tests/babylon-geometry.test.mjs tests/babylon-materials.test.mjs tests/babylon-scenery-textures.test.mjs
node --test tests/m79-airfield.test.mjs tests/m80-rendering.test.mjs tests/m87-cloud-rendering.test.mjs
npm run build
```

For visual comparison, use the same WebGPU adapter, resolution, lighting and AS 33 Me camera poses as M88. Check moving cockpit controls, instrument displays, canopy highlights, runway normal orientation, terrain seams and lake banks at Bjorli. Compare compressed scans with the `ktx2=0` fallback and check an arrival from Molde. Visual parity and performance remain unmeasured.
