"""Convert the bounded OSM Schänis extract into compact local building footprints."""

import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'source-data/schanis-osm.xml'
OUTPUT = ROOT / 'public/scenery/schanis/buildings.json'
LAT, LON = 47.1717, 9.03944
EAST_METRES = 111320 * math.cos(math.radians(LAT))


def signed_area(ring):
    return sum(a[0] * b[1] - b[0] * a[1]
               for a, b in zip(ring, ring[1:] + ring[:1])) * .5


def height(tags, kind, area):
    if 'height' in tags:
        try:
            value = float(tags['height'].replace('m', '').strip())
            if 2 <= value <= 75:
                return round(value, 1)
        except ValueError:
            pass
    if 'building:levels' in tags:
        try:
            return min(32, max(3, round(float(tags['building:levels']) * 3.15 + 1, 1)))
        except ValueError:
            pass
    if kind in ('garage', 'garages', 'shed', 'carport', 'farm_auxiliary'):
        return 3.5
    if kind in ('hangar', 'warehouse', 'industrial', 'commercial') or area > 1000:
        return 8.5
    if kind in ('church', 'public', 'school'):
        return 13
    return 9 if area > 170 else 7


tree = ET.parse(SOURCE).getroot()
nodes = {node.get('id'): (float(node.get('lat')), float(node.get('lon')))
         for node in tree.findall('node')}
buildings = []
for way in tree.findall('way'):
    tags = {tag.get('k'): tag.get('v') for tag in way.findall('tag')}
    kind = tags.get('building')
    if not kind or kind in ('no', 'roof', 'greenhouse', 'construction'):
        continue
    refs = [nd.get('ref') for nd in way.findall('nd')]
    if len(refs) < 4 or refs[0] != refs[-1] or any(ref not in nodes for ref in refs):
        continue
    ring = [[round((nodes[ref][1] - LON) * EAST_METRES, 2),
             round((LAT - nodes[ref][0]) * 111320, 2)] for ref in refs[:-1]]
    if len(ring) < 3:
        continue
    area = abs(signed_area(ring))
    if area < 12 or area > 30000:
        continue
    x = sum(point[0] for point in ring) / len(ring)
    z = sum(point[1] for point in ring) / len(ring)
    if math.hypot(x, z) > 4400:
        continue
    buildings.append([int(way.get('id')), kind, height(tags, kind, area), ring])

OUTPUT.parent.mkdir(parents=True, exist_ok=True)
OUTPUT.write_text(json.dumps({
    'source': 'OpenStreetMap contributors, ODbL 1.0; Schänis bbox 47.158,9.015,47.190,9.065',
    'origin': [LAT, LON],
    'buildings': buildings,
}, separators=(',', ':')) + '\n')
print(f'{len(buildings)} Schänis building footprints -> {OUTPUT.relative_to(ROOT)}')
