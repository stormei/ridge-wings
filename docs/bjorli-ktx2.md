# Bjorli material scans in WebGPU

The flight renderer uses 2048 × 2048 grass, gravel and forest floor in KTX2
containers. The three other scans remain at 1024 × 1024. The same loader
shares the three colour textures across ordinary rings and detailed sites.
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

For the six distinct images, the twelve-level and eleven-level chains
occupy 20,971,680 bytes of block data, up from 8,388,768 bytes. This excludes
GPU allocation overhead. The six KTX2 files total 19,957,697 bytes on disk
(previously 7,784,959). The original 1K grass fallback is Grass Ground.

## Regeneration and verification

Set `GROUND_SCAN_DIR` to a scratch directory containing the following
unmodified Poly Haven JPEGs. Select Diffuse and Displacement under 2k
from `https://api.polyhaven.com/files/<asset>`. Source MD5 values follow
the provider metadata.

| Asset | Local file | MD5 |
| --- | --- | --- |
| leafy_grass | leafy-2k.jpg | 8014f4dace676a62ed71b3dd76119dae |
| leafy_grass | leafy-height.jpg | 9c0a5f6c375be590bda0c28e2c1dfa2a |
| forrest_ground_01 | forest-2k.jpg | 18fa30c294be21805159ca6e73a5e5fa |
| forrest_ground_01 | forest-height.jpg | 50750c4535f53817d141412e819f7aea |
| gravel_floor_02 | gravel-2k.jpg | db7865191e53523b2b9eabc85a7f73c3 |

Run `node scripts/encode-bjorli-scans.mjs --ground-only` with Basis Universal
1.16.3 and FFmpeg on PATH or set `BASISU` and `FFMPEG`. Omit the switch
to rebuild all six. FFmpeg scales Leafy Grass to approximately the original
colour range and writes leafy-srgb.png in the scratch directory. Basis
packs linear displacement in grass and forest alpha, flips rows and
filters colour in linear light with sRGB storage. Data maps stay linear.
Normal mips are renormalized. The terrain shader detects the 1K fallback
per map and ignores its opaque alpha. Heights are centred on the measured
means of 0.370 and 0.372. Relief amplitude is an artistic approximation.

Run `node --test tests/babylon-scenery-textures.test.mjs tests/babylon-materials.test.mjs tests/bjorli-ground-material.test.mjs`
to decode the actual assets in both formats, verify block counts and colour
spaces, and check materials. For a side-by-side flight comparison, use
`/?location=bjorli&aircraft=as33me` and add `&ktx2=0` for original JPEGs.
The game canvas exposes `data-ktx2-format` and `data-ktx2-maps`. A full
compressed set reports six distinct scans after loading. Inspect the runway,
apron and verge with `&airfieldinspect=1`.

In the earlier 1K Chrome WebGPU check, both a cold Vite server and a bundled
page loaded all six ASTC textures, including the four sRGB colour maps and
two linear data maps. All had eleven mip levels. Both asphalt users shared
one internal texture. With the soil colour KTX2 request intercepted, that
scan loaded from JPEG and the other five stayed compressed. BC7 decoding
was tested in Node. GPU sampling on a BC7-only device remains unverified.
