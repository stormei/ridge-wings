"""Extract ODbL building footprints for original procedural scenery."""
import json,sys
from pathlib import Path
import osmium
ways=[]
for w in osmium.FileProcessor(sys.argv[1],osmium.osm.WAY).with_filter(osmium.filter.IdFilter([88452674,310662273])):
    ways.append((w.id,[n.ref for n in w.nodes],dict(w.tags)))
ids={r for _,refs,_ in ways for r in refs}
points={n.id:{'lat':n.location.lat,'lon':n.location.lon} for n in osmium.FileProcessor(sys.argv[1],osmium.osm.NODE).with_filter(osmium.filter.IdFilter(ids))}
assert len(ways)==2 and len(ids)==len(points)
Path('public/scenery/molde/landmarks.json').write_text(json.dumps({'source':'OpenStreetMap contributors / Geofabrik Vestlandet 2026-09-20','license':'ODbL-1.0','buildings':[{'id':i,'tags':t,'geometry':[points[r] for r in refs]} for i,refs,t in ways]},indent=2)+'\n')
