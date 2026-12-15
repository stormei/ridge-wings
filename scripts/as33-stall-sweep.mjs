import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl, wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';

const modelPath = process.argv[2] ?? new URL('../public/jsbsim-data/aircraft/as33/as33.xml', import.meta.url);
const xml = readFileSync(modelPath, 'utf8');
const hz = 120;
const targetDeceleration = 2;
const decelerationTolerance = 0.3;
// AS 33 Es flight manual p. 5.4. The 400 kg IAS entries lack a
// detent-specific conversion to CAS at these speeds in Fig. 5.2-1.
const detents = [
  ['1', -1, 70], ['2', -0.75, 69], ['3', -0.5, 67], ['4', -0.25, 66],
  ['N', 0, 64], ['5', 1 / 3, 62], ['6', 2 / 3, 61], ['L', 1, 61],
];
const cases = process.argv.slice(3);
assert(cases.every(name => detents.some(([detent]) => detent === name)), 'Unknown AS 33 flap detent');
const results = [];
const limit = (value, min, max) => Math.max(min, Math.min(max, value));

for (const [detent, flap, manualIasKmh] of detents.filter(([name]) => !cases.length || cases.includes(name))) {
  const sim = await JSBSimSdk.create({moduleUrl: wasmModuleUrl, wasmUrl: fileURLToPath(wasmBinaryUrl), log: {console: false}});
  try {
    sim.writeDataFile('aircraft/as33/as33.xml', xml);
    sim.configurePaths({rootDir: '/runtime', aircraftPath: 'aircraft', enginePath: 'engine', systemsPath: 'systems'});
    sim.setDt(1 / hz);
    assert(sim.loadModel('as33'));
    const set = (property, value) => sim.setPropertyValue(property, value);
    const get = property => sim.getPropertyValue(property);
    const runIc = () => assert(sim.runIc());
    set('ic/h-sl-ft', 3000);
    set('ic/terrain-elevation-ft', 0);
    set('ic/lat-gc-deg', 62);
    set('ic/long-gc-deg', 8);
    set('ic/psi-true-deg', 0);
    set('atmosphere/wind-north-fps', 0);
    set('atmosphere/wind-east-fps', 0);
    set('atmosphere/wind-down-fps', 0);
    set('gear/gear-cmd-norm', 0);
    set('gear/gear-pos-norm', 0);
    set('fcs/speedbrake-cmd-norm', 0);
    set('fcs/flap-cmd-norm', flap);
    const initialKmh = 108;
    const trim = solveArcusTrim({set, get, runIc, speedKts: initialKmh / 1.852});
    assert(trim.converged, JSON.stringify({detent, trim}));
    const run = () => assert(sim.run());
    for (let step = 0; step < hz * 5; step++) run();
    assert(Math.abs(get('inertia/weight-lbs') * 0.45359237 - 400) < 0.05);
    const speed = () => get('velocities/vc-kts') * 1.852;
    const gravity = 9.80665;
    const weight = get('inertia/weight-lbs');
    const area = get('metrics/Sw-sqft');
    let targetCas = speed();
    let peak = null;
    let event = null;
    const samples = [];
    for (let step = 1; step <= hz * 50; step++) {
      const time = step / hz;
      const targetDecel = targetDeceleration * Math.min(1, time / 4);
      targetCas -= targetDecel / hz;
      // Along the flight path, acceleration is -D/m - g*sin(gamma).
      // Turn the CAS error into a flight-path target, then use lift and
      // elevator feedback to approach that target without forcing the state.
      const casKmh = speed();
      const tas = get('velocities/vt-fps') * 0.3048;
      const gamma = Math.asin(limit(-get('velocities/v-down-fps') * 0.3048 / tas, -1, 1));
      const desiredTasAccel = (0.45 * (targetCas - casKmh) - targetDecel) * tas / casKmh;
      const dragG = get('aero/force/as33-drag') / weight;
      const liftG = get('aero/force/as33-lift') / weight;
      const gammaTarget = Math.asin(limit(-desiredTasAccel / gravity - dragG, -0.3, 0.3));
      const liftTargetG = Math.cos(gamma) + 1.25 * (gammaTarget - gamma) * tas / gravity;
      const liftSlopeGPerDeg = 0.09 * get('aero/qbar-psf') * area / weight;
      const alpha = get('aero/alpha-deg');
      const alphaError = limit((liftTargetG - liftG) / liftSlopeGPerDeg, -6, 6);
      const pitchRate = get('velocities/q-rad_sec');
      const elevator = limit(trim.elevator - 0.052 * (alpha - trim.alphaDeg) - 0.13 * alphaError + 0.7 * pitchRate, -1, 1);
      set('fcs/elevator-cmd-norm', elevator);
      run();
      const sample = {
        time, casKmh: speed(), alpha: get('aero/alpha-deg'), cl: get('aero/as33-cl'),
        qDegSec: get('velocities/q-rad_sec') * 180 / Math.PI, bank: get('attitude/phi-rad') * 180 / Math.PI,
        targetCas, gammaDeg: gamma * 180 / Math.PI,
        flapDeg: get('fcs/flap-pos-deg'), elevator: get('fcs/elevator-pos-norm'),
        altitudeFt: get('position/h-sl-ft'),
      };
      assert(Object.values(sample).every(Number.isFinite));
      samples.push(sample);
      if (!peak || sample.cl > peak.cl) peak = sample;
      if (sample.elevator <= -0.9999) {
        event = {type: 'elevator-limit', sample};
        break;
      }
      if (sample.alpha > peak.alpha + 0.2 && peak.cl - sample.cl >= 0.025) {
        event = {type: 'lift-break', sample: peak};
        break;
      }
    }
    if (!event) event = {type: 'no-event', sample: peak};
    const point = event.sample;
    const pointIndex = Math.round(point.time * hz) - 1;
    const prior = samples[pointIndex - 2 * hz];
    const decelerationKmhPerSec = prior ? (prior.casKmh - point.casKmh) / 2 : null;
    const priorFour = samples[pointIndex - 4 * hz];
    const fourSecondDecelerationKmhPerSec = priorFour ? (priorFour.casKmh - point.casKmh) / 4 : null;
    const ratePass = [decelerationKmhPerSec, fourSecondDecelerationKmhPerSec].every(
      rate => rate !== null && Math.abs(rate - targetDeceleration) <= decelerationTolerance,
    );
    const speedAtBreak = point.casKmh;
    const breakAltitude = get('position/h-sl-ft');
    let recovery = null;
    if (event.type !== 'no-event') {
      set('fcs/elevator-cmd-norm', trim.elevator);
      for (let step = 1; step <= hz * 20; step++) {
        run();
        if (get('aero/alpha-deg') < 10 && speed() >= speedAtBreak + 10) {
          recovery = {seconds: step / hz, altitudeLossM: (breakAltitude - get('position/h-sl-ft')) * 0.3048};
          break;
        }
      }
    }
    const maneuverPass = event.type !== 'no-event' && ratePass && Math.abs(point.bank) < 0.5
      && recovery !== null && recovery.altitudeLossM <= 70;
    results.push({
      detent, manualIasKmh, event: event.type, ...point, peakLiftCasKmh: peak.casKmh,
      decelerationKmhPerSec, fourSecondDecelerationKmhPerSec, recovery, maneuverPass,
    });
  } finally {
    sim.destroy();
  }
}
console.log(JSON.stringify({
  modelSha256: createHash('sha256').update(xml).digest('hex'),
  targetDecelerationKmhPerSec: targetDeceleration,
  decelerationToleranceKmhPerSec: decelerationTolerance,
  results,
}, null, 2));
if (results.some(result => !result.maneuverPass)) process.exitCode = 1;
