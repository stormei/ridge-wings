#!/usr/bin/env python3
"""Verify public 20 cm RGB archive availability for the complete 120 km region."""
import concurrent.futures,json,time,xml.etree.ElementTree as E
from pathlib import Path
import subprocess
from pyproj import Transformer
from shapely.geometry import shape,Point,mapping
from shapely.ops import transform,unary_union
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'source-data/aubenasson';OUT.mkdir(exist_ok=True)
LAT,LON=44.69531,5.15479
NS={'a':'http://www.w3.org/2005/Atom'}
t=Transformer.from_crs(4326,f'+proj=aeqd +lat_0={LAT} +lon_0={LON} +datum=WGS84 +units=m',always_xy=True)
b=Transformer.from_crs(t.target_crs,4326,always_xy=True)
circle=Point(0,0).buffer(120000,1024)
features=json.loads((OUT/'departments.geojson').read_text())['features'];geos=[(f,transform(t.transform,shape(f['geometry']))) for f in features]
selected=[(f,g) for f,g in geos if g.intersects(circle)]
def get(url,path):
 if path.exists():return path.read_bytes()
 data=subprocess.check_output(['curl','--fail','--silent','--show-error','--retry','2','--max-time','45',url]);path.write_bytes(data);return data
def check(pair):
 f,g=pair;code=f['properties']['code'];zone=f'D{code.zfill(3)}';url=f'https://data.geopf.fr/telechargement/resource/BDORTHO?zone={zone}&format=JP2-E080&page=1'
 root=E.fromstring(get(url,OUT/f'{zone}-catalog.xml'));editions=[]
 for e in root.findall('a:entry',NS):
  title=e.findtext('a:title',namespaces=NS)
  if '_RVB-0M20_' in title:editions.append((title,e.find('a:link',NS).attrib['href']))
 if not editions:raise ValueError(f'No 20cm RGB edition for {zone}')
 name,feed=max(editions,key=lambda e:e[0].split('_')[-1]);r=E.fromstring(get(feed,OUT/f'{zone}-download.xml'));files=[]
 for e in r.findall('a:entry',NS):
  for link in e.findall('a:link',NS):
   if link.attrib.get('rel')=='section':files.append(dict(url=link.attrib['href'],bytes=int(next((v for k,v in link.attrib.items() if k.endswith('}length')),0))))
 time.sleep(2)
 status=subprocess.check_output(['curl','--head','--fail','--silent','--show-error','--location','--retry','4','--retry-delay','5','--max-time','45','--output','/dev/null','--write-out','%{http_code}',files[0]['url']],text=True)
 return dict(code=code,name=f['properties']['nom'],circleIntersectionKm2=g.intersection(circle).area/1e6,edition=name,pixelM=.2,catalog=url,feed=feed,files=files,totalBytes=sum(x['bytes'] for x in files),directArchiveHeadStatus=int(status))
with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:rows=list(pool.map(check,selected))
france=unary_union([g for f,g in geos]);report=dict(date='2026-11-12',airfield='Aubenasson LFJF',centre=dict(lat=LAT,lon=LON),radiusKm=120,areaKm2=circle.area/1e6,outsideFranceKm2=circle.difference(france).area/1e6,nearestFrenchBoundaryKm=france.boundary.distance(Point(0,0))/1000,departmentCount=len(rows),departments=rows,totalDepartmentArchiveBytes=sum(x['totalBytes'] for x in rows),access='Anonymous public GET/HEAD. No order, account or approval. Archives cover entire departments, not clipped to the circle.',license='Licence Ouverte / Open Licence 2.0, credit IGN and acquisition date',limitations=['Boundary audit uses simplified france-geojson department geometry; not a survey boundary.','Archive presence proves published department coverage, not a pixel-by-pixel audit. Official security masks can reduce detail locally.','No claim that all native-resolution archives have been downloaded. Runtime downloads public IGN tiles into local disk and browser caches.'])
(ROOT/'reports/aubenasson-imagery-coverage.json').write_text(json.dumps(report,indent=2)+'\n');(OUT/'flight-area.geojson').write_text(json.dumps(dict(type='Feature',properties=dict(radiusKm=120),geometry=mapping(transform(b.transform,circle)))))
print(json.dumps({k:v for k,v in report.items() if k!='departments'},indent=2),flush=True)
for r in rows:print(r['name'],r['edition'],round(r['totalBytes']/1e9,1),'GB',flush=True)
