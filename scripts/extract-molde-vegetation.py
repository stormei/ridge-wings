"""Mapped vegetation and safety masks from the existing ODbL extract.
Google views are visual references only, never downloaded texture/data sources.
"""
import json,sys,tempfile
from pathlib import Path
import osmium
bounds=[7.03,62.72,7.34,62.80]
areas=[];trees=[];roads=[];buildings=[]
def within(lon,lat):return bounds[0]<=lon<=bounds[2] and bounds[1]<=lat<=bounds[3]
with tempfile.TemporaryDirectory(prefix='molde-vegetation-') as temp:
    reader=osmium.FileProcessor(sys.argv[1]).with_locations('sparse_file_array,'+temp+'/nodes.idx').with_areas(osmium.filter.TagFilter(('natural','wood'),('landuse','forest')))
    for obj in reader:
        # Large woods often use multipolygon relations, not closed ways.
        if isinstance(obj,osmium.osm.Area):
            if obj.from_way():continue
            if obj.tags.get('natural')!='wood' and obj.tags.get('landuse')!='forest':continue
            for outer in obj.outer_rings():
                p=[[n.lon,n.lat] for n in outer]
                if not p:continue
                xs=[v[0] for v in p];ys=[v[1] for v in p]
                if max(xs)<bounds[0] or min(xs)>bounds[2] or max(ys)<bounds[1] or min(ys)>bounds[3]:continue
                holes=[[[n.lon,n.lat] for n in ring][:-1] for ring in obj.inner_rings(outer)]
                areas.append({'id':obj.orig_id(),'kind':'forest','leaf':obj.tags.get('leaf_type',''),'p':p[:-1],'holes':holes,'relation':True})
            continue
        if isinstance(obj,osmium.osm.Node):
            if obj.tags.get('natural')=='tree' and within(obj.lon,obj.lat):trees.append({'id':obj.id,'p':[obj.lon,obj.lat],'leaf':obj.tags.get('leaf_type','')})
            continue
        if not isinstance(obj,osmium.osm.Way) or not obj.nodes:continue
        if not any(n.location.valid() and within(n.lon,n.lat) for n in obj.nodes):continue
        if not all(n.location.valid() for n in obj.nodes):continue
        t=dict(obj.tags);p=[[n.lon,n.lat] for n in obj.nodes]
        if t.get('highway') and t['highway'] not in ('proposed','construction'):roads.append({'p':p,'width':3 if t['highway'] in ('footway','path','cycleway','steps') else 9 if t['highway'] in ('trunk','primary','secondary') else 6})
        if p[0]!=p[-1]:continue
        if t.get('building') and t['building']!='no':buildings.append(p[:-1])
        kind=None
        if t.get('natural')=='wood' or t.get('landuse')=='forest':kind='forest'
        elif t.get('natural')=='scrub':kind='scrub'
        elif t.get('leisure') in ('park','garden'):kind='park'
        elif t.get('landuse') in ('farmland','farmyard','meadow','grass') or t.get('leisure') in ('pitch','playground','track') or t.get('amenity')=='parking' or t.get('aeroway') in ('aerodrome','apron','runway','taxiway'):kind='exclude'
        if kind:areas.append({'id':obj.id,'kind':kind,'leaf':t.get('leaf_type',''),'p':p[:-1]})
result={'source':'OpenStreetMap contributors / Geofabrik Vestlandet 2026-09-20; ODbL-1.0','bounds':bounds,'areas':areas,'trees':trees,'roads':roads,'buildings':buildings}
Path('public/scenery/molde/vegetation.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
print({k:len(result[k]) for k in ('areas','trees','roads','buildings')})
