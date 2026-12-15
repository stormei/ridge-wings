import json,sys,tempfile
from pathlib import Path
import osmium
out=[]
with tempfile.TemporaryDirectory(prefix='molde-relations-') as temp:
    reader=osmium.FileProcessor(sys.argv[1]).with_locations('sparse_file_array,'+temp+'/nodes.idx').with_areas(osmium.filter.KeyFilter('building')).with_filter(osmium.filter.EntityFilter(osmium.osm.AREA)).with_filter(osmium.filter.KeyFilter('building'))
    for area in reader:
        if area.from_way():continue
        for ring in area.outer_rings():
            p=ring[0]
            if not(7.04<p.lon<7.32 and 62.728<p.lat<62.775):continue
            out.append({'id':'r'+str(area.orig_id()),'tags':dict(area.tags),'geometry':[{'lat':n.lat,'lon':n.lon} for n in ring]})
Path('source-data/coastline/molde-building-relations.json').write_text(json.dumps(out,indent=2)+'\n')
print(len(out),'building relations')
