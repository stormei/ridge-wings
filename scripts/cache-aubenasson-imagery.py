#!/usr/bin/env python3
"""Direct, resumable IGN tile downloads; no export order or credentials."""
import argparse,concurrent.futures,hashlib,io,json,math,time
from pathlib import Path
import subprocess
from PIL import Image
from pyproj import Geod
ROOT=Path(__file__).resolve().parents[1];LAT,LON=44.69531,5.15479
GEOD=Geod(ellps='WGS84')
def tile(lat,lon,z):return (int((lon+180)/360*2**z),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z))
def url(z,x,y):return f'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM_0_19&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}'
def main():
 p=argparse.ArgumentParser();p.add_argument('--zoom',type=int,default=12);p.add_argument('--radius-km',type=float,default=120);p.add_argument('--max-tiles',type=int,default=2500);a=p.parse_args()
 if not 0<=a.zoom<=19 or not 0<a.radius_km<=120:raise ValueError('Zoom must be 0–19 and radius 0–120 km')
 bounds=[GEOD.fwd(LON,LAT,b,a.radius_km*1000)[:2] for b in range(360)];xs,ys=zip(*(tile(lat,lon,a.zoom) for lon,lat in bounds));left,right,top,bottom=min(xs),max(xs),min(ys),max(ys)
 jobs=[(a.zoom,x,y) for x in range(left,right+1) for y in range(top,bottom+1)]
 if len(jobs)>a.max_tiles:raise ValueError(f'{len(jobs):,} tiles required; explicit --max-tiles increase needed for a larger download')
 # Also verify native-detail access at the airfield and in every direction.
 checks=[(LAT,LON)]+[(lat,lon) for distance in [40,80,119.5] for bearing in range(0,360,45) for lon,lat,_ in [GEOD.fwd(LON,LAT,bearing,distance*1000)]]
 detail=[(19,*tile(lat,lon,19)) for lat,lon in checks];jobs=list(dict.fromkeys(jobs+detail));out=ROOT/'public/scenery/aubenasson/imagery'
 def fetch(job):
  z,x,y=job;path=out/f'{z}/{x}/{y}.jpg';path.parent.mkdir(parents=True,exist_ok=True)
  if path.exists():data=path.read_bytes()
  else:
   for attempt in range(4):
    try:
     data=subprocess.check_output(['curl','--fail','--silent','--show-error','--max-time','30',url(z,x,y)]);im=Image.open(io.BytesIO(data));im.load()
     if im.size!=(256,256):raise ValueError('Unexpected tile dimensions')
     path.write_bytes(data);break
    except Exception:
     if attempt==3:raise
     time.sleep(1+attempt)
   time.sleep(.12)
  im=Image.open(io.BytesIO(data)).convert('RGB');extrema=im.getextrema();flat=all(lo==hi for lo,hi in extrema)
  return dict(z=z,x=x,y=y,bytes=len(data),flat=flat,sha256=hashlib.sha256(data).hexdigest())
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
  records=[]
  for row in pool.map(fetch,jobs):
   records.append(row)
   if len(records)%100==0:print('Downloaded/verified',len(records),'/',len(jobs),flush=True)
 report=dict(airfield='LFJF Aubenasson',source='IGN ORTHOIMAGERY.ORTHOPHOTOS',zoom=a.zoom,radiusKm=a.radius_km,rectangle=dict(left=left,right=right,top=top,bottom=bottom),tileCount=len(records),bytes=sum(x['bytes'] for x in records),flatTiles=[x for x in records if x['flat']],highDetailChecks=len(detail),detailGroundPixelM=156543.03392804097*math.cos(math.radians(LAT))/2**19,tiles=records,limitation='Coarse full-region availability and 25 high-resolution samples; not a pixel-by-pixel 20 cm quality audit. Security masks may be present.')
 (ROOT/'reports/aubenasson-imagery-tile-audit.json').write_text(json.dumps(report,indent=2)+'\n')
 mosaic=Image.new('RGB',((right-left+1)*256,(bottom-top+1)*256))
 for x in range(left,right+1):
  for y in range(top,bottom+1):mosaic.paste(Image.open(out/f'{a.zoom}/{x}/{y}.jpg'),((x-left)*256,(y-top)*256))
 mosaic.thumbnail((1800,1800));mosaic.save(ROOT/'reports/aubenasson-120km-imagery.jpg',quality=90)
 print(json.dumps({k:v for k,v in report.items() if k!='tiles'},indent=2),flush=True)
if __name__=='__main__':main()
