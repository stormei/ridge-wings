import fs from 'node:fs';

const [, , inputPath, outputPath = 'src/scenery/bjorli/bjorli-vegetation-exclusions.js', landCoverPath,
  originLatArg='62.235',originLonArg='8.245278',exportName='BJORLI_VEGETATION_EXCLUSIONS',
  northArg='62.285',westArg='8.12',southArg='62.185',eastArg='8.37',locationLabel='Bjorli'] = process.argv;
if (!inputPath) throw new Error('Usage: node scripts/generate-bjorli-exclusions.mjs input.json [output.js]');

const origin = { lat: Number(originLatArg), lon: Number(originLonArg) };
const cosLat = Math.cos(origin.lat * Math.PI / 180);
const data = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
const landUses = new Set(['farmland', 'farmyard', 'meadow', 'orchard', 'vineyard', 'plant_nursery', 'residential', 'commercial', 'industrial', 'retail', 'construction', 'brownfield', 'landfill', 'quarry', 'allotments', 'cemetery']);
const polygons = [], buildings = [], segments = [], structures = [], roads = [];
const landCover = {forest:[],scrub:[],heath:[],grass:[],wetland:[],agriculture:[],urban:[]};

const point = node => [
  Math.round((node.lon - origin.lon) * 111320 * cosLat * 10) / 10,
  Math.round((origin.lat - node.lat) * 111320 * 10) / 10
];
const distanceToLine = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  if (!dx && !dz) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dz * t));
};
function simplify(points, tolerance) {
  if (points.length <= 3) return points;
  let maxDistance = 0, index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const distance = distanceToLine(points[i], points[0], points.at(-1));
    if (distance > maxDistance) { maxDistance = distance; index = i; }
  }
  if (maxDistance <= tolerance) return [points[0], points.at(-1)];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}
const samePoint = (a, b) => a.lat === b.lat && a.lon === b.lon;
function joinRings(parts) {
  const pending = parts.map(part => [...part]), rings = [];
  while (pending.length) {
    const ring = pending.pop();
    let changed = true;
    while (changed && !samePoint(ring[0], ring.at(-1))) {
      changed = false;
      for (let i = 0; i < pending.length; i++) {
        const part = pending[i];
        if (samePoint(ring.at(-1), part[0])) ring.push(...part.slice(1));
        else if (samePoint(ring.at(-1), part.at(-1))) ring.push(...part.reverse().slice(1));
        else if (samePoint(ring[0], part.at(-1))) ring.unshift(...part.slice(0, -1));
        else if (samePoint(ring[0], part[0])) ring.unshift(...part.reverse().slice(0, -1));
        else continue;
        pending.splice(i, 1); changed = true; break;
      }
    }
    if (ring.length >= 4 && samePoint(ring[0], ring.at(-1))) rings.push(ring);
  }
  return rings;
}
function addPolygon(geometry) {
  if (!geometry || geometry.length < 4 || !samePoint(geometry[0], geometry.at(-1))) return;
  const local = simplify(geometry.map(point), 2.5);
  if (local.length >= 4) polygons.push(local);
}
function roadBuffer(highway) {
  if (['trunk', 'primary'].includes(highway)) return 18;
  if (['secondary', 'tertiary', 'unclassified'].includes(highway)) return 11;
  if (['residential', 'service'].includes(highway)) return 8;
  if (['track', 'cycleway'].includes(highway)) return 4.5;
  return 3;
}
function roadWidth(tags){if(tags.aeroway==='runway')return 18;if(tags.aeroway==='taxiway')return 6;const value=tags.highway;if(['trunk','primary'].includes(value))return 11;if(['secondary','tertiary'].includes(value))return 7;if(['residential','unclassified'].includes(value))return 5;if(value==='service')return 3.5;if(['track','cycleway'].includes(value))return 2.4;if(['path','footway'].includes(value))return 1.1;return 0}

for (const element of data.elements) {
  const tags = element.tags || {};
  if (element.type === 'relation' && landUses.has(tags.landuse)) {
    const outer = element.members?.filter(member => member.role === 'outer' && member.geometry).map(member => member.geometry) || [];
    for (const ring of joinRings(outer)) addPolygon(ring);
    continue;
  }
  if (element.type !== 'way' || !element.geometry) continue;
  if (landUses.has(tags.landuse)) addPolygon(element.geometry);
  if (tags.building) {
    const local = element.geometry.map(point), xs = local.map(p => p[0]), zs = local.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    buildings.push([Math.round((minX + maxX) * 5) / 10, Math.round((minZ + maxZ) * 5) / 10, Math.round((Math.hypot(maxX - minX, maxZ - minZ) * .5 + 7) * 10) / 10]);
    const first=local[0],second=local[1]||[first[0]+1,first[1]],angle=Math.atan2(second[1]-first[1],second[0]-first[0]),c=Math.cos(angle),s=Math.sin(angle),projected=local.map(([x,z])=>[x*c+z*s,-x*s+z*c]),us=projected.map(p=>p[0]),vs=projected.map(p=>p[1]),width=Math.max(3,Math.max(...us)-Math.min(...us)),depth=Math.max(3,Math.max(...vs)-Math.min(...vs));
    const levels=Number.parseFloat(tags['building:levels']),taggedHeight=Number.parseFloat(tags.height),height=Number.isFinite(taggedHeight)?taggedHeight:Number.isFinite(levels)?levels*2.8:tags.building==='shed'?3.2:tags.building==='barn'||tags.building==='farm_auxiliary'?5.5:tags.building==='cabin'?4.2:6.5;
    structures.push([buildings.at(-1)[0],buildings.at(-1)[1],Math.round(width*10)/10,Math.round(depth*10)/10,Math.round(angle*1000)/1000,Math.round(height*10)/10]);
  }
  const buffer = tags.aeroway === 'runway' ? 32 : tags.aeroway ? 14 : tags.highway ? roadBuffer(tags.highway) : 0;
  if (buffer) {
    const local = simplify(element.geometry.map(point), 2.5);
    const width=roadWidth(tags);for (let i = 1; i < local.length; i++){segments.push([...local[i - 1], ...local[i], buffer]);if(width)roads.push([...local[i-1],...local[i],width,tags.highway==='track'||tags.highway==='path'||tags.highway==='footway'?1:0])}
  }
}

if(landCoverPath){
 const coverData=JSON.parse(fs.readFileSync(landCoverPath,'utf8'));
 const category=tags=>{if(tags.natural==='wood'||tags.landuse==='forest'||tags.landcover==='trees')return'forest';if(tags.natural==='scrub')return'scrub';if(tags.natural==='heath')return'heath';if(tags.natural==='wetland')return'wetland';if(tags.natural==='grassland'||tags.landuse==='grass')return'grass';if(['farmland','farmyard','meadow','orchard','vineyard','plant_nursery'].includes(tags.landuse))return'agriculture';if(['residential','commercial','industrial','retail','construction','brownfield','landfill','quarry'].includes(tags.landuse)||['bare_rock','scree','shingle','sand','beach'].includes(tags.natural))return'urban';return null};
 for(const element of coverData.elements){const kind=category(element.tags||{});if(!kind)continue;const rings=element.type==='relation'?joinRings(element.members?.filter(member=>member.role==='outer'&&member.geometry).map(member=>member.geometry)||[]):element.geometry?[element.geometry]:[];for(const ring of rings){if(ring.length<4||!samePoint(ring[0],ring.at(-1)))continue;const local=simplify(ring.map(point),3.5);if(local.length>=4)landCover[kind].push(local)}}
}

const unique = list => [...new Map(list.map(value => [JSON.stringify(value), value])).values()];
const coverage = [point({ lat: Number(northArg), lon: Number(westArg) }), point({ lat: Number(southArg), lon: Number(eastArg) })];
const result = `// Generated from OpenStreetMap data (ODbL) around ${locationLabel}.\n// Land cover, buildings, roads, paths and aeroways support scenery and vegetation exclusion.\nexport const ${exportName}=${JSON.stringify({ coverage: [coverage[0][0], coverage[0][1], coverage[1][0], coverage[1][1]], polygons: unique(polygons), buildings: unique(buildings), segments: unique(segments), structures:unique(structures), roads:unique(roads), landCover:Object.fromEntries(Object.entries(landCover).map(([key,value])=>[key,unique(value)])) })};\n`;
fs.writeFileSync(outputPath, result);
console.log(`Wrote ${outputPath}: ${polygons.length} polygons, ${buildings.length} buildings, ${segments.length} buffered segments`);
