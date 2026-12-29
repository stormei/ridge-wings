import {BuildingBatch,paint} from '../buildings.js';
import blocks from './overland-blocks.json' with {type:'json'};

const materials = blocks.palette.map(hex => paint(hex));

// The source mesh uses local east, north and up in metres.
export function overlandGeometry(id, site, height, batch) {
  const model = blocks.models[id];
  if (!model) return null;
  const east = (model.lon - site.lon) * 111320 * Math.cos(site.lat * Math.PI / 180);
  const south = (site.lat - model.lat) * 111320;
  const positions = [], colours = [];
  for (const [material, ...polygon] of model.faces) {
    for (let i = 1; i + 1 < polygon.length; i++) {
      for (const index of [polygon[0], polygon[i], polygon[i + 1]]) {
        const [x, y, z] = model.vertices[index];
        positions.push(east + x, height + z, south - y);
        materials[material].toArray(colours, colours.length);
      }
    }
  }
  const streams = (batch ?? new BuildingBatch()).appendModel(positions, colours);
  return batch ?? streams.finish();
}
