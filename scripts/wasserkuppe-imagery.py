#!/usr/bin/env python3
"""Anonymous public RGB WMS downloads, state-clipped into Web Mercator tiles.
No colour grading. Run with .venv-terrain/bin/python; dependencies in requirements-terrain.txt.
"""
import concurrent.futures,io,json,math,os,subprocess,sys,threading
from pathlib import Path
from urllib.parse import urlencode
from PIL import Image,ImageDraw
from pyproj import Transformer
from shapely.geometry import shape,box,Point
from shapely.ops import transform
ROOT=Path(__file__).resolve().parents[1]
SOURCES={
 'Hessen':('he','https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows','he_dop20_rgb','Free reuse under HVBG open-data terms'),
 'Bayern':('by','https://geoservices.bayern.de/od/wms/dop/v1/dop20','by_dop20c','CC BY 4.0'),
 'Thüringen':('th','https://www.geoproxy.geoportal-th.de/geoproxy/services/DOP','th_dop','CC BY 4.0'),
 'Baden-Württemberg':('bw','https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C','IMAGES_DOP_20_RGB','dl-de/by-2-0'),
 'Niedersachsen':('ni','https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms','ni_dop20','CC BY 4.0'),
 'Nordrhein-Westfalen':('nw','https://www.wms.nrw.de/geobasis/wms_nw_dop','nw_dop_rgb','dl-de/zero-2-0')}
M=20037508.342789244
project=Transformer.from_crs(4326,3857,always_xy=True)
local=Transformer.from_crs(4326,'+proj=aeqd +lat_0=50.498772 +lon_0=9.954028 +datum=WGS84 +units=m',always_xy=True)
circle=Point(0,0).buffer(120000,512)
states=[]
for f in json.loads((ROOT/'source-data/wasserkuppe/states.geojson').read_text())['features']:
 name=f['properties']['land']
 if name in SOURCES:
  g=shape(f['geometry']);states.append((name,transform(project.transform,g).simplify(3).buffer(150),g))
def bounds(z,x,y):
 span=2*M/2**z;return (-M+x*span,M-(y+1)*span,-M+(x+1)*span,M-y*span)
def tilexy(lat,lon,z):return int((lon+180)/360*2**z),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z)
def request(name,b,size=256):
 code,url,layer,license=SOURCES[name]
 if name=='Hessen' and (b[2]-b[0])/size>2:layer='he_dop_rgb'
 params=dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',LAYERS=layer,STYLES='',SRS='EPSG:3857',BBOX=','.join(map(str,b)),WIDTH=size,HEIGHT=size,FORMAT='image/png',TRANSPARENT='TRUE')
 url+='?'+urlencode(params)
 data=subprocess.check_output(['curl','-fLsS','--retry','2','--retry-delay','1','--max-time','45',url])
 try:image=Image.open(io.BytesIO(data)).convert('RGBA')
 except Exception:raise ValueError(f'{name} returned non-image: {data[:500].decode(errors="replace")}')
 if image.size!=(size,size):raise ValueError('Unexpected WMS image dimensions')
 return image,url

def mask_geometry(g,b,size):
 im=Image.new('L',(size,size));draw=ImageDraw.Draw(im)
 def pts(r):return [((x-b[0])/(b[2]-b[0])*size,(b[3]-y)/(b[3]-b[1])*size) for x,y in r.coords]
 for p in ([g] if g.geom_type=='Polygon' else getattr(g,'geoms',[])):
  if p.geom_type!='Polygon':continue
  draw.polygon(pts(p.exterior),fill=255)
  for r in p.interiors:draw.polygon(pts(r),fill=0)
 return im

def close_narrow_joins(image,expected):
 """Interpolate only missing joins up to four pixels from genuine imagery.
 Source pixels and colours are unchanged; repaired pixels are local RGB means.
 """
 import numpy as np
 a=np.array(image);allowed=np.array(expected)>0
 for _ in range(4):
  valid=a[:,:,3]>0;rgb=a[:,:,:3].astype(np.float32)
  padded=np.pad(rgb,((1,1),(1,1),(0,0)));v=np.pad(valid,1)
  sums=np.zeros_like(rgb);counts=np.zeros(valid.shape,dtype=np.float32)
  for dy,dx in [(0,1),(2,1),(1,0),(1,2)]:
   good=v[dy:dy+256,dx:dx+256];counts+=good;sums+=padded[dy:dy+256,dx:dx+256]*good[:,:,None]
  fill=(~valid)&allowed&(counts>0)
  if not fill.any():break
  a[fill,:3]=np.rint(sums[fill]/counts[fill,None]).astype(np.uint8);a[fill,3]=255
 return Image.fromarray(a)

def render(z,x,y):
 b=bounds(z,x,y);area=box(*b);dest=Image.new('RGBA',(256,256));expected=Image.new('L',(256,256));used=[]
 for name,g,_ in states:
  cut=g.intersection(area)
  if cut.is_empty:continue
  im,url=request(name,b);mask=mask_geometry(cut,b,256)
  from PIL import ImageChops
  expected=ImageChops.lighter(expected,mask)
  # Service alpha excludes missing pixels beyond native state coverage.
  from PIL import ImageChops
  mask=ImageChops.multiply(mask,im.getchannel('A'));im.putalpha(mask);dest=Image.alpha_composite(dest,im);used.append(name)
 if not used:raise ValueError('No German imagery source intersects tile')
 if dest.getchannel('A').getbbox() is None:raise ValueError('Public imagery returned an empty tile')
 dest=close_narrow_joins(dest,expected)
 # Retain alpha at the regional perimeter; no commercial imagery is substituted.
 file=ROOT/f'public/scenery/wasserkuppe/imagery/{z}/{x}/{y}.png';file.parent.mkdir(parents=True,exist_ok=True)
 tmp=file.with_suffix(f'.{os.getpid()}.{threading.get_ident()}.tmp');dest.save(tmp,format='PNG');tmp.replace(file)
 return file,used

def cached(z,x,y):
 p=ROOT/f'public/scenery/wasserkuppe/imagery/{z}/{x}/{y}.png'
 if p.exists():return p,[]
 return render(z,x,y)

if __name__=='__main__':
 if sys.argv[1]=='serve':
  lock=threading.Lock()
  def respond(line):
   job=json.loads(line)
   try:
    p,_=cached(*job['tile']);result=dict(id=job['id'],path=str(p))
   except Exception as e:result=dict(id=job['id'],error=str(e))
   with lock:print(json.dumps(result),flush=True)
  with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
   for line in sys.stdin:
    if line.strip():pool.submit(respond,line)
 elif sys.argv[1]=='tile':
  p,_=cached(*map(int,sys.argv[2:5]));print(p)
 elif sys.argv[1]=='warm':
  jobs=[]
  for z,count in [(12,10),(13,12),(14,12),(15,8),(17,10),(18,8),(19,8)]:
   x,y=tilexy(50.498772,9.954028,z);step=max(1,count//4)
   # Match JavaScript Math.round (positive coordinates), including half steps.
   x=math.floor(x/step+.5)*step;y=math.floor(y/step+.5)*step
   jobs += [(z,a,b) for a in range(x-count//2,x+count//2) for b in range(y-count//2,y+count//2)]
  with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
   for i,r in enumerate(pool.map(lambda j:cached(*j),jobs)):
    if i%100==0:print(f'{i+1}/{len(jobs)}',flush=True)
 elif sys.argv[1]=='audit':
  # Every z11 tile intersecting the geodesic circle, plus native-scale checks in each state.
  z=11;jobs=[]
  for x in range(tilexy(50.498772,8.1,z)[0],tilexy(50.498772,11.85,z)[0]+1):
   for y in range(tilexy(51.6,9.95,z)[1],tilexy(49.4,9.95,z)[1]+1):
    b=bounds(z,x,y) # transform circle tile into local coordinates
    tolocal=Transformer.from_crs(3857,local.target_crs,always_xy=True)
    if transform(tolocal.transform,box(*b)).intersects(circle):jobs.append((z,x,y))
  checks=[]
  for name,_,g in states:
   area=transform(local.transform,g).intersection(circle);p=area.representative_point()
   back=Transformer.from_crs(local.target_crs,4326,always_xy=True);lon,lat=back.transform(p.x,p.y);x,y=tilexy(lat,lon,19);checks.append((name,lat,lon,(19,x,y)))
  jobs+= [c[3] for c in checks]
  results=[]
  def work(j):
   try:
    p,used=cached(*j);im=Image.open(p).convert('RGB');import numpy as np
    a=np.asarray(im);flat=float(a.std())<2
    return dict(z=j[0],x=j[1],y=j[2],bytes=p.stat().st_size,flat=flat,sources=used)
   except Exception as e:return dict(z=j[0],x=j[1],y=j[2],error=str(e))
  with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
   for i,r in enumerate(pool.map(work,jobs)):
    results.append(r)
    if i%25==0:print(f'{i+1}/{len(jobs)}',flush=True)
  report=dict(radiusKm=120,overviewZoom=11,overviewCount=len(jobs)-len(checks),nativeScaleChecks=[dict(state=n,lat=lat,lon=lon,tile=list(j)) for n,lat,lon,j in checks],tiles=results,failed=[r for r in results if 'error' in r or r.get('flat')],access='Anonymous public WMS GetMap. No order, account, email or approval.',limitations=['Overview grid verifies continuous regional imagery at z11, not every native-resolution pixel.','State boundaries are approximate; acquisition-date and colour seams remain in source imagery.','Full native-resolution region is not predownloaded; detail is cached on demand.'])
  (ROOT/'reports/wasserkuppe-imagery-tile-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(dict(total=len(results),failed=len(report['failed']))))
