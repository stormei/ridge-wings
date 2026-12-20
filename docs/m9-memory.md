# M9 memory evidence

The [M8 hour](m8-validation.md) showed a positive trend in live JavaScript heap even though the final collected heap was smaller than the initial one. The [analyzer](../scripts/m9-memory.mjs) reports two separate types of evidence.

- The continuous hour samples live page heap and backing storage at runway returns. Only the endpoints include collection, four worker readings and browser origin storage. The first endpoint precedes motion, so startup and cache changes enter the difference.
- The paused diagnostic settles the terrain and forces collection after every leg. It reports the same fields on every return and measures the endpoint change from the first return. This misses growth in the first round trip. The 20-minute mode uses the same route and 1,800 poses per leg as the continuous hour. Time spent collecting, waiting and taking screenshots is excluded from the rate denominator.

Both use the existing [regional protocol](m6-endurance.md), AS 33 Me cockpit and pinned local imagery at 1280 × 720. Run browser jobs one at a time on the same machine. Use a plain replay build with M9 committed, assign BUILD to the printed directory with /m9/dist appended, and assign PAUSED and LIVE to the two output directories. Use the tile setup in the regional protocol if needed.

```sh
node --test tests/m9-memory.test.mjs tests/m6-endurance.test.mjs
node scripts/m3-replay-build.mjs m9
node scripts/regional-endurance.mjs "$BUILD" standard --offline --hour --retention
node scripts/regional-endurance.mjs "$BUILD" standard --offline --continuous
node scripts/m9-memory.mjs "$PAUSED" "$LIVE"
```

Omit --retention for a full paused hour. Other run directories can be appended for historical comparisons. The analyzer checks the CPU, browser and RAM across runs, applies the M6 resource and timing checks and rejects incomplete routes. Short 120-pose diagnostic replays have a different workload and often lack repeated phases. Keep them separate. Only uninterrupted hours qualify for live analysis.

## Interpreting the rates

Each rate is in MiB per motion hour. Use only runway returns and group by Babylon bind-group creations since the latest reset. At each bin width (100 and 500 creations), compare three summaries.

1. The M6 slope removes each group's mean time and mean memory before fitting. Only repeated groups enter the estimate.
2. The median of pairwise rates uses same-bin observations separated by at least half the time between the first and last return. Long separation reduces amplification of short-term fluctuations.
3. Refit the M6 slope four times, dropping successive quarters of the return time span. Large shifts suggest that one part of the route sequence matters disproportionately.

Missing support yields null. Pairs can share samples and successive returns can be correlated. These sensitivity checks supply no statistical confidence interval. On short runs the hourly rate extrapolates beyond the measurement. Report actual span, pair counts and endpoint changes alongside rates. Live samples include garbage and timing jitter. The paused protocol changes cache timing and gives workers time to drain. Compare direction and sensitivity separately for each run. Origin storage includes persistent site data. Summing it with heap and backing bytes would misstate memory use. None of these readings measures GPU residency.

## Historical controls

The M5 paused hour (xBeg1w) reproduced the old positive signal. Its 100 and 500 creation slopes were +13.60 and +13.72 MiB per motion hour, with both long-pair medians +13.80. Omitting a quarter yielded +13.47 to +13.96. The [M6 notes](m6-endurance.md) document a long pause in that run. It serves only as a diagnostic control.

For M8 continuous q0Qk3w, slopes were +11.32 and +11.27, while long-pair medians were +9.18 and +0.63 across 26 and 55 pairs. Omitting a quarter yielded +1.07 to +29.35. The positive live trend depends on sampling and phase definitions. Establishing a leak requires additional evidence such as sustained growth after collection and attribution to retained objects.
