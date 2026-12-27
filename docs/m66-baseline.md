# M66 graphics and atmosphere baseline

[The M66 manifest](../benchmarks/m66.json) is the reference for gameplay work.
It preserves the local state of main at `e2a347d12fb0c095ff9c794b5b7369ccd5de2360`
plus the 13 Bjorli village files listed in `localOverlay`. Checking out the
commit alone omits these changes. The local archive
`tmp/m66-freeze/local-files.tar.gz` contains their working copies. Its SHA-256
is recorded in `overlaySha256`. The archive and full screenshots are ignored
by Git. The earlier M27 and M35 references remain in place.

The freeze changes no simulation, rendering, saved preferences or launch
defaults. The comparison explicitly selects `cloudMode=m66` for Takram with
parcel transport. A fresh normal Bjorli session defaults to Takram Vanilla
unless the pilot has saved a selection. A soaring scenario that relies on
the M66 cloud cues should select M66 explicitly.

## Check a gameplay change

Run from the repository root with Node 22 and the locked dependencies.

```sh
node --test tests/m66-baseline.test.mjs
node scripts/m66-check.mjs
```

The test runs the offline atmosphere comparison. The second command also
checks the 385 source and reference files, eight groups of 11,126 public
assets in total, and local reference images when present. Changes to shared
game, Explorer, HTML and dependency lock files print warnings for review
because gameplay edits can touch them. Other mismatches fail the command.
Review the diff before accepting a change. Neither command writes a reference.

For a visual comparison use Chrome with WebGPU and terrain imagery access.
Choose a fresh label for each run. The capture script starts its own Vite
server and writes only to a new directory under `tmp/m66-freeze/`.

```sh
node scripts/m66-visual.mjs review-01
node scripts/m66-check.mjs review-01
```

## Visual reference

Captured on Apple M5, arm64 macOS, AC power, Chrome 159.0.8154.113,
1100 × 700 at device scale 1 with cinematic clouds at 550 × 350.
Each view used seven terrain levels from z18 to z12 and reported zero
terrain failures or fallback jobs. The exact settings and image signatures
are in the manifest. The original PNGs are in `tmp/m66-freeze/frozen/`.

| View | Altitude MSL | Heading | Conditions at 14:00 local |
| --- | ---: | ---: | --- |
| Bjorli Explorer | 883 m | 300° | June 19, fair, 260° at 12 kt |
| Romsdalen Explorer | 2,000 m | 331° | June 19, fair, 260° at 12 kt |
| AS 33 Me cockpit at Bjorli | 1,900 m | 320° | June 21, strong, 135° at 9 kt |

The checker compares pose, weather controls, renderer, cloud profile, grid
and terrain levels. It uses M35's 50 × 50 pixel patches for RGB and local
contrast, with maximum mean absolute difference 3 and 95th percentile 10.
Inspect the images when browser versions, imagery or overlays change.
The cockpit is a pinned inspection view with instrument diagnostics. These
static captures cannot measure flicker, flight performance or instrument
operation. See [the M66 flight report](m66-parcel-transport.md) for the
earlier moving flight and timing measurements.

An independent Chrome session passed all three comparisons. Mean absolute
patch difference and p95 were 0.52 and 2 at Bjorli, 0.25 and 1 in
Romsdalen, and 0.42 and 2 in the cockpit. All source, asset, shared file
and atmosphere checks matched. The 105 focused tests passed with Node
22.23.5 using the following command.

```sh
node --test tests/m66*.test.mjs tests/m65*.test.mjs tests/thermal-vision.test.mjs \
  tests/bjorli-*.test.mjs tests/m35-region.test.mjs tests/vegetation-motion.test.mjs \
  tests/flight-recording.test.mjs tests/m34-pilot.test.mjs
```

## Atmosphere reference

Four independent four-minute windows start at Bjorli, Romsdalen,
Romsdalsfjord and Molde. Each probe moves west at 20 m/s and north at
26 m/s. This uses local relief, seed 731, the strong preset, the sun for
2026-06-21 at 12:00 UTC, wind from 135° at 9 kt, 44% cover, a base
1,750 m above the 583 m datum and a depth of 1,250 m. No live weather
provider is involved.

The replay samples wind, lift components and turbulence every two seconds
at cloud base and 400, 800 and 1,200 m below it. It hashes 1,936 samples
rounded to four decimal places and 100 pairs of moisture volume and Takram
weather map byte arrays at ten-second intervals. It also compares counts
of moist and actively fed columns. The probes can intersect terrain.
These checks detect changes to the model and its cloud inputs. They do
not establish real-world accuracy or represent a continuous flight.
