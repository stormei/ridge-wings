# M15 independent checks

The reference is M14 commit `cd98bd7`. The tests below use the packaged hydrographic extracts, with no network reads, on Node 22.23.5.

```sh
node --test tests/m15-qa.test.mjs tests/as33-flight.test.mjs tests/as33me-flight.test.mjs
npm run typecheck:water
npm run test:water
git diff --name-only cd98bd7 -- aircraft public/jsbsim-data src/simulation
```

## Geographic checks

- A separate point-in-polygon and nearest-edge calculation uses the packed vector outline of NVE lake 35898. It includes island rings. A 16 m lattice samples 4 m texel centres, with distances capped at the shader's 128 m limit. All 3,540 dry samples and 2,856 wet samples agreed in classification. Within the wet group, absolute distance error was 1.73 m at the 95th percentile and 5.63 m at maximum. This measures how faithfully the texture represents the supplied outline. It cannot measure survey error, actual depth or reservoir level.
- Four adjacent ELVIS tiles supplied directions to 13,301 of the 15,858 local channel vertices. The remaining 2,557 vertices received no current vector. At the River inspection position, all 114 vertices within 25 m pointed northwest and produced a positive grade above 0.04 on a controlled plane rising east and south. This tests the coordinate convention. Actual stream velocities, turbulence and whitewater are illustrative.

The two AS 33 flight tests passed. The aircraft, JSBSim and simulation directories had no tracked changes against the reference. Water type checking and all 42 water tests passed. The existing uncommitted default aircraft selector changes were present at the start of the review.

## Camera projection

The mirror test uses a 0.3 radian camera roll above the primary lake and the Upland lake roughly 198 km away. It compares projecting three reflected world points through the original camera with projecting their unreflected equivalents through the mirror camera. This accounts for horizontal handedness correction and reverse-depth conversion. In both cases, the point 3 m below water projected beyond the near clip plane. Points 3 m and 20 m above the surface remained within depth bounds. This numerical check covers the CPU transform. It does not test GPU sampling or temporal stability.

## Short visual inspection

The lead supplied paired WebGPU captures for Lake (mirror), Shore, River, Bend, Basin, Tarn and Upland. I independently checked the images and accompanying metadata. The capture host used an Apple M5 with 16 GiB and Chrome 159.0.8154.108 at 1440 × 900. Both sides used 14:00 on 21 June, high trees, low cloud quality and 12 kt of wind. The M14 reference used the current build with scenery15=0. Camera settings, renderer and all seven terrain levels matched. All seven pairs had zero recorded errors and no reported incomplete terrain or hydrography loads. All seven M15 views reported shoreline updates without failures.

Lake and Shore show reflected trees, hills and clouds. The Lake capture reported 26 tree and 45 terrain draws in the mirror pass. Upland preserved the central island approximately 198 km from Bjorli. Basin and Upland have visible pale bands around small islands. The angular Basin boundary and the discrepancy between Tarn's polygon and the aerial photograph persist. River and Bend show broken white flecks. Still images cannot establish downstream animation speed or the stability of reflections during manoeuvres.

Two additional cinematic Lake images at 20:30 show distinct tree silhouettes and cloud forms in calm conditions, then broader distortions at 24 kt. In the bottom 40% of each image the mean absolute difference in encoded luma between horizontal neighbours increased from 0.224 to 0.375 on a 0–255 scale. The calculation used RGB weights 0.2126, 0.7152 and 0.0722. This describes texture variation only. The snapshots do not synchronize cloud or wave animation phases. Extended browser performance and endurance checks stayed paused.
