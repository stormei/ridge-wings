# M7 live cross-country comparison

The [comparator](../scripts/m7-comparison.mjs) reads the 30-second live cross-country scenario from the [foundation benchmark](../scripts/foundation-benchmark.mjs). Each input is the directory containing cross-country.json and its screenshot. The comparison is read-only. Keep benchmark outputs under ignored tmp.

## Method

Run a clean production build of each revision with the same settings. Run one crossing at a time. Alternate launch order across pairs, record all attempts and identify their builds. Keep profiling and instrumentation experiments separate. The comparator rejects samples with an atlasLatency field and checks browser, processor, kernel, memory, resolution, plan, actual settings, cockpit, WebGPU, timing integrity and browser errors. Directory order supplies milestone labels because historical captures do not record the Git revision. Confirm the build identities separately.

```sh
node --test tests/m7-comparison.test.mjs
node scripts/foundation-benchmark.mjs "$M6_BUILD" cross-country
node scripts/foundation-benchmark.mjs "$M7_BUILD" cross-country
node scripts/foundation-benchmark.mjs "$M7_BUILD" cross-country
node scripts/foundation-benchmark.mjs "$M6_BUILD" cross-country
```

Assign the printed directories to M6A, M7A, M7B and M6B in launch order. Supply the M6 directory first **within each pair** regardless of launch order. Omit --history if prior captures are unavailable. Omit --pairs for historical checks alone.

```sh
node scripts/m7-comparison.mjs \
  --history tmp/foundation-run-{83IUj8,kGIQk3,OCujTN,V2cwyI,ce8yPS,iZTRkI,PLg0PJ} \
  --pairs "$M6A" "$M7A" "$M6B" "$M7B"
```

## Reading the JSON

Each run reports browser animation intervals, simulator FPS at the final snapshot, and atlas counters. The p95 and p99 values use nearest rank in milliseconds. The low1 field is 1,000 divided by the mean of the slowest 1% of intervals. Counts use strictly more than 20 or 50 ms before rounding. A small change in affected frame count can move p99 between display periods.

Each pair subtracts M6 from M7. The pairedChange field gives the median of those differences. The two separate medians can differ by another amount. Historical deltas subtract each archived reading from the candidate median. These are descriptive statistics. The observations include variable provider and worker timing, and a few pairs cannot demonstrate statistical significance or attribute delays to individual GPU operations.

The atlas field contains end minus start counter differences. The intervalBaseMiB field excludes startup while totalBaseMiB includes it. Neither counts GPU memory, mipmap cost or texture shift bandwidth. A null starting atlas count indicates missing historical telemetry. Check residency at both endpoints before interpreting differences in transfer volume.

## Historical control

The archived captures used an Apple M5 MacBook Air with 16 GiB, macOS 26.6.2, Chrome 159.0.8154.108 WebGPU at 1920 × 1080 and the AS 33 Me cockpit at Bjorli. The [plan](../benchmarks/foundation.json) uses 21 June at 14:00, high trees, low clouds, soaring and 12 kt from 260°.

| Build | FPS | p99 ms | Above 20 ms | Above 50 ms |
|---|---:|---:|---:|---:|
| M0 | 59.67 | 16.8 | 8 | 1 |
| M1 | 60.00 | 16.8 | 0 | 0 |
| M2 | 60.00 | 16.8 | 0 | 0 |
| M3 | 60.00 | 16.8 | 0 | 0 |
| M4 | 59.64 | 16.8 | 11 | 0 |
| M5 | 59.60 | 16.8 | 12 | 0 |
| M6 | 58.17 | 33.4 | 52 | 0 |

M6 started with six live atlases and ended with seven. M2–M5 started and ended with seven. The M0 and M1 captures lack the resident count. A fresh matched M6 control is important when assessing M7.
