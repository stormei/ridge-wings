"""Append forest multipolygons without re-reading every object in Python."""
import json,sys,tempfile,osmium
from pathlib import Path
path=Path('public/scenery/molde/vegetation.json')
data=json.loads(path.read_text());bounds=data['bounds'];added=[]
with tempfile.TemporaryDirectory(prefix='molde-woodland-') as temp:
    reader=(osmium.FileProcessor(sys.argv[1])
        .with_locations('sparse_file_array,'+temp+'/nodes.idx')
        .with_areas(osmium.filter.TagFilter(('natural','wood'),('landuse','forest')))
        .with_filter(osmium.filter.EntityFilter(osmium.osm.AREA)))
    for obj in reader:
        if obj.from_way():continue
        if obj.tags.get('natural')!='wood' and obj.tags.get('landuse')!='forest':continue
        for outer in obj.outer_rings():
            p=[[n.lon,n.lat] for n in outer]
            xs=[v[0] for v in p];ys=[v[1] for v in p]
            if not p or max(xs)<bounds[0] or min(xs)>bounds[2] or max(ys)<bounds[1] or min(ys)>bounds[3]:continue
            holes=[[[n.lon,n.lat] for n in ring][:-1] for ring in obj.inner_rings(outer)]
            added.append({'id':obj.orig_id(),'kind':'forest','leaf':obj.tags.get('leaf_type',''),'p':p[:-1],'holes':holes,'relation':True})
data['areas']=[a for a in data['areas'] if not a.get('relation')]+added
path.write_text(json.dumps(data,separators=(',',':'))+'\n')
print(f'Added {len(added)} woodland polygon parts',flush=True)
