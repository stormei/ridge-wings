"""Read-only scenery audit of the downloaded OSM extract (requires osmium).
Writes an inventory, not game assets; geometry remains in the original extract.
"""
import collections
import json
import sys
import tempfile
from pathlib import Path
import osmium

# Molde waterfront, airport, and surrounding fjord crossings.
BOUNDS = (7.0, 62.65, 7.65, 62.85)
COUNTS = collections.Counter()
BUILDING_TYPES = collections.Counter()
NAMED = []
BRIDGES = []

def inside(lon, lat):
    w, s, e, n = BOUNDS
    return w <= lon <= e and s <= lat <= n

def record(kind, ident, tags, lon, lat, closed=None):
    if not inside(lon, lat):
        return
    item = dict(type=kind, id=ident, lon=round(lon, 6), lat=round(lat, 6), tags=tags)
    if tags.get('building') not in (None, 'no'):
        COUNTS['building_' + kind] += 1
        BUILDING_TYPES[tags['building']] += 1
        if kind == 'way':
            COUNTS['closed_building_ways'] += int(bool(closed))
            for key in ('height', 'building:levels', 'roof:shape', 'roof:height', 'building:material', 'building:colour'):
                COUNTS['building_ways_with_' + key] += int(key in tags)
    if tags.get('bridge') not in (None, 'no'):
        COUNTS['bridge_' + kind] += 1
        BRIDGES.append(item)
    if tags.get('name') and any(k in tags for k in ('building', 'tourism', 'amenity', 'leisure', 'historic', 'man_made')):
        NAMED.append(item)

class Audit(osmium.SimpleHandler):
    def node(self, node):
        if inside(node.location.lon, node.location.lat):
            record('node', node.id, dict(node.tags), node.location.lon, node.location.lat)

    def way(self, way):
        tags = dict(way.tags)
        if not any(k in tags for k in ('building', 'bridge', 'tourism', 'amenity', 'leisure', 'historic', 'man_made')):
            return
        points = [(n.lon, n.lat) for n in way.nodes if n.location.valid()]
        if not points:
            return
        # Bounding intersection first; centroid is sufficient for this inventory.
        if not any(inside(x, y) for x, y in points):
            return
        lon = sum(p[0] for p in points) / len(points)
        lat = sum(p[1] for p in points) / len(points)
        record('way', way.id, tags, lon, lat, way.is_closed())

with tempfile.TemporaryDirectory(prefix='ridgewings-osm-audit-') as temp:
    Audit().apply_file(sys.argv[1], locations=True, idx='sparse_file_array,' + temp + '/nodes.idx')
result = dict(bounds=BOUNDS, source='Geofabrik Vestlandet 2026-09-20',
              license='ODbL-1.0', counts=dict(COUNTS), building_types=dict(BUILDING_TYPES),
              named_features=NAMED, bridge_segments=BRIDGES,
              limitations='Node/way inventory only; multipolygon relations not assembled. Bridge segments are not unique bridges.')
destination = Path('source-data/coastline/molde-scenery-audit.json')
destination.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n')
print(json.dumps(result['counts'], indent=2))
print('Saved', destination)
