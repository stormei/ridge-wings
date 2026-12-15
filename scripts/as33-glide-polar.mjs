import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl, wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';

const modelPath = 'public/jsbsim-data/aircraft/as33/as33.xml';
const model = readFileSync(new URL(`../${modelPath}`, import.meta.url));
const wasmPath = fileURLToPath(wasmBinaryUrl);
const sdkPackage = new URL('../package.json', import.meta.resolve('@0x62/jsbsim-wasm'));
const sdkVersion = JSON.parse(readFileSync(sdkPackage, 'utf8')).version;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const feetToMetres = 0.3048;
const knotsToKmh = 1.852;
const poundsToKg = 0.45359237;
const hz = 120;
const settleSeconds = 5;
const measureSeconds = 20;
const altitudeFt = 300;
const firstKmh = 80;
const lastKmh = 210;
const massKg = 400;
const wingAreaM2 = 10;
const wingSpanM = 18;

// Manual p. 5.12 at 400 kg, rounded to km/h. Match the detent names in
// p. 5.14 by order. The current XML uses different physical deflections.
const flapSchedule = [
  {minKmh: firstKmh, detent: '5', command: 1 / 3, degrees: 7},
  {minKmh: 86, detent: 'N', command: 0, degrees: 3},
  {minKmh: 99, detent: '4', command: -0.25, degrees: 1},
  {minKmh: 116, detent: '3', command: -0.5, degrees: -1},
  {minKmh: 143, detent: '2', command: -0.75, degrees: -3},
  {minKmh: 166, detent: '1', command: -1, degrees: -6},
];

const reference = {
  source: 'Alexander Schleicher AS 33 Es Flight Manual, issue 01.11.2020, §5.3.1 p. 5.9',
  url: 'https://www.a-glider-for-renting.com/Dedicated/pdf/AS-33%20D-KTJL%20Flight%20Manual.pdf#page=99',
  basis: 'Approximate readings of the 400 kg preliminary 18 m curve. The speed axis does not specify IAS, CAS or TAS.',
  chartGuideGlideRatio: 56,
  // Positive descent magnitudes read from the chart, not tabulated flight-test values.
  points: [
    [80, 0.47], [90, 0.48], [100, 0.50], [110, 0.55], [120, 0.62],
    [130, 0.71], [140, 0.82], [150, 0.93], [160, 1.08], [170, 1.24],
    [180, 1.41], [190, 1.62], [200, 1.85], [210, 2.12],
  ],
};

const mean = values => values.reduce((total, value) => total + value, 0) / values.length;
const range = values => Math.max(...values) - Math.min(...values);

async function measure(targetCasKmh) {
  const flap = flapSchedule.findLast(entry => targetCasKmh >= entry.minKmh);
  const label = `${targetCasKmh} km/h, flap ${flap.detent}`;
  const sim = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl, wasmUrl: wasmPath, log: {console: false},
  });
  try {
    sim.writeDataFile('aircraft/as33/as33.xml', model.toString('utf8'));
    sim.configurePaths({rootDir: '/runtime', aircraftPath: 'aircraft', enginePath: 'engine', systemsPath: 'systems'});
    sim.setDt(1 / hz);
    assert(sim.loadModel('as33'), 'JSBSim could not load the AS 33 Es model');
    const set = (property, value) => sim.setPropertyValue(property, value);
    const get = property => sim.getPropertyValue(property);
    for (const [property, value] of Object.entries({
      'ic/h-sl-ft': altitudeFt,
      'ic/terrain-elevation-ft': 0,
      'ic/lat-gc-deg': 62,
      'ic/long-gc-deg': 8,
      'ic/psi-true-deg': 0,
      'ic/phi-deg': 0,
      'ic/beta-deg': 0,
      'atmosphere/wind-north-fps': 0,
      'atmosphere/wind-east-fps': 0,
      'atmosphere/wind-down-fps': 0,
      'gear/gear-cmd-norm': 0,
      'gear/gear-pos-norm': 0,
      'fcs/speedbrake-cmd-norm': 0,
      'fcs/flap-cmd-norm': flap.command,
    })) set(property, value);

    const runIc = () => assert(sim.runIc(), `Initial conditions failed at ${label}`);
    const trim = solveArcusTrim({set, get, runIc, speedKts: targetCasKmh / knotsToKmh});
    assert(trim.converged, `Trim failed at ${label} (alpha ${trim.alphaDeg}°, residual ${trim.residual})`);
    const samples = [];
    // Hold the trim solution and allow JSBSim to fly freely. Sample the
    // midpoint step of each tenth of a second in the measurement window.
    for (let step = 1; step <= hz * (settleSeconds + measureSeconds); step++) {
      assert(sim.run(), `JSBSim stopped at ${label}, step ${step}`);
      if (step <= hz * settleSeconds || step % (hz / 10) !== hz / 20) continue;
      const sample = {
        casKmh: get('velocities/vc-kts') * knotsToKmh,
        tasKmh: get('velocities/vt-fps') * feetToMetres * 3.6,
        horizontalMps: Math.hypot(get('velocities/v-north-fps'), get('velocities/v-east-fps')) * feetToMetres,
        sinkMps: get('velocities/v-down-fps') * feetToMetres,
        altitudeM: get('position/h-agl-ft') * feetToMetres,
        bankDeg: get('attitude/phi-rad') * 180 / Math.PI,
        sideslipDeg: get('aero/beta-deg'),
        flapDeg: get('fcs/flap-pos-deg'),
        gear: get('gear/gear-pos-norm'),
        airbrake: get('fcs/speedbrake-pos-norm'),
      };
      assert(Object.values(sample).every(Number.isFinite), `Non-finite telemetry at ${label}`);
      assert(
        sample.sinkMps > 0 && sample.horizontalMps > 0 && sample.altitudeM > 0,
        `Expected an airborne descent at ${label}`,
      );
      assert(
        Math.abs(Math.hypot(sample.horizontalMps, sample.sinkMps) - sample.tasKmh / 3.6) < 0.01,
        `Air and ground speeds should agree in still air at ${label}`,
      );
      assert(Math.abs(sample.bankDeg) < 0.5 && Math.abs(sample.sideslipDeg) < 0.5, `Not a straight glide at ${label}`);
      assert(
        Math.abs(sample.flapDeg - flap.degrees) < 0.001 && Math.abs(sample.gear) < 0.001 && Math.abs(sample.airbrake) < 0.001,
        `Incorrect flap, gear or airbrake state at ${label}`,
      );
      samples.push(sample);
    }

    assert.equal(samples.length, 10 * measureSeconds);
    const cas = samples.map(sample => sample.casKmh);
    const sink = samples.map(sample => sample.sinkMps);
    const measuredCasKmh = mean(cas);
    const sinkMps = mean(sink);
    const horizontalMps = mean(samples.map(sample => sample.horizontalMps));
    const casRangeKmh = range(cas);
    const sinkRangeMps = range(sink);
    assert(
      Math.abs(measuredCasKmh - targetCasKmh) < 0.5 && casRangeKmh < 0.25 && sinkRangeMps < 0.08,
      `Unsteady at ${label}: mean CAS ${measuredCasKmh}, CAS range ${casRangeKmh}, sink range ${sinkRangeMps}`,
    );
    const measuredMassKg = get('inertia/weight-lbs') * poundsToKg;
    assert(Math.abs(measuredMassKg - massKg) < 0.05, `Model mass is ${measuredMassKg} kg at ${label}`);
    assert(Math.abs(get('metrics/bw-ft') * feetToMetres - wingSpanM) < 0.01, 'Expected the 18 m wingspan');
    assert(Math.abs(get('metrics/Sw-sqft') * feetToMetres ** 2 - wingAreaM2) < 0.01, 'Expected 10 m² wing area');
    return {
      targetCasKmh, measuredCasKmh, tasKmh: mean(samples.map(sample => sample.tasKmh)),
      sinkMps, horizontalMps, glideRatio: horizontalMps / sinkMps,
      detent: flap.detent, flapDeg: samples[0].flapDeg,
      massKg: measuredMassKg, cgXIn: get('inertia/cg-x-in'), casRangeKmh, sinkRangeMps,
    };
  } finally {
    sim.destroy();
  }
}

const polar = [];
for (let speed = firstKmh; speed <= lastKmh; speed++) polar.push(await measure(speed));
const minimumSink = polar.reduce((best, point) => point.sinkMps < best.sinkMps ? point : best);
const bestGlide = polar.reduce((best, point) => point.glideRatio > best.glideRatio ? point : best);
for (const [metric, point] of Object.entries({minimumSink, bestGlide})) {
  assert(point.targetCasKmh > firstKmh && point.targetCasKmh < lastKmh, `${metric} is at the sweep boundary`);
}

const comparisons = reference.points.map(([speedKmh, referenceSinkMps]) => {
  const point = polar[speedKmh - firstKmh];
  const referenceHorizontalMps = Math.sqrt((speedKmh / 3.6) ** 2 - referenceSinkMps ** 2);
  const referenceGlideRatio = referenceHorizontalMps / referenceSinkMps;
  return {
    speedKmh, referenceSinkMps, modelSinkMps: point.sinkMps, sinkDeltaMps: point.sinkMps - referenceSinkMps,
    referenceGlideRatio, modelGlideRatio: point.glideRatio, glideRatioDelta: point.glideRatio - referenceGlideRatio,
  };
});
console.log(JSON.stringify({
  model: {path: modelPath, sha256: sha256(model), wingSpanM, wingAreaM2, massKg},
  runtime: {
    node: process.version, sdkVersion, wasmSha256: sha256(readFileSync(wasmPath)),
    trimSolverSha256: sha256(readFileSync(new URL('../src/aircraft/arcus/arcus-s-trim.js', import.meta.url))),
  },
  test: {hz, altitudeFt, settleSeconds, measureSeconds, firstKmh, lastKmh, stepKmh: 1, flapSchedule},
  reference, minimumSink, bestGlide, comparisons, polar,
}, null, 2));
