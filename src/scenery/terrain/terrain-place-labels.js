import * as THREE from 'three';

// Settlement tiles derived from GeoNames, with local airfield towns retained.
const tiles = import.meta.glob('../../../scenery-place-data/*.json', {import: 'default'});
const maxRadius = 35000;

function makeFlag(name) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = '600 30px sans-serif';
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(name).width) + 36;
  canvas.height = 68;
  ctx.font = font;
  ctx.fillStyle = 'rgba(17, 35, 44, 0.9)';
  ctx.beginPath();
  ctx.roundRect(1, 1, canvas.width - 2, 46, 9);
  ctx.fill();
  ctx.fillStyle = '#e5f4f5';
  ctx.fillText(name, 18, 34);
  ctx.fillRect(canvas.width / 2 - 1.5, 47, 3, 17);
  ctx.beginPath();
  ctx.arc(canvas.width / 2, 64, 4, 0, 2 * Math.PI);
  ctx.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false, sizeAttenuation: false,
  }));
  sprite.name = name;
  sprite.center.set(0.5, 0);
  return sprite;
}

export function createTerrainPlaceLabels(scene, airport, groundHeight) {
  const group = new THREE.Group();
  group.name = 'Terrain place names';
  group.visible = false;
  scene.add(group);
  const longitudeScale = 111320 * Math.cos(airport.lat * Math.PI / 180);
  const activeTiles = new Map();
  const sprites = new Map();
  const projected = new THREE.Vector3();
  let nextUpdate = 0;

  function loadTile(key, load, now) {
    const tile = activeTiles.get(key) ?? {};
    if (tile.rows || tile.pending || now < tile.retryAt) return;
    activeTiles.set(key, tile);
    tile.pending = true;
    load().then(rows => {
      tile.rows = rows.map(([name, lat, lon, km]) => ({
        name, x: (lon - airport.lon) * longitudeScale, z: (airport.lat - lat) * 111320,
        radius: km * 1000,
      }));
    }).catch(() => { tile.retryAt = performance.now() + 5000; })
      .finally(() => { tile.pending = false; });
  }

  function release(entry, sprite) {
    group.remove(sprite);
    sprite.material.map.dispose();
    sprite.material.dispose();
    sprites.delete(entry);
  }

  return {
    update(enabled, now, camera, viewportHeight) {
      group.visible = enabled;
      if (!enabled) { nextUpdate = 0; return; }
      if (now < nextUpdate || viewportHeight <= 0) return;
      nextUpdate = now + 250;
      const lat = airport.lat - camera.position.z / 111320;
      const lon = airport.lon + camera.position.x / longitudeScale;
      const needed = new Set();
      const candidates = [];
      camera.updateWorldMatrix(true, false);
      for (let y = Math.floor((lat - maxRadius / 111320) / 2); y <= Math.floor((lat + maxRadius / 111320) / 2); y++) {
        for (let x = Math.floor((lon - maxRadius / longitudeScale) / 2); x <= Math.floor((lon + maxRadius / longitudeScale) / 2); x++) {
          const key = `../../../scenery-place-data/${y}_${x}.json`;
          if (!tiles[key]) continue;
          needed.add(key);
          loadTile(key, tiles[key], now);
          for (const entry of activeTiles.get(key).rows ?? []) {
            const distance = Math.hypot(camera.position.x - entry.x, camera.position.z - entry.z);
            if (distance >= entry.radius) continue;
            const height = groundHeight(entry.x, entry.z) + 10;
            projected.set(entry.x, height, entry.z).project(camera);
            if (Math.abs(projected.x) > 1.1 || Math.abs(projected.y) > 1.1 || Math.abs(projected.z) > 1) continue;
            candidates.push({entry, height, fraction: distance / entry.radius});
          }
        }
      }
      for (const key of activeTiles.keys()) if (!needed.has(key)) activeTiles.delete(key);
      candidates.sort((a, b) => a.fraction - b.fraction);
      const visible = candidates.slice(0, 24);
      const selected = new Set(visible.map(item => item.entry));
      for (const [entry, sprite] of sprites) if (!selected.has(entry)) release(entry, sprite);
      const pixelScale = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2) / viewportHeight;
      for (const {entry, height, fraction} of visible) {
        let sprite = sprites.get(entry);
        if (!sprite) {
          sprite = makeFlag(entry.name);
          sprites.set(entry, sprite);
          group.add(sprite);
        }
        sprite.position.set(entry.x, height, entry.z);
        const canvas = sprite.material.map.image;
        sprite.scale.set(canvas.width * pixelScale, canvas.height * pixelScale, 1);
        sprite.material.opacity = Math.min(1, (1 - fraction) * 5);
      }
    },
    dispose() {
      scene.remove(group);
      for (const [entry, sprite] of sprites) release(entry, sprite);
      activeTiles.clear();
    },
  };
}
