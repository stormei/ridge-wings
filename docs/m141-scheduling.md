# Bjorli GPU profiling findings from the discarded M141 experiment

M140 (`13d16b926ab639f0a45601948d5f2e51791ee7b7`) remains the simulator baseline. The following timestamps came from the initial experimental M141 build during a separate 63-second AS 33 Me flight at Bjorli. The run used fixed scale at 1280 × 800, DPR 1, WebGPU in headless Chrome 159.0.8154.113 on an Apple M5 with macOS arm64, AC power and lid open.

| GPU pass | Median ms | P95 ms |
|---|---:|---:|
| Landscape and clouds | 10.75 | 12.85 |
| Outdoor reflection | 7.08 | 12.19 |
| Lake reflection | 6.55 | 8.91 |
| First GGX filter | 6.09 | 8.13 |

The rolling distributions cover up to 240 observations per pass. Intermittent passes run on different frames, so adding their percentiles would misrepresent frame cost. Terrain, vegetation and sky share the landscape pass. To isolate their costs, measure them separately in a controlled scene. Delayed timestamps matched 235 of the last 240 frame IDs. Continuous queries added substantial overhead. The original local trace remains in `tmp/m140/m141profile/report.json`.

## Why the scheduler was discarded

Separate 189-second flights used default adaptive quality with six camera changes. Three M140 runs pooled to 58.37 FPS, 2.65% of intervals over 25 ms and 74.4% native landscape samples. Two revised M141 runs pooled to 57.62 FPS, 3.97% over 25 ms and 80.8% native samples. M140 alone ranged from 57.48 to 59.82 FPS. The scheduler showed no reliable performance gain.

The 147–168 second cockpit leg recorded 103 and 72 slow intervals in the revised runs versus 8 in the intervening M140 flight. Investigate that leg and simultaneous landscape and reflection work before revisiting scheduling. The cause remains unconfirmed.
