# M15 · Bjorli river current and shallow banks

The local WorldCover channel retains the M13 mesh and sampled terrain. With M14 active, the four resident ELVIS tiles touching the airport origin supply downstream vectors. The nearest line in the surrounding 128 m buckets drives each wet vertex. Support falls smoothly from 24 to 48 m because the independent masks disagree on some banks. Rebuild the attribute when any of these four tiles enters or leaves the cache. A patch outside the support has no directed flow. There is no extra network request or terrain probe. Regional ELVIS strips already supply downstream vectors and a longitudinal grade. Other river materials retain their prior shader.

The M15 WebGPU shader uses two staggered four-second phases. Each advects a noise field downstream and fades before resetting. An approximate grade and a bank-distance proxy increase centre current from 0.94 m/s on flat reaches to 3.29 m/s in steep sections, with a 0.38 speed factor in the shallows. These are visual parameters. Local grade comes from the draped normal along the current. Regional grade comes from adjacent terrain samples. Both may include terrain noise. Noise controls broken foam on descending stretches and a small amount of bank froth. A pixel-footprint filter suppresses short ripples and foam at distance. The bank-distance proxy controls gravel visibility, optical attenuation and edge blending. The shader uses an approximate sky and wooded horizon for river reflections.

In the scenery viewer compare River and Bend with `scenery15=0` and `scenery15=1`, keeping M12–M14 active. The regional channels use estimated widths. Direction can change abruptly at junctions. The model supplies no surveyed depth, physical discharge, obstacle wake or changes to aircraft, atmospheric or ground contact dynamics.

```sh
node --test tests/m15-river.test.mjs tests/m13-river.test.mjs tests/m14-stream.test.mjs tests/scenery-polish.test.mjs
```

13 checks passed on Node 22.23.5, including projection at the River station, a tile boundary, late arrival and eviction, material selection and the local mesh regressions. The NullEngine checks cover shader wiring. Browser inspection is described in the milestone report.
