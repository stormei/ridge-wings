import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {GroundPart,attachGround,groundStyle,plane,paintMap} from '../airfield/ground.js';

// Settlement tiles derived from GeoNames, with local airfield towns retained.
const maxRadius = 35000;

// A one-metre plane with its pin at the lower centre. Read the camera at
// submission time so banking between label-selection ticks stays smooth.
class PlaceFlag extends GroundPart {
  constructor(name, camera, canvas) {
    super(plane(1, 1, 1, p => {
      for (let i = 1; i < p.length; i += 3) p[i] += .5;
    }), groundStyle({map: paintMap(canvas, 1), transparent: true, depthWrite: false, unlit: true}));
    this.name = name;
    this.camera = camera;
  }

  updateWorld(parent) {
    const p = this.position;
    const view = this.camera.matrixWorldInverse.elements;
    const depth = -(view[2]*p.x + view[6]*p.y + view[10]*p.z + view[14]);
    const basis = this.camera.matrixWorld.elements;
    const w = this.scale.x * depth, h = this.scale.y * depth;
    Matrix.FromValuesToRef(
      basis[0]*w,basis[1]*w,basis[2]*w,0,
      basis[4]*h,basis[5]*h,basis[6]*h,0,
      basis[8],basis[9],basis[10],0,
      p.x,p.y,p.z,1,this.local
    );
    this.local.multiplyToRef(parent,this.world);
  }
}

function makeFlag(name,camera) {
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
  return new PlaceFlag(name,camera,canvas);
}

export function createTerrainPlaceLabels(scene, airport, groundHeight,
  tiles = import.meta.glob('../../../scenery-place-data/*.json', {import: 'default'})) {
  const group = attachGround(scene,new GroundPart());
  group.name = 'Terrain place names';
  group.visible = false;
  const longitudeScale = 111320 * Math.cos(airport.lat * Math.PI / 180);
  const activeTiles = new Map();
  const sprites = new Map();
  const projected = new Vector3(),view = Matrix.Identity(),projection = Matrix.Identity(),clip = Matrix.Identity();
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
    sprite.dispose();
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
      Matrix.FromArrayToRef(camera.matrixWorldInverse.elements,0,view);
      Matrix.FromArrayToRef(camera.projectionMatrix.elements,0,projection);
      view.multiplyToRef(projection,clip);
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
            Vector3.TransformCoordinatesFromFloatsToRef(entry.x,height,entry.z,clip,projected);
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
      const pixelScale = Math.tan(camera.getEffectiveFOV() * Math.PI / 360) / viewportHeight;
      for (const {entry, height, fraction} of visible) {
        let sprite = sprites.get(entry);
        if (!sprite) {
          sprite = makeFlag(entry.name,camera);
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
      group.removeFromParent();
      for (const [entry, sprite] of sprites) release(entry, sprite);
      activeTiles.clear();
    },
  };
}
