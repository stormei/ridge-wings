# M136 — Depth-aware temporal reconstruction

The landscape history texture contains colour and linear eye depth. M133 tested bilinearly filtered depth. A footprint straddling a tree at 10 m and a hillside at 100 m could match a new surface at 55 m even though neither old surface belonged to it.

Both landscape quality paths now gather the four depth values first. A coherent footprint retains the bilinear colour fetch. An unsupported footprint uses the current frame. At a mixed edge the shader reconstructs colour with the original bilinear weights of the matching taps, renormalizes, and scales temporal influence by the surviving weight. Less than one eighth coverage is rejected. The original depth tolerance, RGB clipping, cockpit sentinel, cloud history, ridge sampling and FSR encoding remain in place.

The extra gather and four loads on mixed edges trade GPU work for less colour leakage. No extra history target or frame of latency is required. This remains camera-based reprojection and cannot infer independent motion of every leaf.

Run `node --test tests/m136-reconstruction.test.mjs tests/babylon-scenery-resolve.test.mjs`. With the local Vite server running, `node scripts/m136-webgpu.mjs http://127.0.0.1:4178/` reads back the actual WGSL on Chrome WebGPU. The 55 m false match returned zero, near and far samples gave the expected separate colours at 75% and 25% coverage, and a clamped edge kept its colour. See [M140](m140-validation.md) for whole-flight results.
