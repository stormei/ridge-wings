// Serial, bounded, offline queries. Keep individual extracts outside public/.
import {mkdir, writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {CELL_M, SIDE, EXCLUSION_SITES} from '../src/scenery/vegetation/osm-exclusion.js';

const directory = new URL('../tmp/vegetation-osm/', import.meta.url);
const ids = process.argv.slice(2);
async function request(endpoint, query) {
  for (let i = 0; ; i++) {
    const response = await fetch(endpoint, {
      method: 'POST', body: new URLSearchParams({data: query}), signal: AbortSignal.timeout(65000),
      headers: {'User-Agent': 'RidgeWings/1.0 (offline vegetation masks, https://ridgewings.com)'},
    });
    const raw = await response.text();
    if (response.ok && raw.trim().startsWith('{')) return JSON.parse(raw);
    if (i === 3 || response.status === 400) throw Error('HTTP ' + response.status + ' ' + raw.slice(-1000));
    await delay(3000 * 2 ** i);
  }
}
await mkdir(directory, {recursive: true});
for (const id of ids.length ? ids : Object.keys(EXCLUSION_SITES)) {
  const [lat, lon] = EXCLUSION_SITES[id];
  const endpoint = 'https://ovp.dresel.systems/' + (id === 'NZOA' ? 'api-oc' : 'api') + '/interpreter';
  const dy = (SIDE * CELL_M / 2 + 120) / 111320;
  const dx = dy / Math.cos(lat * Math.PI / 180);
  const bbox = [lat - dy, lon - dx, lat + dy, lon + dx].map(v => v.toFixed(7)).join(',');
  const query = `[out:json][timeout:40][maxsize:134217728][bbox:${bbox}];
(
  way[highway][!"tunnel"];
  way[railway~"^(rail|light_rail|tram)$"][!"tunnel"];
  way[waterway~"^(river|stream|canal|ditch|drain)$"];
  wr[building];
  wr[aeroway~"^(runway|taxiway|apron|helipad|hangar|terminal|parking_position|taxilane)$"];
  wr[landuse~"^(farmland|meadow|farmyard|orchard|vineyard|plant_nursery|greenhouse_horticulture|industrial|commercial|retail|quarry|landfill|basin|reservoir|construction|allotments)$"];
  wr[natural~"^(water|bare_rock|scree|sand|beach|glacier|shingle)$"];
  wr[waterway=riverbank];
);
out geom;`;
  const data = await request(endpoint, query);
  if (data.remark || !data.elements.length) throw Error(id + ' ' + (data.remark || 'empty extract'));
  await writeFile(new URL(id + '.json', directory), JSON.stringify({endpoint, query, ...data}));
  console.log(id, data.elements.length, 'ways and relations');
  await delay(2000);
}
