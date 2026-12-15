"""Extract the bridge alignment from our local ODbL source, without web requests."""
import json, sys
from pathlib import Path
import osmium
source=sys.argv[1]
ways=[]
for w in osmium.FileProcessor(source,osmium.osm.WAY).with_filter(osmium.filter.IdFilter([69146250])):
    ways.append((w.id,[n.ref for n in w.nodes],dict(w.tags)))
ids={ref for _,refs,_ in ways for ref in refs}
points={n.id:{'lat':n.location.lat,'lon':n.location.lon} for n in osmium.FileProcessor(source,osmium.osm.NODE).with_filter(osmium.filter.IdFilter(ids))}
assert ways and len(points)==len(ids)
out=Path('public/scenery/molde/bolsoy-bridge.json')
out.write_text(json.dumps({'source':'Geofabrik Vestlandet 2026-09-20 / OpenStreetMap contributors','license':'ODbL-1.0','way':ways[0][0],'tags':ways[0][2],'geometry':[points[r] for r in ways[0][1]]},indent=2)+'\n')
print(out, len(points),'points')
