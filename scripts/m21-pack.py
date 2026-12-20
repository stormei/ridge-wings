#!/usr/bin/env python3
"""Build visual Kartverket corridor pack. See scripts/requirements-terrain.txt."""
import concurrent.futures
import datetime
import hashlib
import io
import json
import math
from pathlib import Path
import subprocess
import time
import urllib.parse

import numpy as np
from PIL import Image
import tifffile

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT/'tmp/m21-nhm'
OUTPUT = ROOT/'public/terrain/alpine'
SERVICE = 'https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer'
LAT, LON = 62.235, 8.245278
SCALE = 111320 * math.cos(math.radians(LAT))
ROUTE = [(0, 0), (-12, -13), (-25, -29), (-30, -37), (-40, -43), (-55, -54)]


def tiles():
    samples = np.concatenate([np.linspace(a, b, 301) for a, b in zip(ROUTE, ROUTE[1:])])
    for i in range(-9, 2):
        for j in range(-9, 2):
            distance = np.maximum(0, np.abs(samples - [8*i+4, 8*j+4]) - 4)
            if np.linalg.norm(distance, axis=1).min() <= 7.05 or (i == -1 and j in (-6, -5)):
                yield i, j


def download(index):
    i, j = index
    key = f'{i}_{j}'
    path = CACHE/f'{key}.tif'
    if not path.exists():
        x, z = 8000*i, 8000*j
        bbox = [LON+(x-5)/SCALE, LAT-(z+8005)/111320, LON+(x+8005)/SCALE, LAT-(z-5)/111320]
        params = dict(f='image', bbox=','.join(map(str, bbox)), bboxSR=4326, imageSR=4326,
                      size='801,801', format='tiff', pixelType='F32',
                      renderingRule=json.dumps({'rasterFunction': 'None'}),
                      interpolation='RSP_BilinearInterpolation', adjustAspectRatio='false')
        for retry in range(4):
            try:
                url = SERVICE+'/exportImage?'+urllib.parse.urlencode(params)
                raw = subprocess.check_output(['curl', '-fsSL', '--max-time', '60', url])
                data = tifffile.imread(io.BytesIO(raw))
                if data.shape != (801,801) or data.dtype != np.float32:
                    raise ValueError('Unexpected raster format')
                path.write_bytes(raw)
                print(key, 'received', flush=True)
                break
            except Exception as error:
                print(key, error, flush=True)
                if retry == 3:
                    raise
                time.sleep(2**retry)
    data = tifffile.imread(path)
    valid = np.isfinite(data) & (data >= -100) & (data <= 3000)
    field = np.full(data.shape, 65535, dtype=np.uint16)
    field[valid] = np.rint(data[valid]*10+1000).astype(np.uint16)
    return field


if __name__ == '__main__':
    CACHE.mkdir(exist_ok=True, parents=True)
    keys = list(tiles())
    print(len(keys), keys, flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        fields = dict(zip(keys, pool.map(download, keys)))
    OUTPUT.mkdir(exist_ok=True, parents=True)
    manifest = dict(source=SERVICE, attribution='© Kartverket NHM, CC BY 4.0',
                    license='https://creativecommons.org/licenses/by/4.0/',
                    processing='Bilinear EPSG:4326 export, local east/south grid, north first. RG big-endian decimetres + 1000, 65535 reserved for void.',
                    lat=LAT, lon=LON, span=8000, step=10, size=801, tiles=[])
    for (i, j), field in fields.items():
        if (field == 65535).any():
            raise ValueError(f'Unexpected missing height in {i}_{j}')
        # ArcGIS can return slightly different floats at coincident centres.
        # Match shared nodes after quantization, reject larger discontinuities.
        for key, edge, other in [((i-1,j), (slice(None),0), (slice(None),-1)),
                                 ((i,j-1), (0,slice(None)), (-1,slice(None)))]:
            if key in fields:
                shared = fields[key][other]
                if np.max(np.abs(field[edge].astype(int)-shared)) > 1:
                    raise ValueError(f'Edge differs by more than one decimetre near {key}')
                field[edge] = shared
        rgb = np.zeros((801,801,3), dtype=np.uint8)
        rgb[:,:,0], rgb[:,:,1] = field >> 8, field & 255
        path = OUTPUT/f'{i}_{j}.png'
        Image.fromarray(rgb).save(path, compress_level=6)
        source_date = datetime.datetime.fromtimestamp((CACHE/f'{i}_{j}.tif').stat().st_mtime, datetime.timezone.utc)
        manifest['tiles'].append(dict(ix=i, iz=j, file=path.name, retrieved=source_date.date().isoformat(),
                                      bytes=path.stat().st_size, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                                      minM=(int(field.min())-1000)/10, maxM=(int(field.max())-1000)/10))
    (OUTPUT/'manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False)+'\n')
