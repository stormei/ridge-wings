import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {EUROFOX} from '../src/aircraft/powered/eurofox2k-aircraft.js';

async function trimmedFlight(speed, exercise) {
  const fdm = await JSBSimSdk.create({moduleUrl:wasmModuleUrl, wasmUrl:fileURLToPath(wasmBinaryUrl), log:{console:false}});
  const dir = 'aircraft/' + EUROFOX.fdmModel;
  const set = (key, value) => fdm.setPropertyValue(key, value);
  const get = key => fdm.getPropertyValue(key);
  const run = seconds => {
    for (let tick = 0; tick < seconds * 120; tick++) assert.ok(fdm.run());
  };
  try {
    for (const name of EUROFOX.fdmFiles) {
      const xml = new URL('../public/jsbsim-data/' + dir + '/' + name, import.meta.url);
      fdm.writeDataFile(dir + '/' + name, readFileSync(xml, 'utf8'));
    }
    fdm.configurePaths({rootDir:'/runtime', aircraftPath:'aircraft', enginePath:EUROFOX.enginePath, systemsPath:'systems'});
    fdm.setDt(1 / 120);
    assert.ok(fdm.loadModel(EUROFOX.fdmModel));
    set('ic/h-sl-ft', 3000);
    set('ic/vc-kts', speed);
    set('ic/alpha-deg', EUROFOX.initialAlphaDeg);
    set('ic/gamma-deg', 0);
    fdm.runIc();
    set('fcs/mixture-cmd-norm', 1);
    set('fcs/throttle-cmd-norm', EUROFOX.initialPower);
    set('propulsion/set-running', -1);
    fdm.doTrim(1);
    for (const [control, trim] of [['aileron','roll'], ['rudder','yaw']]) {
      set('fcs/' + trim + '-trim-cmd-norm', get('fcs/' + control + '-cmd-norm'));
      set('fcs/' + control + '-cmd-norm', 0);
    }
    run(10);
    assert.ok(Math.abs(get('velocities/vc-kts') - speed) < .5);
    assert.ok(Math.abs(get('position/h-sl-ft') - 3000) < 2);
    assert.ok(Math.abs(get('attitude/phi-deg')) < 1);
    const rpm = get('propulsion/engine/engine-rpm');
    assert.ok(rpm > 2500 && rpm < 5800);
    assert.ok(Math.abs(rpm / get('propulsion/engine/propeller-rpm') - 2.43) < .01);
    exercise?.({set, get, run});
  } finally {
    fdm.destroy();
  }
}

for (const speed of [50, 95]) {
  test('Eurofox holds level flight at ' + speed + ' KIAS', () => trimmedFlight(speed));
}

// Regression bands for gameplay handling, in body-axis degrees per second.
for (const [axis, rate, low, high] of [
  ['aileron', 'p', 7, 12], ['elevator', 'q', -5, -2.5], ['rudder', 'r', -10, -6]
]) {
  test('Eurofox 20% ' + axis + ' step at 75 KIAS', () => trimmedFlight(75, ({set, get, run}) => {
    const command = 'fcs/' + axis + '-cmd-norm';
    set(command, get(command) + .2);
    run(.5);
    const degreesPerSecond = get('velocities/' + rate + '-rad_sec') * 180 / Math.PI;
    assert.ok(degreesPerSecond >= low && degreesPerSecond <= high, String(degreesPerSecond));
  }));
}
