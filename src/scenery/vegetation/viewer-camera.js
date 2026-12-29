import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {InspectionOrbit,InspectionCamera} from '../../rendering/babylon/inspection.js';
import {BJORLI_RUNWAY} from '../bjorli/bjorli-airfield-layout.js';
import {EXTENT} from './viewer-terrain.js';

export const ALTITUDES = [100, 300, 500, 1000, 2000, 5000];
const {centerX, centerZ, headingDeg} = BJORLI_RUNWAY;
const yaw = headingDeg * Math.PI / 180;
// Eye and target use [east, south, height above terrain] in metres. Approach
// and woodland match the corresponding flight inspection views at 55° FOV.
export const VIEWS = {
  ground: [[-132, -74, 2], [96, 60, 4]],
  approach: [[centerX - 650 * Math.sin(yaw), centerZ + 650 * Math.cos(yaw), 65], [centerX, centerZ, .2]],
  edge: [[-398, 390, 2.5], [-490, 352, 6]],
  interior: [[-617, 671, 1.85], [-638, 654, 3.5]],
  overhead: [[-185, 311, 720], [-185, 311, 0]],
  ridge: [[-1700, 2120, 90], [-370, 1600, 60]],
  woodland: [[-150, 355, 125], [-680, 805, 9]],
  // Actual inventory cells. Keep the local mix and all planting masks.
  spruce: [[1018, -868, 32], [1075, -892, 0]],
  pine: [[-1150, 164, 39], [-1067, 116, 0]],
  broadleaf: [[311, -955, 39], [214, -934, 0]],
  harvest: [[510, 1552, 152], [697, 1439, 0]],
  100: [[-355, 845, 100], [-602, 694, 10]],
  300: [[-720, 713, 300], [-210, 232, 12]],
  500: [[-530, 1250, 500], [-250, 270, 10]],
  1000: [[-813, 1560, 1000], [-395, 300, 10]],
  2000: [[-1150, 1910, 2000], [0, 60, 12]],
  5000: [[-620, 1410, 5000], [20, 280, 6]]
};

// A continuous inspection circuit over the forest south-west of the runway.
// Average the height along the track so the camera doesn't trace every bump.
export const CIRCUIT_SECONDS = 54;
export function forestCircuit(seconds, sampleHeight, eye, target) {
  const angle = 1.05 + seconds * 2 * Math.PI / CIRCUIT_SECONDS;
  const east = a => -570 + 405 * Math.cos(a);
  const south = a => 654 + 263 * Math.sin(a);
  let ground = 0;
  for (let i = -4; i <= 4; i++) {
    ground += sampleHeight(east(angle + i * .05), south(angle + i * .05)) / 9;
  }
  const altitude = 86 + 34 * Math.sin(2 * angle - .6);
  eye.set(east(angle), ground + altitude, south(angle));
  const look = angle + .31;
  target.set(eye.x - 340 * Math.sin(look), eye.y - altitude * .76, eye.z + 220 * Math.cos(look));
}

export function createViewerCamera(canvas, sampleHeight, initial) {
  const camera = new InspectionCamera(55, 1, .12, 30000);
  const controls = new InspectionOrbit(camera, canvas);
  controls.maxDistance = 12000;
  controls.minDistance = .35;
  const keys = new Set(), movement = new Vector3(), right = new Vector3(), forward = new Vector3();
  const select = document.querySelector('#view');
  const buttons = ALTITUDES.map(height => {
    const button = document.createElement('button');
    button.textContent = height + ' m';
    button.onclick = () => jump(String(height));
    document.querySelector('#heights').append(button);
    return button;
  });
  function indicate(name) {
    const isAltitude = ALTITUDES.includes(Number(name));
    select.value = isAltitude ? 'altitude' : name;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', ALTITUDES[i] === Number(name)));
    canvas.dataset.view = name;
  }
  let elapsed = 0;
  function jump(name) {
    if (name === 'flyby') {
      elapsed = 0;
      forestCircuit(elapsed, sampleHeight, camera.position, controls.target);
    } else {
      const [[x, z, h], [tx, tz, th]] = VIEWS[name];
      camera.position.set(x, sampleHeight(x, z) + h, z);
      controls.target.set(tx, sampleHeight(tx, tz) + th, tz);
    }
    controls.update();
    indicate(name);
    canvas.focus({preventScroll: true});
  }
  select.onchange = () => jump(select.value);
  controls.addEventListener('start', () => {
    canvas.focus({preventScroll: true});
    indicate('free');
  });
  const events = new AbortController();
  const opt = {signal: events.signal};
  window.addEventListener('keydown', event => {
    if (event.target.matches('input, select') || event.ctrlKey || event.altKey || event.metaKey) return;
    if (/^Key[WASDQE]$|^Shift|^Arrow/.test(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
  }, opt);
  window.addEventListener('keyup', event => keys.delete(event.code), opt);
  window.addEventListener('blur', () => keys.clear(), opt);
  const axis = (positive, negative) => Number(keys.has(positive)) - Number(keys.has(negative));
  jump(initial === 'flyby' || Object.hasOwn(VIEWS, initial) ? initial : '300');

  function update(dt) {
    const eye = camera.position;
    if (canvas.dataset.view === 'flyby' && !keys.size) {
      elapsed = (elapsed + dt) % CIRCUIT_SECONDS;
      forestCircuit(elapsed, sampleHeight, eye, controls.target);
    } else if (keys.size) {
      if (canvas.dataset.view !== 'free') indicate('free');
      const altitude = Math.max(0, eye.y - sampleHeight(eye.x, eye.z));
      const speed = Math.min(700, 7 + .52 * altitude) * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5 : 1);
      camera.getWorldDirection(forward);
      Vector3.CrossToRef(forward, camera.up, right).normalize();
      const yaw = axis('ArrowLeft', 'ArrowRight') * dt;
      const pitch = axis('ArrowUp', 'ArrowDown') * dt;
      if (yaw || pitch) {
        const dist = controls.getDistance();
        const theta = Math.atan2(forward.x, forward.z) + yaw;
        const phi = Clamp(Math.acos(Clamp(forward.y,-1,1)) - pitch, .005, Math.PI - .005);
        forward.set(Math.sin(phi)*Math.sin(theta), Math.cos(phi), Math.sin(phi)*Math.cos(theta));
        forward.scaleAndAddToRef(dist, controls.target.copyFrom(eye));
      }
      forward.scaleToRef(axis('KeyW', 'KeyS'),movement);
      right.scaleAndAddToRef(axis('KeyD', 'KeyA'),movement);
      movement.y += axis('KeyE', 'KeyQ');
      movement.normalize().scaleInPlace(dt * speed);
      eye.addInPlace(movement);
      controls.target.addInPlace(movement);
    }
    const edge = EXTENT - 10;
    eye.x = Clamp(eye.x, -edge, edge);
    eye.z = Clamp(eye.z, -edge, edge);
    const ground = sampleHeight(eye.x, eye.z);
    eye.y = Clamp(eye.y, ground + .65, 10000);
    controls.update();
    const agl = eye.y - ground;
    const near = Clamp(agl / 100, .12, 5);
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    return agl;
  }
  return {camera, controls, update, dispose() { events.abort(); controls.dispose(); }};
}
