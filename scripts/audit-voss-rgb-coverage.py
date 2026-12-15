#!/usr/bin/env python3
"""Audit potential free image-matching coverage; footprints do not prove RGB quality."""
import json,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from pyproj import CRS,Transformer
from shapely.geometry import shape,Point,box,mapping
from shapely.ops import transform,unary_union
from shapely.validation import make_valid
ROOT=Path(__file__).resolve().parents[1]
LAT,LON=60.6381,6.4998
crs=CRS.from_proj4(f'+proj=aeqd +lat_0={LAT} +lon_0={LON} +datum=WGS84 +units=m')
to_local=Transformer.from_crs(4326,crs,always_xy=True).transform
to_geo=Transformer.from_crs(crs,4326,always_xy=True).transform
projects=json.loads((ROOT/'source-data/voss-rgb-audit/projects.json').read_text())['ProjectMetadata']
selected=[];omlop=[];all_matching=[]
for feature in projects:
 p=feature['properties'];geo=transform(to_local,make_valid(shape(feature['geometry'])))
 if geo.is_empty:continue
 if p['TILGANG']!='1':continue
 all_matching.append(geo)
 if p['LAS_PROJECT_NAME'].startswith('Bilde ') and int(p.get('AARSTALL') or 0)>=2020:
  selected.append((feature,geo))
  if 'omløp' in p['OPPDRAGSGIVER'].lower():omlop.append(geo)
coverage=unary_union([g for f,g in selected]);explicit_omlop=unary_union(omlop);all_union=unary_union(all_matching)
countries=json.loads((ROOT/'source-data/voss-rgb-audit/norway-land.geojson').read_text())['features']
land_geo=unary_union([make_valid(shape(f['geometry'])) for f in countries if f['properties'].get('ADMIN')=='Norway'])
land=transform(to_local,land_geo)
lakes=json.loads((ROOT/'source-data/voss-rgb-audit/lakes.geojson').read_text())['features']
land=land.difference(transform(to_local,unary_union([make_valid(shape(f['geometry'])) for f in lakes])))
flight=Point(0,0).buffer(120000,resolution=256);margin=Point(0,0).buffer(140000,resolution=256);square=box(-140000,-140000,140000,140000)
def metric(area):
 land_area=land.intersection(area);covered=coverage.intersection(land_area);gap=land_area.difference(coverage)
 gaps=list(gap.geoms) if hasattr(gap,'geoms') else [gap];gaps=sorted(gaps,key=lambda g:g.area,reverse=True)
 return dict(totalKm2=area.area/1e6,approxLandKm2=land_area.area/1e6,possibleCoveredLandKm2=covered.area/1e6,possibleCoveredLandPercent=100*covered.area/land_area.area,uncoveredLandKm2=gap.area/1e6,
  explicitOmlopFootprintLandPercent=100*explicit_omlop.intersection(land_area).area/land_area.area,
  anyFreeImageMatchingFootprintLandPercent=100*all_union.intersection(land_area).area/land_area.area,
  largestGaps=[dict(areaKm2=g.area/1e6,centreLonLat=list(to_geo(*g.representative_point().coords[0]))) for g in gaps[:10]])
centre=Point(0,0);at_airfield=[]
for feature,geo in selected:
 if geo.covers(centre):at_airfield.append(feature['properties'])
result=dict(centre=dict(lat=LAT,lon=LON),flightRadiusKm=120,marginRadiusKm=140,squareSideKm=280,
 caveat='Potential coverage of public Bilde projects from 2020 onward. Not a verification of RGB attributes, point-level completeness, colour quality or redistribution terms for individual projects. Land outline and major lake exclusions are approximate Natural Earth 1:10m; this does not mean 10 m ground resolution.',
 source='https://hoydedata.no/laserservices/rest/projectMetadata.ashx',projectCount=len(selected),atAirfield=at_airfield,
 flightArea=metric(flight),marginArea=metric(margin),terrainSquare=metric(square),projects=[f['properties'] for f,g in selected if g.intersects(square)])
gaps=land.intersection(flight).difference(coverage);pieces=list(gaps.geoms) if hasattr(gaps,'geoms') else [gaps];significant=unary_union([g for g in pieces if g.area>=1e6])
result['nearestSignificantGap']={'minimumGapComponentAreaKm2':1,'distanceToNearestSuchGapKm':Point(0,0).distance(significant)/1000}
result['projectsIntersectingFlightArea']=sum(geo.intersects(flight) for feature,geo in selected)
access_path=ROOT/'reports/voss-rgb-download-access.json'
if access_path.exists():
 access=json.loads(access_path.read_text());ids={p['id'] for p in access['projects'] if p['copcIndex']};direct=unary_union([geo for feature,geo in selected if feature['properties']['LAS_PROJECT_ID'] in ids]);flight_land=land.intersection(flight)
 access['directIndexPotentialLandPercent']=100*direct.intersection(flight_land).area/flight_land.area;access_path.write_text(json.dumps(access,indent=2)+'\n');result['downloadAccessSummary']={k:v for k,v in access.items() if k!='projects'}
report=ROOT/'reports/voss-rgb-coverage-audit.json';report.write_text(json.dumps(result,indent=2)+'\n')
# Standalone coverage figure: imagery-project footprints on land, not an imagery-quality promise.
image=Image.new('RGB',(1400,1550),'#0b1b27');d=ImageDraw.Draw(image)
try:font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',24);title=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf',36)
except OSError:font=title=ImageFont.load_default()
extent=155000;scale=1200/(2*extent)
def xy(point):return (700+point[0]*scale,800-point[1]*scale)
def paint(geo,colour):
 mask=Image.new('L',image.size,0);md=ImageDraw.Draw(mask)
 def draw(part):
  if part.is_empty:return
  if part.geom_type=='Polygon':
   md.polygon([xy(p) for p in part.exterior.coords],fill=255)
   for ring in part.interiors:md.polygon([xy(p) for p in ring.coords],fill=0)
  elif hasattr(part,'geoms'):
   for g in part.geoms:draw(g)
 draw(geo);image.paste(colour,(0,0,image.width,image.height),mask)
region=box(-155000,-155000,155000,155000)
paint(land.intersection(region),'#b76560');paint(land.intersection(coverage).intersection(region),'#609e8b')
for km,col in [(140,'#84989e'),(120,'#f3efe1')]:
 r=km*1000*scale;d.ellipse((700-r,800-r,700+r,800+r),outline=col,width=3)
d.ellipse((693,793,707,807),fill='#ffdf75');d.text((715,800),'Voss / Bømoen',font=font,fill='#ffdf75')
d.text((55,35),'Voss · Potential colour point-cloud coverage',font=title,fill='#f4eee2')
d.text((55,90),'Public image-matching projects from 2020 onward',font=font,fill='#b9cbd0')
d.text((55,130),'White: 120 km flight radius · Grey: 140 km including margin',font=font,fill='#b9cbd0')
d.text((55,1410),'Green: project footprints on land · Red: no matching recent footprint',font=font,fill='#f4eee2')
d.text((55,1450),'RGB colour, point-level gaps and texture quality still require sample verification.',font=font,fill='#b9cbd0')
d.text((55,1490),'Sources: Kartverket project metadata; Natural Earth approximate land outline',font=font,fill='#b9cbd0')
image.save(ROOT/'reports/voss-rgb-potential-coverage.jpg',quality=94)
print(json.dumps({k:result[k] for k in ['projectCount','flightArea','marginArea']},indent=2))
print('Airfield projects:',[p['LAS_PROJECT_NAME'] for p in at_airfield])
