"""Rebuild ENLB cross-country tiles from NVE N50 hydrography."""
import concurrent.futures, json, subprocess, math, gzip, time
from pathlib import Path
from urllib.parse import urlencode

from functools import lru_cache
from PIL import Image
from shapely.geometry import Polygon, LineString, box
from statistics import median

cache=Path('tmp/m14hydro')
dest=Path('public/scenery/m14')
lat,lon=62.235,8.245278
south=111320
east=south*math.cos(math.radians(lat))
span=20000
layers={
    'lakes':('Innsjodatabase2/MapServer/5','objectid,vatnlnr,hoyde,areal_km2','1=1'),
    'rivers':('Elvenett1/MapServer/2','objectid,strekninglnr,elveordenstrahler,objekttype',"objekttype IN ('ElvBekk','ElvBekkMidtlinje')")}


# Use stable paging within each query. Overshoots at projected envelope
# boundaries are expected. The output pass computes actual intersections.
def get(task):
    x,z,layer=task
    service,fields,where=layers[layer]
    box=','.join(map(str,[lon+x*span/east,lat-(z+4)*span/south,lon+(x+4)*span/east,lat-z*span/south]))
    offset=0
    while True:
        path=cache/f'{layer}_{x}_{z}_{offset}.gz'
        params=dict(geometry=box,geometryType='esriGeometryEnvelope',where=where,inSR=4326,outSR=4326,
                    outFields=fields,orderByFields='objectid ASC',resultOffset=offset,resultRecordCount=2000,
                    geometryPrecision=6,f='geojson')
        url=f'https://kart.nve.no/enterprise/rest/services/{service}/query?'+urlencode(params)
        if not path.exists():
            for attempt in range(5):
                try:
                    raw=subprocess.check_output(['curl','-fsSL','--compressed','--max-time','45',url])
                    data=json.loads(raw)
                    if 'features' not in data: raise ValueError(str(data)[:400])
                    path.write_bytes(gzip.compress(raw,compresslevel=2,mtime=0))
                    break
                except Exception as err:
                    print(err,flush=True)
                    if attempt==4: raise
                    time.sleep(2**attempt)
        else:
            data=json.loads(gzip.decompress(path.read_bytes()))
        count=len(data['features'])
        print(path,count,flush=True)
        if count<2000 and not data.get('exceededTransferLimit'): break
        offset+=count
        assert count>0


def fetch():
    cache.mkdir(exist_ok=True,parents=True)
    jobs=[(x,z,layer) for x in range(-12,12,4) for z in range(-12,12,4) for layer in layers]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(get,sorted(jobs,key=lambda t:math.hypot(t[0]+2,t[1]+2))))

@lru_cache(16)
def grid(x,y):
    with Image.open(f'public/terrain/bjorli-regional/{x}-{y}.png') as im:
        return im.convert('RGB')

def sample(x,z):
    u=((x/east+lon)/360+.5)*1024
    v=(1-math.asinh(math.tan(math.radians(lat-z/south)))/math.pi)*512
    try:
        im=grid(int(u),int(v))
    except FileNotFoundError:
        return None
    r,g,b=im.getpixel((round((u%1)*255),round((v%1)*255)))
    return r*256+g+b/256-32768


# Match the simulator local east/south frame, including longitude scale
# fixed at the airport. This is not a geodesic distance measurement.
def project(ring):
    return [((x-lon)*east,(lat-y)*south) for x,y in ring]

def convert(f,layer):
    p=f['properties']
    geom=f['geometry']
    shapes=geom['coordinates'] if geom['type'].startswith('Multi') else [geom['coordinates']]
    if layer=='lakes':
        if p['vatnlnr']==119: return
        for i,rings in enumerate(shapes):
            polygon=Polygon(project(rings[0]),[project(r) for r in rings[1:]])
            if not polygon.is_valid: polygon=polygon.buffer(0)
            if polygon.is_empty: continue
            simple=polygon.simplify(3)
            parts=list(simple.geoms) if simple.geom_type=='MultiPolygon' else [simple]
            def ring(r):
                return [(round(x,1),round(z,1)) for x,z in list(r.coords)[:-1]]
            polys=[dict(outer=ring(q.exterior),holes=[ring(h) for h in q.interiors]) for q in parts]
            obj=dict(id=f"L{p['vatnlnr']}-{p['objectid']}-{i}",polygons=polys,elevation=p['hoyde'])
            # Keep zero (sea level) distinct from missing elevation.
            if obj['elevation'] is None:
                points=polys[0]['outer']
                heights=[sample(*a) for a in points[::max(1,len(points)//12)]]
                valid=[h for h in heights if h is not None]
                if valid: obj.update(elevation=max(0,round(median(valid),1)),estimated=True)
            yield simple,obj
    else:
        for i,path in enumerate(shapes):
            line=LineString(project(path)).simplify(5)
            points=[(round(x,1),round(z,1)) for x,z in line.coords]
            if len(set(points))<2: continue
            # Width is illustrative. Midlines describe wider mapped channels.
            width=max(12 if p['objekttype']=='ElvBekkMidtlinje' else 0,
                      2**min(6,max(1,(p['elveordenstrahler'] or 1)-1)))
            yield line,dict(id=f"R{p['strekninglnr']}-{p['objectid']}-{i}",points=points,width=width)

def indices(a,b,k):
    return range(max(-k,math.floor(a/span)),min(k,math.floor(b/span)+1))


# Keep complete simplified rings so tile borders introduce no cuts.
# Count only parts referenced by at least one emitted tile.
def build(k=12):
    dest.mkdir(parents=True,exist_ok=True)
    tiles={f'{x}_{z}':{layer:[] for layer in layers} for x in range(-k,k) for z in range(-k,k)}
    counts=dict(lakes=0,rivers=0,estimated=0,unknown=0,small=0)
    seen_by_layer={layer:set() for layer in layers}
    jobs=[(x,z,layer) for x in range(-k,k,4) for z in range(-k,k,4) for layer in layers]
    for x,z,layer in sorted(jobs,key=lambda t:math.hypot(t[0]+2,t[1]+2)):
        seen=seen_by_layer[layer]
        offset=0
        while True:
            path=cache/f'{layer}_{x}_{z}_{offset}.gz'
            page=json.loads(gzip.decompress(path.read_bytes()))
            for f in page['features']:
                p=f['properties']
                if p['objectid'] in seen: continue
                seen.add(p['objectid'])
                for geom,obj in convert(f,layer):
                    data=json.dumps(obj,separators=(',',':')).encode()
                    x0,z0,x1,z1=geom.bounds
                    emitted=False
                    for u in indices(x0,x1,k):
                        for v in indices(z0,z1,k):
                            if (x0//span!=x1//span or z0//span!=z1//span) and not geom.intersects(box(u*span,v*span,(u+1)*span,(v+1)*span)): continue
                            tiles[f'{u}_{v}'][layer].append(data)
                            emitted=True
                    if not emitted: continue
                    counts[layer]+=1
                    if layer=='lakes':
                        counts['estimated']+=int(obj.get('estimated',False))
                        counts['unknown']+=int(obj['elevation'] is None)
                        counts['small']+=int((p['areal_km2'] or 0)<.05)
            n=len(page['features'])
            if n<2000 and not page.get('exceededTransferLimit'): break
            offset+=n
    for key,t in tiles.items():
        raw=b'{"lakes":['+b','.join(t['lakes'])+b'],"rivers":['+b','.join(t['rivers'])+b']}'
        (dest/f'{key}.json.gz').write_bytes(gzip.compress(raw,compresslevel=6,mtime=0))
    manifest=dict(span=span,tiles=list(tiles),counts=counts,source='NVE Innsjødatabase + ELVIS, Kartverket N50, NLOD')
    (dest/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False)+'\n')
    print(counts)

if __name__=='__main__':
    fetch()
    build()
