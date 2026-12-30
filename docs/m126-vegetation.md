# M126 — GPU visibility for distant vegetation

The baseline is M125 with the default lift indicators off at 42fb067d. Flight enables the distant pass under the existing WebGPU indirect policy. Set `?forestGpu=0` to keep M125 direct LOD 2 and 3 rendering. Set `?hiz=0` to retain the new GPU frustum, density and LOD tests without depth rejection.

- Vegetation generation, species selection, contact, streaming, turn recovery and initial LOD candidates remain CPU responsibilities. The near and middle compactor remains in place. The new pass covers up to eight 16,384-instance pages of crown fans and billboard quads. Small pages below 128 instances, incompatible layouts, mixed settings, overflow and unavailable compute use direct draws.
- A GPU scan reads original 56-byte rows, rejects fully faded billboards and performs padded lateral tests. Each workgroup scans 2,048 rows. A second dispatch adds earlier group totals and packs survivors in original order, producing one indexed indirect command per page. The vertex shader retains the exact species, fade, wind and shading rules.
- The main view borrows M125's depth cells on the same encoder. A flight without eligible building draws can still produce the hierarchy. No second reduction is required. Bounds include growth, parallax and widening. The mirror gets an independent visibility test with no main-view occlusion. Its survivors join the main list. The projected shadow pages remain separate.
- Previous depth may be unreliable for disappearing occluders. M125 history, screen edge, near field, depth and motion guards still apply. Missing history uses the depth-free shader. An unavailable shader restores the full direct draw.
- Allocations begin with the first eligible submission. Two 7 MiB storage buffers hold the source and compacted pages. Prefix scratch occupies 64 KiB. M123 incremental publishing applies to the exact prior source version in its slot. A different page, new device buffer or skipped version requires a prefix upload. A GPU copy still transfers each page's candidate span to its Babylon vertex buffer. This trades memory and compute for fewer vertex invocations. No flight CPU readback is added.
- `canvas.dataset.forestFarIndirect` publishes submitted pages, input instances, cumulative source upload bytes, submission and depth frame counts every 60 active frames. Input counts exclude direct fallback and do not measure survivors.

## Checks

```sh
node --test tests/*forest*.test.mjs tests/*vegetation*.test.mjs tests/m{76,85}-rendering.test.mjs tests/m12{3,4,5}-*.test.mjs
node scripts/m76-visibility.mjs http://127.0.0.1:4177/
node scripts/m126-webgpu.mjs http://127.0.0.1:4177/
```

The standalone Chrome WebGPU fixture reads all 14 fields in stable order from a partial page of 15,719 candidates across eight workgroups. It kept 5,894 without depth and 1,965 with a synthetic occluder. The mirror union kept 7,859 and 3,930 respectively. These are controlled correctness checks, independent of flight timing.
