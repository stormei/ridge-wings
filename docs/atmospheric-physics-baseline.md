# Atmospheric physics challenge baseline

The [HTML engineering report](../experiments/atmospheric-physics-challenge/baseline/index.html) records the measured baseline and approval proposal. This phase adds the lab and evidence only. Simulator physics and browser entry points were left unchanged.

From the Flightline root with the lockfile dependencies available and Node 22.12 or newer on the 22 line:

```sh
node experiments/atmospheric-physics-challenge/lab.mjs > /tmp/flightline-atmosphere.json
gzip -n -c /tmp/flightline-atmosphere.json > /tmp/flightline-atmosphere.json.gz
python3 experiments/atmospheric-physics-challenge/report.py
node --test tests/{soaring-weather,atmosphere-profile,thermal-core,thermal-parcels,terrain-airflow,thermal-cloud-field,ridge-clouds,ridge-cloud-worker,first-thermal,advanced-thermalling,showcase-shared-thermal,showcase-flight-dynamics,as33-flight,as33me-flight,ls8-flight-suite,arcus-flight}.test.mjs
```

The report generator reads the frozen capture by default. Pass the new compressed capture as its optional input to regenerate the delivered HTML in place. The original capture contains inputs, source hashes, hardware, runtime, seeds and raw measurements. The source archive preserves the exact hashed files for audit and replay. Extract it in a separate checkout when needed. To compare separate processes, parse the JSON, remove the top-level `timing` entry and the `manifest.createdUtc` timestamp, and compare the resulting objects.

The lab imports the live atmosphere and wing moment modules and extracts the live weather adapter from `game.js`. It uses the SDK’s regular aircraft XML and WASM binary with synthetic terrain or an offline profile. Timings cover Node CPU only. The frozen evidence does not establish meteorological accuracy or flight-rendering performance. No fit or held-out scoring has begun.
