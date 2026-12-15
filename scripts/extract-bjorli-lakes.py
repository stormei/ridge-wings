"""Inventory complete mapped lake polygons near Bjorli from a local OSM PBF.
Usage: python scripts/extract-bjorli-lakes.py source.osm.pbf output.json
Does not infer water elevations from airport elevation.
"""
import json, math, sys
from pathlib import Path
import osmium

class Lakes(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.factory = osmium.geom.GeoJSONFactory()
        self.lakes = []
    def area(self, area):
        if area.tags.get('natural') != 'water' or area.tags.get('water') in ('river', 'stream'):
            return
        try:
            geometry = json.loads(self.factory.create_multipolygon(area))
            points = [p for poly in geometry['coordinates'] for ring in poly for p in ring]
            if not any(math.hypot((p[0]-8.245278)*51900, (p[1]-62.235)*111320)<30000 for p in points):
                return
            self.lakes.append({'id':area.orig_id(), 'type':'way' if area.from_way() else 'relation',
                'tags':dict(area.tags), 'geometry':geometry})
        except osmium.InvalidLocationError:
            pass

handler = Lakes()
handler.apply_file(sys.argv[1], locations=True, idx='flex_mem')
Path(sys.argv[2]).write_text(json.dumps({'source':'OpenStreetMap / Geofabrik Vestlandet 2026-09-20',
    'license':'ODbL-1.0','features':handler.lakes}, separators=(',',':')))
print('Complete lake polygons:', len(handler.lakes))
for lake in handler.lakes:
    if lake['tags'].get('name'):
        print(lake['type'], lake['id'], lake['tags'].get('name'), lake['tags'].get('ele', 'NO ELEVATION'))
