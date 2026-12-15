#!/usr/bin/env python3
"""Download free Kartverket NHM terrain as bounded, resumable simulator tiles.
Requires scripts/requirements-terrain.txt. No aerial photography is downloaded.
Pipeline: build-norway-terrain.py, finalize-norway-terrain.py SITE,
stitch-norway-terrain.py SITE, then audit-norway-terrain.py.
The TIFF reader must remain tifffile: Pillow misdecodes some NHM float tiles.
"""
import argparse, concurrent.futures, datetime, hashlib, io, json, math, time, urllib.parse, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
import tifffile

SERVICE = 'https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer'
SITES = {'voss': (60.6381, 6.4998), 'starmoen': (60.8790, 11.6720)}
ROOT = Path(__file__).resolve().parents[1] / 'public/terrain'

def request(url):
    with urllib.request.urlopen(url, timeout=180) as response:
        return response.read()

def export(site, name, east, south, span, step):
    lat, lon = SITES[site]
    factor = 111320 * math.cos(math.radians(lat))
    size = round(span / step) + 1
    # Expand bbox half a sample so pixel centres are exact shared edge nodes.
    bbox = [lon+(east-step/2)/factor, lat-(south+span+step/2)/111320,
            lon+(east+span+step/2)/factor, lat-(south-step/2)/111320]
    params = dict(f='json', bbox=','.join(map(str,bbox)), bboxSR=4326, imageSR=4326,
                  size=f'{size},{size}', format='tiff', pixelType='F32',
                  renderingRule=json.dumps({'rasterFunction':'None'}),
                  interpolation='RSP_BilinearInterpolation', adjustAspectRatio='false')
    dest = ROOT/site/f'{name}.png'
    meta = dest.with_suffix('.json')
    if dest.exists() and meta.exists():
        saved = json.loads(meta.read_text())
        if saved.get('decoder')=='tifffile' and hashlib.sha256(dest.read_bytes()).hexdigest() == saved['sha256']:
            return saved
    for attempt in range(5):
        try:
            params['_requestTime'] = time.time_ns()
            info = json.loads(request(SERVICE+'/exportImage?'+urllib.parse.urlencode(params)))
            if 'error' in info: raise ValueError(info['error'])
            raw = request(info['href'])
            data = np.asarray(tifffile.imread(io.BytesIO(raw)), dtype=np.float32)
            if data.shape != (size,size): raise ValueError(f'Unexpected size {data.shape}')
            valid = np.isfinite(data) & (data >= -100) & (data <= 3000)
            encoded = np.full(data.shape, 65535, dtype=np.uint16)
            encoded[valid] = np.rint(data[valid]*10+1000).astype(np.uint16)
            rgb = np.zeros((*data.shape,3),dtype=np.uint8)
            rgb[:,:,0] = encoded >> 8
            rgb[:,:,1] = encoded & 255
            dest.parent.mkdir(parents=True,exist_ok=True)
            temp = dest.with_suffix(f'.{time.time_ns()}.tmp.png')
            Image.fromarray(rgb).save(temp,compress_level=6)
            temp.replace(dest)
            values = data[valid]
            result = dict(decoder='tifffile',id=name,east=east,south=south,span=span,step=step,size=size,
                          file=dest.name,validSamples=int(valid.sum()),missingSamples=int((~valid).sum()),
                          minM=float(values.min()) if values.size else None,
                          maxM=float(values.max()) if values.size else None,
                          sha256=hashlib.sha256(dest.read_bytes()).hexdigest(),bytes=dest.stat().st_size,
                          bbox=bbox,source=SERVICE,retrieved=datetime.datetime.now(datetime.timezone.utc).isoformat())
            meta.write_text(json.dumps(result,indent=2)+'\n')
            print(f'{site} {name}: {result["bytes"]//1024} KiB, missing {result["missingSamples"]}',flush=True)
            return result
        except Exception as error:
            print(f'{site} {name} attempt {attempt+1}: {error}',flush=True)
            if attempt == 4: raise
            time.sleep(2**attempt)

def build(site,workers):
    folder=ROOT/site
    folder.mkdir(parents=True,exist_ok=True)
    # 280 km square: 120 km flight radius plus 20 km terrain margin.
    jobs=[(site,f'{x}_{y}',x*20000,y*20000,20000,10) for y in range(-7,7) for x in range(-7,7)]
    overview=export(site,'overview-100m',-140000,-140000,280000,100)
    jobs.sort(key=lambda j:(j[2]+10000)**2+(j[3]+10000)**2)
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        tiles=list(pool.map(lambda args:export(*args),jobs))
    detail=export(site,'airfield-1m',-2000,-2000,4000,1)
    manifest=dict(version=1,site=site,lat=SITES[site][0],lon=SITES[site][1],
                  flightRadiusM=120000,halfExtentM=140000,tileSpanM=20000,stepM=10,
                  heightOffsetDm=1000,nodata=65535,license='CC-BY-4.0',attribution='© Kartverket',
                  source=SERVICE,terms='https://www.kartverket.no/api-og-data/vilkar-for-bruk',
                  notes='10 m resampling of NHM terrain; 4 km airfield patch at 1 m. Missing source samples retain Mapzen fallback (sea, foreign territory or source gaps). Sampling precision is not survey accuracy.',
                  tiles=tiles,detail=detail,overview=overview)
    (folder/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(f'{site}: COMPLETE, {len(tiles)} regional tiles + airfield detail',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sites',nargs='+',choices=SITES,default=list(SITES))
    parser.add_argument('--workers',type=int,default=3)
    args=parser.parse_args()
    for site in args.sites: build(site,max(1,min(args.workers,4)))
