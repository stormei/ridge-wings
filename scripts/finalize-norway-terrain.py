#!/usr/bin/env python3
"""Fill NHM source gaps from free Mapzen terrain and verify regional packages."""
import argparse, concurrent.futures, hashlib, importlib.util, io, json, math, time, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
spec=importlib.util.spec_from_file_location('builder',Path(__file__).with_name('build-norway-terrain.py'))
builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)
CACHE=Path('/tmp/flightsim-mapzen-infill');CACHE.mkdir(exist_ok=True)

def mapzen(tx,ty,z=11):
    path=CACHE/f'{z}-{tx}-{ty}.png'
    if not path.exists():
        for attempt in range(5):
            try:
                path.write_bytes(builder.request(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png'))
                break
            except Exception:
                if attempt==4:raise
                time.sleep(2**attempt)
    rgb=np.asarray(Image.open(path),dtype=np.float32)
    return rgb[:,:,0]*256+rgb[:,:,1]+rgb[:,:,2]/256-32768

def fill(site,meta_path):
    meta=json.loads(meta_path.read_text())
    if meta.get('decoder')!='tifffile':raise ValueError(f'Unverified source decoder: {meta_path}')
    if meta.get('fallbackChecked'):return
    if not meta['missingSamples'] and site!='starmoen':return
    path=meta_path.with_suffix('.png')
    rgb=np.array(Image.open(path));encoded=rgb[:,:,0].astype(np.uint16)*256+rgb[:,:,1]
    rows,cols=np.where((encoded==65535)|((encoded==1000)&(rgb[:,:,2]==0) if site=='starmoen' else False))
    if not len(rows):return
    lat,lon=builder.SITES[site]
    lats=lat-(meta['south']+rows*meta['step'])/111320
    lons=lon+(meta['east']+cols*meta['step'])/(111320*math.cos(math.radians(lat)))
    n=2**11;xs=(lons+180)/360*n;ys=(1-np.arcsinh(np.tan(np.radians(lats)))/math.pi)/2*n
    tx=np.floor(xs).astype(int);ty=np.floor(ys).astype(int)
    heights=np.zeros(len(rows),dtype=np.float32)
    keys=np.unique(np.stack([tx,ty],axis=1),axis=0)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        grids=list(pool.map(lambda key:mapzen(*key),keys))
    for (x,y),grid in zip(keys,grids):
        mask=(tx==x)&(ty==y)
        px=np.clip((xs[mask]-x)*256-.5,0,255);py=np.clip((ys[mask]-y)*256-.5,0,255)
        ix=np.minimum(254,px.astype(int));iy=np.minimum(254,py.astype(int));fx=px-ix;fy=py-iy
        heights[mask]=(grid[iy,ix]*(1-fx)+grid[iy,ix+1]*fx)*(1-fy)+(grid[iy+1,ix]*(1-fx)+grid[iy+1,ix+1]*fx)*fy
    if not np.isfinite(heights).all() or np.any((heights < -12000)|(heights>3000)):raise ValueError('Invalid fallback heights')
    heights=np.maximum(heights,0) # Global bathymetry becomes the simulator sea surface.
    values=np.rint(heights*10+1000).astype(np.uint16)
    rgb[rows,cols,0]=values>>8;rgb[rows,cols,1]=values&255
    # Blue marks fallback source; RG is still lossless decimetre elevation.
    rgb[rows,cols,2]=255
    Image.fromarray(rgb).save(path,compress_level=6)
    meta['kartverketMissingSamples']=meta['missingSamples'];meta['fallbackSamples']=int(np.count_nonzero(rgb[:,:,2]));meta['missingSamples']=0;meta['fallbackChecked']=True
    meta['fallbackSource']='Mapzen Terrain Tiles / AWS Open Data, z11 (~37 m sample spacing at these latitudes)'
    meta['minM']=min(meta['minM'] if meta['minM'] is not None else 3000,float(heights.min()))
    meta['maxM']=max(meta['maxM'] if meta['maxM'] is not None else -100,float(heights.max()))
    meta['sha256']=hashlib.sha256(path.read_bytes()).hexdigest();meta['bytes']=path.stat().st_size
    meta_path.write_text(json.dumps(meta,indent=2)+'\n')
    print(f'{site} {meta["id"]}: filled {len(rows)} samples',flush=True)

def finalize(site):
    folder=builder.ROOT/site
    for meta in sorted(folder.glob('*.json')):
        if meta.name!='manifest.json':fill(site,meta)
    files={p.stem:json.loads(p.read_text()) for p in folder.glob('*.json') if p.name!='manifest.json'}
    required={f'{x}_{y}' for x in range(-7,7) for y in range(-7,7)}
    missing=required-files.keys()
    if missing:raise ValueError(f'{site}: still missing {len(missing)} tiles')
    for name in ['overview-100m','airfield-1m']:
        if name not in files:raise ValueError(f'Missing {name}')
    for meta in files.values():
        p=folder/meta['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==meta['sha256']
        assert meta['missingSamples']==0
    manifest=dict(version=1,site=site,lat=builder.SITES[site][0],lon=builder.SITES[site][1],flightRadiusM=120000,
        halfExtentM=140000,tileSpanM=20000,stepM=10,heightOffsetDm=1000,nodata=65535,
        license='CC-BY-4.0 (Kartverket); Mapzen source licenses apply to marked fallback samples',
        attribution='© Kartverket; Mapzen / AWS Open Data (fallback)',source=builder.SERVICE,
        terms='https://www.kartverket.no/api-og-data/vilkar-for-bruk',
        notes='10 m NHM resampling; 4 km airfield patch at 1 m; 100 m overview. Blue=255 marks Mapzen fallback. Starmoen zero elevations are checked against Mapzen because NHM returns zero beyond its national coverage. Bathymetry is clamped to sea level. Pixel spacing and 0.1 m encoding are not accuracy claims.',
        tiles=[files[name] for name in sorted(required)],detail=files['airfield-1m'],overview=files['overview-100m'])
    (folder/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(f'{site}: VERIFIED complete 280 km square, no unfilled samples',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('sites',nargs='+',choices=builder.SITES);args=parser.parse_args()
    for site in args.sites:finalize(site)
