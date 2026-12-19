# M6 • Scheduling terrain atlas work

## When atlas updates happen

A reservation is permission for the CPU terrain and imagery to change together. The GPU atlas traditionally updates when the material next draws. A ring outside the frustum can miss that draw and become visible on a later turn or outdoor reflection pass. In the [M5](m5-validation.md) short capture at tmp/regional-sXfJNU, 45 submissions had a reservation without an atlas upload. Of the 108 frames with new atlas bytes, 30 had no current reservation. Some of those transferred 57 MiB of base texels. The capture does not identify the camera responsible for each upload.

The [frame budget](../src/rendering/babylon/flight-frame-budget.js) still releases forced and zoom 16 or higher work immediately. It retains the M5 queue, three-frame deadline and 75 ms watchdog. The renderer checks for a reservation without a shadow update, cabin capture, outdoor capture or mirror. It records the atlas revision just before syncing visible objects. Visible requests, including a first upload, always go first. If the revision is still unchanged after the traversal, the [atlas manager](../src/rendering/babylon/terrain-atlas.js) may update **one** dirty resident using the latest committed source. This consumes the spare slot in that submission. No extra slot is requested.

A resident retains its source only until the material library releases its texture. Resizing goes through normal material registration. Clean versions, disposed entries and disabled atlas updates are skipped. A missed version, changed device, missing overlap or repair follows the existing full upload path. The hidden update runs synchronously before the draw, with the same mip regeneration as a visible update. It never changes the geometry, publishes a partially shifted texture or delays a visibility change. If no suitable slot occurs, the next material draw still updates immediately.

The tradeoff is that several hidden versions may now be sent before the next visible draw. Extra upload bytes are possible on some paths. The hidden count tracks prepared updates and does not directly count stalls prevented. The mechanism cannot cap simultaneous first draws or forced updates.

## WebGPU shift batches

Each retained region now moves in contiguous bands of at most 512 rows through a 3072 × 512 staging texture. The old scratch texture held two 3072 × 256 layers. Both use 6 MiB of RGBA8 texels. A single read and write replace four copies for a full band. Reading a band before writing it and walking in the safe direction keeps the algorithm valid for shifts smaller than one band. Flipped sources use GPU coordinates for both ends. The encoder still submits before external strip writes. Shifted bytes, strip areas and the number of queue submissions are unchanged for the same pair of images.

The terrainAtlas dataset adds hidden and shiftCopies. The latter counts texture-to-texture commands in successful shifts and excludes external copies and mip passes. Command counts alone cannot establish GPU time, physical memory use or higher FPS.

## Reproduction

Run with repository history and Node 22.

```sh
node --test tests/m6-upload.test.mjs tests/terrain-atlas.test.mjs tests/terrain-cover-shift.test.mjs tests/m2-render.test.mjs tests/m5-pacing.test.mjs tests/babylon-*.test.mjs
node scripts/m6-verify-uploads.mjs
```

The first command exercises the existing material, scheduling, pixel and fallback paths and four new regression cases. The independent comparison emulates WebGPU commands against a full-image reference. The cases cover 2048, 2560 and 3072 square images, both orientations and diagonal shifts. Browser timing needs separate matched measurements.

Independent QA measured **984 → 528** shift commands over 60 cases versus each M0–M5 revision. Every revision made 60 submissions and 168 strip writes, with 491,486,976 incoming and 1,123,320,064 retained bytes. The CPU model matched every texel.

Run `node scripts/m6-verify-hidden.mjs` to compare the real atlas methods under controlled demand. With five separate 2048² dirty residents and five idle reservations, M0–M5 all uploaded five textures together at reveal. M6 spread them across the five slots, peaking at one upload and requiring zero at reveal. Traffic stayed at 80 MiB. When all five full replacements targeted the **same** hidden texture, M0–M5 coalesced them into a single 16 MiB visible update. M6 uploaded 80 MiB. This synthetic stress case intentionally invalidates the entire atlas on each replacement.
