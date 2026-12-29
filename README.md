# RidgeWings · Babylon.js

RidgeWings is a browser-based soaring simulator. Vite serves the JavaScript and TypeScript modules, Babylon.js renders the scene using WebGPU, and JSBSim runs the aircraft flight model.

Open [Bjorli with the AS 33 Me](http://127.0.0.1:4173/?location=bjorli&aircraft=as33me) on the development server and choose **Free Flight**. Press **C** to switch between chase and cockpit views. A WebGPU device and a secure browser context (localhost or HTTPS) are required. There is no WebGL fallback.

Choose [Cloud edge](docs/cloud-film.md) on the homepage for a 20-second AS 33 Me flight over Bjorli using the game renderer.

The [migration notes](docs/babylon-webgpu.md) cover the rendering pipeline and verification. [M104](docs/m104-dependencies.md) documents native aircraft, scene and viewer ownership. Run `node scripts/audit-three.mjs --require-zero` to check source code, packages and production chunks.

## Where to find the code

| Folder | Responsibility |
| --- | --- |
| [src/app](src/app) | Browser startup, simulator loop and environment composition. Start with [bootstrap.js](src/app/bootstrap.js) to follow the routes into the application. |
| [src/flight](src/flight) | Flight state and controls, aerotow, lessons, recording, performance and [instruments](src/flight/instruments). |
| [src/atmosphere](src/atmosphere) | Wind, thermals, ridge lift, turbulence, weather imports and the atmospheric inputs to flight physics. Start with [soaring-weather.js](src/atmosphere/soaring-weather.js). |
| [src/aircraft](src/aircraft) | Aircraft runtime modules, grouped by aircraft family. Model viewers and authoring files live in [aircraft](aircraft). |
| [src/scenery](src/scenery) | Location modules, terrain, [vegetation](docs/vegetation-engine.md) and [water rendering and simulation](src/scenery/water). |
| [src/rendering](src/rendering) | [Babylon WebGPU renderer](src/rendering/babylon), [clouds](src/rendering/clouds) and [cockpit materials](src/rendering/cockpit). |
| [src/ui](src/ui) | User interface, screens and styles, including the [flight planner](src/ui/planner), [weather tools](src/ui/weather) and [landing page](src/ui/landing). |
| [src/audio](src/audio), [src/showcase](src/showcase) | Sound, music and shared scenery helpers. The in-game [cloud sequence](src/flight/cloud-film.js) lives in the flight module. |
| [src/server](src/server) | Vite plugins for development-time imagery, asset handling and benchmark capture. |

The public HTML entry points stay at their existing URLs. [public](public) contains browser-served assets and JSBSim data. [scripts](scripts) contains build and audit tools, [tests](tests) contains regressions.

Place new runtime modules with the feature that owns them. Keep presentation code in the relevant UI or rendering folder and keep headless physics independent of the renderer.

## Run and verify

Use the [M66 graphics and atmosphere baseline](docs/m66-baseline.md) to check scenery, WebGPU views, lift and cloud inputs during gameplay development.

Use Node 22.12 or later on the Node 22 line.

```sh
npm ci
npm run dev
npm test
npm run build
npm run test:babylon
npm run typecheck:water
npm run test:water
```

The dev server listens at `http://127.0.0.1:4173`. The full Node suite runs offline with `npm test`. See the [verification guide](docs/babylon-webgpu.md#verification) for the Chrome WebGPU flight and regional imagery audits, [AGENTS.md](AGENTS.md) for the flight checks and [ATTRIBUTION.md](ATTRIBUTION.md) for asset provenance.

Open the [Bjorli vegetation viewer](http://127.0.0.1:4173/vegetation.html?view=100&quality=high) to inspect tree species, land cover, shadows and level of detail. The [land-cover guide](docs/worldcover.md) and [Norwegian forest inventory guide](docs/sr16.md) cover the offline data pipeline.
