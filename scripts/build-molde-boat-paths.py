"""Author 24 deterministic leisure routes, wholly within the OSM water mask."""
from PIL import Image
import random,json,math
from pathlib import Path
mask=Image.open('public/scenery/molde/water-mask.png');rng=random.Random(147)
def water(lat,lon):
 x=int((lon-6.87)/.66*mask.width);y=int((62.81-lat)/.26*mask.height)
 return 0<=x<mask.width and 0<=y<mask.height and mask.getpixel((x,y))==255
paths=[]
for attempt in range(10000):
 lat=rng.uniform(62.685,62.72);lon=rng.uniform(7.10,7.25);angle=rng.uniform(0,2*math.pi)
 dlat=math.sin(angle)*.009;dlon=math.cos(angle)*.020
 # Sample centreline and a 60 m buffer; don't cross islands or shore.
 if all(water(lat+dlat*t/100+dy,lon+dlon*t/100+dx) for t in range(101) for dx,dy in [(0,0),(.0012,0),(-.0012,0),(0,.00055),(0,-.00055)]):
  paths.append([{'lat':lat,'lon':lon},{'lat':lat+dlat,'lon':lon+dlon}])
 if len(paths)==24:break
assert len(paths)==24
Path('public/scenery/molde/boat-paths.json').write_text(json.dumps(paths,indent=2)+'\n')
# Tøndergård harbour vicinity; illustrative positions, not surveyed berths.
# Keep 15 m between neighbours and validate a hull-sized water footprint.
moored=[]
for i in range(6):
 lat=62.73830+(i//3)*.00019;lon=7.21005+(i%3)*.00034
 assert all(water(lat+dy,lon+dx) for dx,dy in [(0,0),(.0001,0),(-.0001,0),(0,.00006),(0,-.00006)])
 moored.append({'lat':lat,'lon':lon,'heading':.2,'moored':True})
Path('public/scenery/molde/harbour-boats.json').write_text(json.dumps(moored,indent=2)+'\n')
