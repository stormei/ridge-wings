# M92 native flight vegetation

The baseline is [M91 at 2aaf3b4](https://github.com/stormei/ridge-wings/commit/2aaf3b4380a51af2970c3f6534cab3a9b29081da). M92 uses the same aircraft, contact heights, tree inventory, placement algorithms, detail thresholds, texture assets and WGSL lighting.

## Rendering and ownership

- [Plant templates](../src/scenery/vegetation/plant-template.js) hold typed vertex and index streams. [Forest banks](../src/scenery/vegetation/forest-batches.js) retain the 16-float placement layout. Regional placements are converted to world coordinates once during packing. The owner chain controls visibility and attachment without applying another world transform.
- The [Babylon forest layer](../src/rendering/babylon/forest.js) owns meshes, geometry, shared template buffers, thin instance updates, reflection submissions and page retirement. It registers the midrange pages for WebGPU indirect draws. Separate shadow pages feed the scenery cascades. The existing bounds on inactive pages and the direct draw fallback are retained.
- Babylon vectors, quaternions and frustum planes select vegetation from the simulator camera pose. The material library binds the forest WGSL shader directly. Linear atlas fields use Babylon raw textures with mipmaps. Tree photographs load through Babylon and are released when the owning forest is disposed.
- The [dependency check](../tests/m92-forest.test.mjs) traverses local imports from flight vegetation, forest rendering and indirect visibility. None import Three.js or its Takram adapters. Across the broader game entry point, modules directly importing Three.js fell from 197 to 190, counting literal imports, dynamic imports and worker URLs. The simulator camera and owner scene still supply pose and visibility. The standalone vegetation viewer, editing tools and unrelated instanced scenery still use Three.js.

## Verification

Node 22.23.5 passed 185 focused checks, with zero skipped. The production build passed with Vite chunk size and plugin timing warnings. The commands below use shell brace expansion.

```sh
node --test tests/{vegetation-*,m11-vegetation,m12-floor,m13-flora,m26-region,m35-forest,m53-rock-plants,m54-close-flora,m55-*,m56-summer,m76-rendering,m79-airfield,m84-arrival,m85-rendering,m91-terrain,m92-forest,babylon-scenery-shadows,babylon-aerial-perspective,m19-qa,babylon-geometry,babylon-materials,babylon-cinematic-land,bjorli-cinematic-floor,bjorli-ground-changes,bjorli-refinement,scenery-regions,showcase-vegetation,m3-visual-ground}.test.mjs
npm run build -- --outDir tmp/m92/production
git diff --check
```

The M91 checksum covers 192 species and detail combinations plus 18 forest-floor templates. Positions, normals, UVs, part identifiers and indices matched byte for byte. Tests also exercise regional attachment, turn padding, partial uploads, buffer sharing, draw lists and disposal.

## Visual comparison

Separate local Vite previews used Chrome 159.0.8154.113 with WebGPU on Apple Metal 3, 1280 × 800 at DPR 1. Open each build with the same AS 33 Me and wait for all seven Bjorli or six Molde imagery levels and vegetation pending to clear.

- Cockpit views used `/?location=bjorli&aircraft=as33me&preview=cockpit&cockpitinspect=1&foundation=1` and the equivalent Molde URL.
- For near detail use `/?location=bjorli&aircraft=as33me&airfieldinspect=1&meacceptance=midday&atmosphere=cinematic&cockpitinspect=1&foundation=1`. Select High trees, then Forest edge and Woodland canopy in order.

| View | M91 submitted | M92 submitted | Batches in both | Shadow casters in both |
| --- | ---: | ---: | ---: | ---: |
| Bjorli cockpit | 54,841 | 54,841 | 4 | 0 |
| Molde cockpit | 31,054 | 31,054 | 3 | 0 |
| Forest edge | 157,455 | 157,455 | 49 | 2,116 |
| Woodland canopy | 171,604 | 171,604 | 36 | 221 |

Both close views matched across all four detail levels, including 9 and 10 indirect pages respectively. The forest edge included 11,461 ground-cover instances. Molde's settled LOD 2 and 3 split changed from 11,929 and 19,125 to 11,925 and 19,129. The CPU visible estimate changed from 20,609 to 20,611. Candidate totals varied between live loads. The initial Molde snapshots were still streaming and are excluded from the table.

Visual inspection found no obvious loss of coverage, foliage detail, colour or shadowing. These are static views with live imagery and time-varying clouds. They establish neither pixel identity nor performance in sustained flight. No endurance run or profiling was performed.
