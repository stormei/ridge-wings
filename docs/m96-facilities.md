# M96 · Bjorli club facilities

The existing hangar, clubhouse and community GLBs now populate the same Babylon surface layer as the apron. No assets, coordinates, heights, replacement footprints or licences changed. The three load requests share a cancellation signal. Late completions are disposed. Missing assets remain in the field status and their mapped replacements stay visible.

The reader accepts the packed static meshes exported for this site, with glTF positions, normals, two UV sets and indexed triangles. It preserves linear base colours and emission. Colour maps decode as sRGB and occlusion uses linear sampling on Babylon UV2. Rigid batches retain the individual shadow cutoffs and respond to terrain corrections on their parent. The commercial aircraft and animated or compressed assets require a separate loader.

From the repository root run `node --test tests/bjorli-airfield.test.mjs tests/bjorli-ground-changes.test.mjs tests/m75-rendering.test.mjs tests/m76-rendering.test.mjs`. All 24 checks passed on Node 22. They include exact byte comparisons against all three GLBs, delayed placement, failed bitmap decoding, cancellation, shadow selection and resource lifetime. Headless checks use a stand-in for browser bitmap decoding and do not measure flight performance.
