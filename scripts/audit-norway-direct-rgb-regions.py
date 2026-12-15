import json
from pathlib import Path
from shapely.geometry import shape,Point,box
from shapely.ops import transform,unary_union
from shapely.validation import make_valid
from pyproj import Transformer
r=Path(__file__).resolve().parents[1];f=json.loads((r/'source-data/norway-direct-rgb/projects.json').read_text())['ProjectMetadata'];access=json.loads((r/'reports/norway-direct-rgb-access.json').read_text());ids={p['id'] for p in access['projects'] if p['copcIndex']}
t=Transformer.from_crs(4326,25833,always_xy=True).transform
land=transform(t,unary_union([make_valid(shape(x['geometry'])) for x in json.loads((r/'source-data/voss-rgb-audit/norway-land.geojson').read_text())['features']]).intersection(box(3,57,34,72)))
geos=[(x,transform(t,make_valid(shape(x['geometry'])))) for x in f if x['properties']['LAS_PROJECT_ID'] in ids]
u=unary_union([g for x,g in geos]);gaps=land.difference(u);parts=list(gaps.geoms) if hasattr(gaps,'geoms') else [gaps];sig=unary_union([g for g in parts if g.area>1e6])
centres={'Voss':(60.6381,6.4998),'Starmoen':(60.879,11.672),'Bjorli':(62.235,8.245),'Oppdal':(62.6513,9.8516),'Frya':(61.5454,10.0616),'Tynset':(62.256,10.669),'Notodden':(59.565,9.213),'Hokksund':(59.761,9.914),'Fyresdal':(59.211,8.086),'Hovden/Bykle':(59.56,7.36),'Geilo':(60.534,8.207),'Gol':(60.792,9.05),'Hamar':(60.819,11.067),'Rakkestad':(59.398,11.347),'Kautokeino':(69.041,23.034),'Alta':(69.976,23.372),'Lakselv':(70.069,24.973),'Bardufoss':(69.055,18.54),'Fagernes':(61.014,9.288),'Mosjoen':(65.784,13.215),'Rognan':(67.099,15.415),'Kirkenes':(69.726,29.891),'Tromso':(69.68,18.92),'Kristiansand':(58.2,8.08),'Stavanger':(58.88,5.64),'Bergen':(60.3,5.22),'Orkdal':(63.3,9.85),'Molde':(62.7456,7.2676),'Sandane':(61.83,6.1)}
rows=[]
for name,(lat,lon) in centres.items():
 p=Point(*t(lon,lat));a=p.buffer(120000,256).intersection(land);cov=u.intersection(a);around=[x['properties']['LAS_PROJECT_NAME'] for x,g in geos if g.intersects(a)]
 rows.append(dict(name=name,lat=lat,lon=lon,radiusKm=120,norwegianLandKm2=a.area/1e6,directFootprintPercent=100*cov.area/a.area,uncoveredKm2=a.difference(u).area/1e6,nearestSignificantUncoveredKm=p.distance(sig)/1000,projects=around))
rows.sort(key=lambda x:x['directFootprintPercent'],reverse=True)
(r/'reports/norway-direct-rgb-regions.json').write_text(json.dumps(dict(date='2026-11-12',method='Approximate Norwegian land only, EPSG25833 buffers 120 km. Public Bilde projects 2020 onward with non-null direct COPC indexes. Footprints do not verify RGB dimensions, pixel coverage, quality or cross-border coverage. Natural Earth land; inland water included.',regions=rows),indent=2))
for x in rows:print(x['name'],round(x['directFootprintPercent'],1),round(x['nearestSignificantUncoveredKm'],1),len(x['projects']))
