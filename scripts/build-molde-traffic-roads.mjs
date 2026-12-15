import fs from 'node:fs';
const input=JSON.parse(fs.readFileSync(new URL('../source-data/coastline/molde-roads.json',import.meta.url),'utf8'));
const roads=input.filter(r=>['trunk','primary','secondary','tertiary'].includes(r.tags.highway)&&!r.tags.tunnel&&!r.tags.bridge&&r.tags.access!=='private').map(r=>({id:r.id,oneway:r.tags.oneway==='yes'||r.tags.junction==='roundabout',reverse:r.tags.oneway==='-1',speed:Math.min(80,Number.parseInt(r.tags.maxspeed)||40),points:r.geometry.map(p=>[p.lon,p.lat])}));
fs.writeFileSync(new URL('../public/scenery/molde/traffic-roads.json',import.meta.url),JSON.stringify({source:'© OpenStreetMap contributors · ODbL',roads}));
console.log(`${roads.length} mapped roads exported`);
