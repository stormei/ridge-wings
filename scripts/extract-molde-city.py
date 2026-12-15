"""Local OSM scenery candidates: footprints, bridge paths and pitch outlines."""
import json,sys,tempfile
from pathlib import Path
import osmium
out=[]
wide='--wide' in sys.argv
with tempfile.TemporaryDirectory(prefix='molde-city-') as temp:
    reader=osmium.FileProcessor(sys.argv[1]).with_locations('sparse_file_array,'+temp+'/nodes.idx').with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter('building','bridge','leisure'))
    for w in reader:
        if not w.nodes or not w.nodes[0].location.valid():continue
        p=w.nodes[0]
        if not ((7.04 if wide else 7.12)<p.lon<(7.32 if wide else 7.29) and 62.728<p.lat<62.775):continue
        out.append({'id':w.id,'tags':dict(w.tags),'geometry':[{'lat':n.lat,'lon':n.lon} for n in w.nodes]})
Path('source-data/coastline/molde-wide-candidates.json' if wide else 'source-data/coastline/molde-city-candidates.json').write_text(json.dumps(out,indent=2)+'\n')
print(len(out),'candidate ways')
