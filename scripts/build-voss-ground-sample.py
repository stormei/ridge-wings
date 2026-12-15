#!/usr/bin/env python3
"""Download a bounded, reusable Sentinel-2 and CC0 ground-material trial."""
import hashlib,io,json,math,urllib.parse,subprocess
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/scenery/voss-ground-sample';OUT.mkdir(parents=True,exist_ok=True)
LAT,LON=60.6381,6.4998
EXTENT=10000
bbox=[LON-EXTENT/(111320*math.cos(math.radians(LAT))),LAT-EXTENT/111320,LON+EXTENT/(111320*math.cos(math.radians(LAT))),LAT+EXTENT/111320]
def get(url):
 return subprocess.run(['curl','--fail','--location','--silent','--show-error','--retry','3','--max-time','120',url],check=True,capture_output=True).stdout
params=dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',LAYERS='2025',STYLES='',SRS='EPSG:4326',BBOX=','.join(map(str,bbox)),WIDTH=2000,HEIGHT=2000,FORMAT='image/png',TRANSPARENT='FALSE')
url='https://wms.geonorge.no/skwms1/wms.sentinel2?'+urllib.parse.urlencode(params)
raw=get(url);image=Image.open(io.BytesIO(raw)).convert('RGB');assert image.size==(2000,2000)
image.save(OUT/'sentinel-2025.jpg',quality=95,subsampling=0)
assets=[]
for name,asset in [('grass','grass_ground'),('rock','aerial_grass_rock')]:
 data=json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
 for channel,key in [('color','Diffuse'),('normal','nor_gl'),('arm','arm')]:
  entry=data[key]['1k']['jpg'];content=get(entry['url']);assert hashlib.md5(content).hexdigest()==entry['md5']
  (OUT/f'{name}-{channel}.jpg').write_bytes(content)
  assets.append(dict(file=f'{name}-{channel}.jpg',asset=asset,url=entry['url'],license='CC0-1.0',source=f'https://polyhaven.com/a/{asset}'))
manifest=dict(version=1,centre=dict(lat=LAT,lon=LON),halfExtentM=EXTENT,bbox=bbox,pixelSpacingM=10,
 imagery=dict(file='sentinel-2025.jpg',source=url,layer='2025',attribution='Contains modified Copernicus Sentinel data (2025), processed by Kartverket',metadata='https://kartkatalog.geonorge.no/metadata/uuid/38a52b73-2ffb-47cc-9ecd-147ee18f62be',terms='https://www.kartverket.no/api-og-data/vilkar-for-bruk'),
 materials=assets,notes='20 km square trial. Satellite colour is 10 m, with illustrative ground materials selected by slope and colour; not surveyed surface classification. Outside the square, current imagery is retained.')
manifest['files']={p.name:dict(bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest()) for p in OUT.glob('*.jpg')}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(f'Downloaded sample: {image.size}, bbox {bbox}, {len(assets)} CC0 material maps',flush=True)
