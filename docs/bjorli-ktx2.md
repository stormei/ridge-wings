# Bjorli material scans in WebGPU

The runway, apron and nearby terrain use six 1024 × 1024 scans in KTX2 containers.
The [source list](../src/scenery/bjorli/bjorli-scans.js) selects soil colour,
normal and packed occlusion/roughness/metalness, gravel colour, grass colour
and asphalt. Their original JPEGs remain available for other viewers. Runway
and apron share an image with independent texture coordinates.

Babylon negotiates ASTC or BC support with the WebGPU adapter. The local
decoder runs in up to two workers and transfers the UASTC mip chains as
ASTC 4×4 or BC7. Both formats use 16 bytes per 4×4 block. If neither is
supported or a scan fails to load or decode, the existing JPEG path handles
that scan. Flight instruments, moving imagery, lettering, masks and vegetation
atlases keep their previous upload paths. The materials still own their UV
repeat, wrapping and anisotropic filter settings.

For six distinct images and all eleven mip levels, block data occupies
8,388,768 bytes compared with 33,554,424 bytes of RGBA8 texels. These are
format payloads, excluding GPU allocation overhead and other resources.
The six KTX2 files total 7,784,959 bytes on disk compared with 5,374,098 bytes
for the original JPEGs. This tradeoff reduces resident texture data but adds
download bytes. No improvement in loading time or frame rate is assumed.

## Regeneration and verification

Run `node scripts/encode-bjorli-scans.mjs` with Basis Universal 1.16.3
(`basisu` on PATH, or specify its executable in `BASISU`). The script flips
the images vertically before encoding because this GPU upload path takes
prepacked blocks. Colour mips filter in linear light with sRGB storage.
Data maps remain linear. Normal mips are renormalized.

Run `node --test tests/babylon-scenery-textures.test.mjs tests/babylon-materials.test.mjs tests/bjorli-ground-material.test.mjs`
to decode the actual assets in both formats, verify block counts and colour
spaces, and check materials. For a side-by-side flight comparison, use
`/?location=bjorli&aircraft=as33me` and add `&ktx2=0` for original JPEGs.
The game canvas exposes `data-ktx2-format` and `data-ktx2-maps`. A full
compressed set reports six distinct scans after loading. Inspect the runway,
apron and verge with `&airfieldinspect=1`.

In an isolated Chrome WebGPU check, both a cold Vite server and a bundled
page loaded all six ASTC textures, including the four sRGB colour maps and
two linear data maps. All had eleven mip levels. Both asphalt users shared
one internal texture. With the soil colour KTX2 request intercepted, that
scan loaded from JPEG and the other five stayed compressed. BC7 decoding
was tested in Node. GPU sampling on a BC7-only device remains unverified.
