import json,sys,tempfile
from pathlib import Path
import osmium
out=[]
with tempfile.TemporaryDirectory(prefix='molde-roads-') as temp:
    reader=osmium.FileProcessor(sys.argv[1]).with_locations('sparse_file_array,'+temp+'/nodes.idx').with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter('highway'))
    for w in reader:
        if w.tags.get('highway') not in ('trunk','primary','secondary','tertiary','unclassified','residential','service'):continue
        if w.tags.get('access')=='private' or not w.nodes:continue
        p=w.nodes[0]
        if not(7.03<p.lon<7.33 and 62.72<p.lat<62.78):continue
        out.append({'id':w.id,'tags':dict(w.tags),'geometry':[{'lat':n.lat,'lon':n.lon} for n in w.nodes]})
Path('source-data/coastline/molde-roads.json').write_text(json.dumps(out)+'\n')
print(len(out),'roads')
