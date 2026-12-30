# M131 — GPU profiling and zero-copy vegetation

The frozen baseline is [M130](https://github.com/stormei/ridge-wings/commit/6d5687bc27e8b1861968fa7640fddbf6e2be3a81). The local production reference is `tmp/m130/verified`. Both revisions use the same public assets, AS 33 Me and flight settings.

## Rendering

The WebGPU device requests optional `indirect-first-instance`. When available, near and distant visibility passes publish directly into storage buffers with vertex usage. Their indexed indirect commands select a 2,048-row or 16,384-row page via firstInstance. The four Babylon instance attributes borrow the same allocation across draws. Visibility owns its lifetime. Rebinding occurs on resource changes, including fallback and recovery. The landscape and active lake reflection use the same compacted rows. Density, culling thresholds, row order, materials, shadow pages, terrain detail and flight physics are unchanged.

Zero-copy applies between GPU compaction and vertex fetch. Source uploads, command/configuration updates and direct draws still exist. If a page is ineligible or compute is unavailable during warmup, it gets a private stream with current rows. Devices lacking the feature retain the M130 copy strategy. Use `?forestCopy=1` to force it. Both device feature access and the diagnostic storage inventory use Babylon internals and should be rechecked on upgrades.

## Diagnostics

Use `?passprofile=gpu&profileScale=fixed` to hold the primary render scale at its configured maximum. Other adaptive systems including cloud resolution continue to operate. Without the profiling flag the standard scheduler and scale controller remain active. In the console use the following calls.

```js
const gpu = document.querySelector('#game').flightGpu
gpu.reset()
gpu.snapshot()
```

Babylon timestamps cover available compute shaders, render graph targets and main pass. Readbacks arrive asynchronously. Each duration distribution keeps up to 240 recent observations, including zeroes, with a separate cumulative observation count. Do not sum these medians. Some targets run intermittently. Sub-0.066 ms measurements were often quantized to zero on this device. Without timestamp support, counters for transfers and allocations remain available.

The profiler counts encoded copy bytes and calculates avoided bytes from the candidate range of each shared draw. This measures logical transfers, excluding driver internals. Every 30 submissions it samples unique Babylon storage and forest instance buffers by ID. Creation and retirement counts describe changes between inventories. Short-lived allocations may be missed. The footprint excludes textures, driver caches and other vertex/index resources.

For controlled diagnostics only, `gpu.omit('forest')`, `gpu.omit('terrain')` or `gpu.omit('sky')` excludes that group from the landscape list. Restore with `gpu.omit(null)`. The sky selection covers the dome. Subtraction includes changes in overdraw, history and streaming, so it cannot isolate shader time.

## GPU measurements

Apple M5, macOS arm64, Chrome 159.0.8154.113 headless WebGPU, Node 22.23.5, 1280 × 800 DPR 1. Power and lid state unrecorded. The same instrumented M131 build ran with the M130 copy strategy and with direct binding. The release build also accounts for private fallback uploads in the existing world statistics. Each moving sample followed 180 warmup callbacks and covered 300 callbacks. The runway row uses the final restored 100 callbacks. The two launches can admit slightly different numbers of candidates.

| Scene | Copies in control → shared | MiB avoided per shared frame | Private instance MiB, control → shared | Landscape median ms, control → shared | Landscape p95 ms, control → shared |
|---|---:|---:|---:|---:|---:|
| Bjorli free flight | 1,965 → 0 | 4.58 | 12.25 → 0 | 11.40 → 11.08 | 13.43 → 13.70 |
| Molde free flight | 1,174 → 0 | 2.21 | 7.00 → 0 | 8.52 → 8.72 | 11.01 → 10.49 |
| Bjorli advanced thermalling opening | 1,335 → 0 | 2.88 | 10.50 → 0.88 | 5.18 → 5.70 | 8.00 → 8.19 |
| Bjorli runway exterior | 1,900 → 0 | 4.35 | 15.61 → 2.55 | 11.21 → 11.08 | 12.91 → 12.26 |

On the runway, 1,300 near and 600 distant draws bypassed 456,296,000 bytes. Both runs retained 24,602,748 storage bytes. Airborne compaction in these windows covered distant pages only. The shared runway landscape median went from 11.27 ms to 10.03 with forest excluded, 8.59 with terrain excluded, 11.40 with sky excluded and 11.08 after restoration. The lake reflection measured 12.39 ms median on 11 observations in the restored window. Its intermittent cost and the regular landscape cost merit separate investigation. The timing changes are mixed. A faster GPU frame is unproven.

## Flight comparison against frozen M130

These were separate 16-second moving flights with normal adaptive settings, no continuous GPU profiling, and a 1280 × 800 viewport. Durations are browser animation callback intervals. Bjorli free flight pools two runs per revision. Each other case has one run per revision. Values read from M130 to M131.

| Flight | Intervals | Median ms | p95 ms | p99 ms | Over 25 ms | Over 50 ms |
|---|---:|---:|---:|---:|---:|---:|
| Bjorli, about 600 m each | 1,885 → 1,895 | 16.7 → 16.7 | 16.8 → 16.8 | 33.3 → 33.3 | 34 → 25 | 1 → 1 |
| Molde, about 608 m | 941 → 948 | 16.7 → 16.7 | 16.8 → 16.8 | 33.4 → 33.3 | 19 → 11 | 0 → 0 |
| Bjorli cockpit, 551 m | 958 → 958 | 16.7 → 16.7 | 16.8 → 16.8 | 16.8 → 16.8 | 2 → 3 | 0 → 0 |

The two Bjorli runs had 7 and 27 intervals above 25 ms on M130, versus 9 and 16 on M131. That spread limits conclusions about stalls. All eight flights completed without reported browser errors. The cockpit case covers the opening glide of Advanced thermalling. Sustained turns and cross-country endurance remain unmeasured.

Visual inspection of the free flights and lesson showed comparable aircraft, trees, terrain, clouds and coastline where visible. The fixed runway copy and shared captures showed comparable near grass and distant treeline. Streaming and timing vary across launches. These are visual checks without a claim of pixel identity. The standalone WebGPU test used two indexed indirect draws per layout with reversed page inputs. Both produced the expected [18, 17] pixels.

## Reproduction

Use the M130 build procedure in [the previous report](m130-adaptive.md) for each revision with separate output directories. The production builds used Vite with public copying disabled followed by an APFS clone of public assets. On other filesystems use a normal copy. Use the M131 scripts to drive both builds. Run browser checks serially, separate from headless checks.

```sh
export FLIGHT_REPORT_DIR=tmp/m131
for run in base1 base2 final1 final2
do
  case "$run" in
    base*) build=tmp/m130/verified ;;
    final*) build=tmp/m131/release ;;
  esac
  node scripts/m121-vegetation.mjs "$build" "$run" bjorli
done
node scripts/m122-compare.mjs tmp/m131/{base1,base2,final1,final2}-bjorli
node scripts/m121-vegetation.mjs tmp/m130/verified base1 molde
node scripts/m121-vegetation.mjs tmp/m131/release final1 molde
node scripts/m122-compare.mjs tmp/m131/{base1,final1}-molde
node scripts/m121-vegetation.mjs tmp/m130/verified thermbase bjorli --thermal
node scripts/m121-vegetation.mjs tmp/m131/release thermfinal bjorli --thermal
node scripts/m122-compare.mjs tmp/m131/{thermbase,thermfinal}-bjorli
node scripts/m131-profile.mjs tmp/m131/release
# Use an active local Vite server for the isolated indirect draw test.
node scripts/m131-webgpu.mjs http://127.0.0.1:4177/
node --test --test-concurrency=6 tests/*forest*.test.mjs tests/*vegetation*.test.mjs tests/*terrain*.test.mjs tests/babylon-*.test.mjs tests/m{7-schedule,15-mirror,76-rendering,85-rendering}.test.mjs tests/m12[2-9]-*.test.mjs tests/m130-load.test.mjs tests/lift-*.test.mjs tests/thermal-vision.test.mjs
npm run test:foundation
```

The production Vite build passed. The focused suite passed 453 tests. Foundation passed 653 tests and the water type check, with zero skips. Suites overlap. The WebGPU runs used the production directories directly in place of the optional foundation rebuild wrapper. The forced copy path was exercised on the same device. An adapter physically missing indirect-first-instance was unavailable.
