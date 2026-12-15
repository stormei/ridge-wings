// node scripts/import-rivers.mjs schanis /path/to/overpass.json
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {importRiverWays} from '../src/scenery/water/river-water.js';
const origins={schanis:{lat:47.1717,lon:9.03944},bjorli:{lat:62.235,lon:8.245278}};
const [site,input]=process.argv.slice(2);if(!origins[site]||!input)throw Error('Usage: node scripts/import-rivers.mjs schanis|bjorli input.json');
const raw=JSON.parse(readFileSync(input,'utf8'));
// Also accept a direct OSM map response with separate nodes and ways.
const nodes=new Map(raw.elements.filter(e=>e.type==='node').map(e=>[e.id,e]));
for(const way of raw.elements)if(way.type==='way'&&!way.geometry&&way.nodes)way.geometry=way.nodes.map(id=>nodes.get(id)).filter(Boolean);
const rivers=importRiverWays(raw,origins[site]);if(!rivers.length)throw Error('No mapped river ways found; output not written');
const folder=fileURLToPath(new URL('../river-data/',import.meta.url));mkdirSync(folder,{recursive:true});
writeFileSync(`${folder}${site}.json`,JSON.stringify({source:'© OpenStreetMap contributors, ODbL 1.0',origin:origins[site],rivers}));
console.log(`Imported ${rivers.length} river ways for ${site}`);
