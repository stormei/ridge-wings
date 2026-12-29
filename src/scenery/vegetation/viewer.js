import {loadBabylonSky} from '../../rendering/babylon/sky.js';
import {createFlightRenderer} from '../../rendering/babylon/renderer.js';
import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {linear,smoothstep} from '../airfield/ground.js';
import {InspectionFrame,inspectionRay} from '../../rendering/babylon/inspection.js';
import {createVegetation} from './vegetation.js';
import {loadWorldCover} from './worldcover.js';
import {loadSR16, decodeSR16} from './sr16.js';
import {SITE, CLASSES, SR16_CLASSES, createViewerTerrain, probeTerrain} from './viewer-terrain.js';
import {createViewerCamera} from './viewer-camera.js';
import {bjorliLandClassAt} from '../bjorli/bjorli-land-cover.js';
import {LESJASKOGSVATNET_WATER} from '../bjorli/bjorli-water-data.js';
import {createWaterBoundaryIndex} from '../water/water-boundary-index.js';
import {createWaterGpuTimer} from '../water/water-gpu-timer.js';

const byId = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const canvas = byId('forest');
const settings = {
  quality: ['low', 'medium', 'high', 'ultra'].includes(query.get('quality')) ? query.get('quality') : 'high',
  density: 1, height: 1, variation: 1, species: 'auto', shadows: 1, lodScale: 1,
  debug: false, onlyLod: -1, adaptive: false
};
const initial = {...settings, enabled: true, cover: false, source: 'esa', overlay: false, azimuth: 229, hour: 15};
const state = {...initial};
const treesVisible = () => state.enabled && (!state.cover || state.overlay);
const sunDirection = new Vector3();

async function lighting(renderer) {
  const sky=renderer.sky=await loadBabylonSky(renderer.scene);
  const {sun,fill}=renderer;
  function updateSun() {
    // Synthetic midsummer solar time. Azimuth stays independent for shadow tests.
    const rad = degrees=>degrees*Math.PI/180;
    const latitude = rad(SITE.lat), declination = rad(23.4), hourAngle = rad(15 * (state.hour - 12));
    const altitude = Math.asin(Math.sin(latitude) * Math.sin(declination)
      + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle));
    const azimuth = rad(state.azimuth);
    sunDirection.set(Math.sin(azimuth) * Math.cos(altitude), Math.sin(altitude), -Math.cos(azimuth) * Math.cos(altitude));
    const daylight = smoothstep(sunDirection.y, 0, .52);
    sun.direction.set(-sunDirection.x,-sunDirection.y,-sunDirection.z);
    sun.diffuse.copyFrom(Color3.Lerp(linear(0xffa561),linear(0xfff3da),daylight));
    sun.intensity = 1.45 + 1.3 * daylight;
    fill.intensity = .65 + 1.03 * daylight;
    sky.update({sunDirection,weather:{cover:0,highCover:0}});
    byId('elevation').textContent = 'Sun ' + Math.round(altitude*180/Math.PI) + '°';
  }
  updateSun();
  return {updateSun, sky};
}

function inventoryProbe(camera, terrain) {
  const marker = byId('probe');
  const pointer = new Vector2();
  const count = new Intl.NumberFormat('en');
  const events = new AbortController();
  function move(event) {
    if (marker.hidden) return;
    const centre = event.type === 'pointerleave';
    if (centre && event.pointerType === 'touch') return;
    pointer.set(centre ? 0 : 2 * event.clientX / innerWidth - 1, centre ? 0 : 1 - 2 * event.clientY / innerHeight);
    marker.style.left = (1 + pointer.x) * 50 + '%';
    marker.style.top = (1 - pointer.y) * 50 + '%';
  }
  for (const name of ['pointermove', 'pointerdown', 'pointerleave']) {
    canvas.addEventListener(name, move, {signal: events.signal});
  }
  let next = 0, last;
  function update(now) {
    if (marker.hidden || now < next || document.body.classList.contains('clean')) return;
    next = now + 80;
    const {direction} = inspectionRay(camera, pointer.x, pointer.y);
    const hit = probeTerrain(camera.position, direction, terrain.sampleHeight);
    const packed = hit && terrain.sr16(hit.x, hit.z);
    if (last === packed) return;
    last = packed;
    const {group, height, canopy, stems, harvest} = decodeSR16(packed || 0);
    byId('group').textContent = !hit ? 'Point at the terrain' : harvest ? 'Harvest detected' :
      group ? 'Dominant group · ' + SR16_CLASSES[group][0] : 'No forest estimate here';
    byId('mean').textContent = height == null ? '—' : height.toFixed(1) + ' m';
    byId('canopy').textContent = canopy == null ? '—' : Math.round(canopy) + '%';
    byId('stems').textContent = stems == null ? '—' : count.format(Math.round(stems));
  }
  return {update, dispose: () => events.abort()};
}

function controls(forest, terrain, light) {
  const hasInventory = terrain.sr16.tiles.length > 0;
  if (!hasInventory) {
    const option = byId('source').querySelector('[value=sr16]');
    option.disabled = true;
    option.textContent = 'NIBIO SR16 unavailable';
  }
  const coverClasses = CLASSES.filter(([code]) => terrain.classes.has(code)).map(([, name, , color]) => [name, color]);
  function apply(key, value) {
    state[key] = value;
    if (key === 'shadows') terrain.shadow.value = value;
    if (key === 'hour' || key === 'azimuth') light.updateSun();
    else if (key === 'cover' || key === 'enabled' || key === 'overlay' || key === 'source') {
      terrain.showCover(state.cover, state.source);
      byId('legend').hidden = !state.cover;
      const inventory = state.cover && state.source === 'sr16';
      byId('inventory').hidden = byId('probe').hidden = !inventory;
      byId('classes').innerHTML = (inventory ? SR16_CLASSES : coverClasses).map(([name, color]) =>
        `<span><i style="background:#${color.toString(16).padStart(6, '0')}"></i>${name}</span>`
      ).join('');
      forest.setEnabled(treesVisible());
    } else forest.setSettings({[key]: value});
  }
  const reset = [];
  for (const key of ['cover', 'debug']) {
    const button = byId(key);
    const show = () => button.setAttribute('aria-pressed', String(state[key]));
    button.onclick = () => { apply(key, !state[key]); show(); };
    reset.push(show);
  }
  for (const key of ['quality', 'species', 'onlyLod', 'adaptive', 'enabled', 'overlay', 'source']) {
    const field = byId(key), check = field.type === 'checkbox';
    const show = () => { field[check ? 'checked' : 'value'] = state[key]; };
    show();
    field.onchange = () => apply(key, check ? field.checked : key === 'onlyLod' ? Number(field.value) : field.value);
    reset.push(show);
  }
  const percent = v => Math.round(v * 100) + '%';
  const time = v => String(Math.floor(v)).padStart(2, '0') + ':' + String(Math.round(60 * (v % 1))).padStart(2, '0');
  function range(group, key, name, min, max, step, format = percent) {
    const row = document.createElement('div');
    row.className = 'range';
    row.innerHTML = `<label for="${key}">${name}<output for="${key}"></output></label><input id="${key}" type="range" min="${min}" max="${max}" step="${step}">`;
    byId(group + '-ranges').append(row);
    const field = byId(key), output = row.querySelector('output');
    const show = () => { field.value = state[key]; output.value = format(state[key]); };
    show();
    field.oninput = () => { apply(key, field.valueAsNumber); show(); };
    reset.push(show);
  }
  range('forest', 'density', 'Density', .1, 2, .05);
  range('forest', 'height', 'Tree height', .5, 1.6, .05);
  range('forest', 'variation', 'Colour variation', 0, 2, .05);
  range('light', 'hour', 'Solar time', 4, 20, .25, time);
  range('light', 'azimuth', 'Sun bearing', 0, 360, 1, value => value + '°');
  range('light', 'shadows', 'Shadow intensity', 0, 1.5, .05);
  range('lod', 'lodScale', 'LOD distances', .5, 2, .05);
  byId('reset').onclick = () => {
    Object.assign(state, initial);
    terrain.shadow.value = state.shadows;
    forest.setSettings({...settings});
    apply('cover', false);
    light.updateSun();
    for (const show of reset) show();
  };
  byId('adjust').onclick = () => {
    byId('tuning').hidden = !byId('tuning').hidden;
    byId('adjust').setAttribute('aria-expanded', String(!byId('tuning').hidden));
  };
  const toggleUI = () => document.body.classList.toggle('clean');
  byId('show').onclick = byId('hide').onclick = toggleUI;
  window.addEventListener('keydown', event => {
    if (event.code === 'KeyH' && !event.metaKey && !event.ctrlKey && !event.repeat) toggleUI();
    if (event.code === 'Escape' && !byId('tuning').hidden) byId('adjust').click();
  });
  if (query.get('ui') === '0') toggleUI();
  const cover = query.get('cover');
  if (cover === 'sr16' && hasInventory) byId('source').value = state.source = 'sr16';
  if (cover === '1' || cover === 'sr16') byId('cover').click();
  if (query.get('debug') === '1') byId('debug').click();
  if (query.get('trees') === '0') byId('enabled').click();
}

function telemetry(renderer, forest, rig) {
  const compact = new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1});
  const count = new Intl.NumberFormat('en');
  if (innerWidth <= 720 || innerHeight <= 540) byId('telemetry').open = false;
  const levels = ['#ff7e4b', '#5dec7e', '#50acff', '#e26ceb'];
  byId('levels').innerHTML = levels.map((color, i) =>
    `<span><i style="background:${color}"></i>LOD ${i}<b id="lod${i}">—</b></span>`
  ).join('');
  let start = 0, frames = 0;
  function set(id, text) {
    const element = byId(id);
    if (element.textContent !== text) element.textContent = text;
  }
  return (now, agl) => {
    if (!start) { start = now; return; }
    frames++;
    if (now - start < 400) return;
    const frame = (now - start) / frames, fps = 1000 / frame;
    const stats = forest.stats;
    const {calls, triangles} = renderer.info.render;
    const gpuMs = canvas.dataset.gpuMs ? Number(canvas.dataset.gpuMs) : null;
    const visible = treesVisible();
    byId('signal').style.background = fps < 30 ? '#f7b565' : 'var(--accent)';
    set('fps', fps.toFixed(1));
    set('frame', frame.toFixed(1) + ' ms');
    set('gpu', gpuMs === null ? 'GPU —' : 'GPU ' + gpuMs.toFixed(1) + ' ms');
    set('altitude', agl < 10 ? agl.toFixed(1) : count.format(Math.round(agl)));
    for (const key of ['submitted', 'visible', 'groundCover']) set(key, count.format(visible ? stats[key] : 0));
    set('tiles', count.format(stats.tiles));
    set('generated', count.format(stats.generated));
    set('triangles', compact.format(triangles));
    set('calls', count.format(calls));
    set('memory', (stats.bytes / 1048576).toFixed(1) + ' MiB');
    stats.lod.forEach((value, i) => set('lod' + i, count.format(visible ? value : 0)));
    set('queue', visible ? (stats.pending ? 'Streaming' : 'Ready')
      + ' · ' + stats.workMs.toFixed(2) + ' ms vegetation CPU' : 'Vegetation hidden');
    canvas.dataset.stats = JSON.stringify({
      ...stats, fps, frame, gpuMs, calls, triangles, agl, width: canvas.width, height: canvas.height,
      eye: rig.camera.position.asArray(), target: rig.controls.target.asArray(), fov: rig.camera.fov, state
    });
    frames = 0;
    start = now;
  };
}

async function start() {
  const renderer = await createFlightRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
  const scene = new InspectionFrame();
  const [worldCover, sr16] = await Promise.all([loadWorldCover(SITE), loadSR16(SITE)]);
  if (!worldCover.tiles.length) throw Error('Bjorli WorldCover tile unavailable');
  const terrain = await createViewerTerrain(scene, worldCover, sunDirection, sr16, renderer.materials.sceneryLoader);
  const rig = createViewerCamera(canvas, terrain.sampleHeight, query.get('view'));
  const {camera} = rig;
  const probe = inventoryProbe(camera, terrain);
  const light = await lighting(renderer);
  const forest = createVegetation({
    scene, renderer, camera, location: SITE, sampleHeight: terrain.sampleHeight,
    isWater: createWaterBoundaryIndex(LESJASKOGSVATNET_WATER), sampleLandClass: bjorliLandClassAt,
    worldCover, sr16, sunDirection, reliefMap: terrain.reliefMap, groundColour: terrain.groundColour, settings: {...settings}
  });
  const timer = createWaterGpuTimer(renderer, {
    metric: 'gpuMs', sampleEvery: 8, statusKey: 'gpuTiming', samplesKey: 'gpuSamples'
  });
  controls(forest, terrain, light);
  const report = telemetry(renderer, forest, rig);
  function resize() {
    const dpr = Number(query.get('dpr')) || Math.min(devicePixelRatio, 1.5);
    renderer.setPixelRatio(Clamp(dpr, .5, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    // Projected crown size and the horizontal frustum both depend on viewport.
    forest.setSettings({lodScale: state.lodScale});
  }
  resize();
  window.addEventListener('resize', resize);
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const agl = rig.update(Clamp((now - last) / 1000, 0, .08));
    probe.update(now);
    last = now;
    renderer.scene.fogDensity = 1.4 / (7850 + agl * .48);
    forest.update(camera.position);
    timer.begin();
    renderer.render(scene, camera);
    timer.end();
    report(now, agl);
  });
  byId('load').hidden = true;
  function dispose() {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', resize);
    rig.dispose();
    probe.dispose();
    terrain.dispose();
    forest.dispose();
    light.sky.dispose();
    timer.dispose();
    renderer.dispose();
  }
  window.addEventListener('pagehide', event => { if (!event.persisted) dispose(); });
  if (import.meta.hot) import.meta.hot.dispose(dispose);
}

start().catch(error => {
  console.error(error);
  byId('load').textContent = 'Could not load the forest. ' + error.message;
});
