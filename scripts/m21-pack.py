#!/usr/bin/env python3
"""Build visual Kartverket Bjorli and Molde pack. See scripts/requirements-terrain.txt."""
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
# M25 includes all previous sheets plus a kilometre for blending.
def tiles():
    for i in range(-14, 14):
        for j in range(-14, 14):
            if math.hypot(max(0, abs(8*i+4)-4), max(0, abs(8*j+4)-4)) <= 106:
                yield i, j


# Separate service exports select different source data near (-48, 24) km.
# Read the three adjoining sheets from one raster, retaining shared nodes.
# M25 also needs a common export for the 98 mismatched nodes at z=-40 km.
BLOCK = {(-7, 2): (-7, 2), (-6, 2): (-7, 2), (-6, 3): (-7, 2),
         (12, -6): (12, -6), (12, -5): (12, -6)}


def source_path(index):
    i, j = index
    key = 'block_%d_%d' % BLOCK[index] if index in BLOCK else f'{i}_{j}'
    return CACHE/f'{key}.tif'


def download(index):
    i, j = index
    size = 1601 if index in BLOCK else 801
    path = source_path(index)
    key = path.stem
    if not path.exists():
        x, z = (8000*v for v in BLOCK.get(index,index))
        end = 10*size-5
        bbox = [LON+(x-5)/SCALE, LAT-(z+end)/111320, LON+(x+end)/SCALE, LAT-(z-5)/111320]
        params = dict(f='image', bbox=','.join(map(str, bbox)), bboxSR=4326, imageSR=4326,
                      size=f'{size},{size}', format='tiff', pixelType='F32',
                      renderingRule=json.dumps({'rasterFunction': 'None'}),
                      interpolation='RSP_BilinearInterpolation', adjustAspectRatio='false')
        for retry in range(4):
            try:
                url = SERVICE+'/exportImage?'+urllib.parse.urlencode(params)
                raw = subprocess.check_output(['curl', '-fsSL', '--max-time', '60', url])
                data = tifffile.imread(io.BytesIO(raw))
                if data.shape != (size,size) or data.dtype != np.float32:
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
    if index in BLOCK:
        bx, bz = BLOCK[index]
        row, col = (j-bz)*800, (i-bx)*800
        data = data[row:row+801, col:col+801]
    valid = np.isfinite(data) & (data >= -100) & (data <= 3000)
    field = np.full(data.shape, 65535, dtype=np.uint16)
    field[valid] = np.rint(data[valid]*10+1000).astype(np.uint16)
    return field


if __name__ == '__main__':
    CACHE.mkdir(exist_ok=True, parents=True)
    keys = list(tiles())
    print(len(keys), keys, flush=True)
    # Populate the shared file once before parallel reads.
    for origin in set(BLOCK.values()):
        download(origin)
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
        source_date = datetime.datetime.fromtimestamp(source_path((i,j)).stat().st_mtime, datetime.timezone.utc)
        manifest['tiles'].append(dict(ix=i, iz=j, file=path.name, retrieved=source_date.date().isoformat(),
                                      bytes=path.stat().st_size, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                                      minM=(int(field.min())-1000)/10, maxM=(int(field.max())-1000)/10))
    (OUTPUT/'manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False)+'\n')
