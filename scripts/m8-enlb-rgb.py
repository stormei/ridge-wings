"""Bake local ENLB survey colour from Kartverket project 6463. No height or contact import.
Usage: python3 scripts/m8-enlb-rgb.py <folder with 6463.vpc and .copc.laz> <local output>
Requires numpy, laspy[lazrs], pyproj and Pillow. Keep source and derivatives local.
"""
import hashlib
import json
import sys
from pathlib import Path

import laspy
import numpy as np
from PIL import Image
from pyproj import Transformer

folder, output = map(Path, sys.argv[1:])
output.mkdir(parents=True, exist_ok=True)
width = 4000
size = width * width
project = json.loads((folder / '6463.vpc').read_text())['features']
east, north = Transformer.from_crs(4326, 25832, always_xy=True).transform(8.245278, 62.235)
degrees = Transformer.from_crs(25832, 4326, always_xy=True)
scale = 111320 * np.cos(np.radians(62.235))
heights = np.full(size, -np.inf, dtype=np.float32)
pixels = np.zeros((size, 4), dtype=np.uint8)
files = {}
used = 0

for feature in project:
    a, b, _, c, d, _ = feature['properties']['proj:bbox']
    # Include the UTM meridian convergence around the 1 km square.
    if a >= east+512 or c <= east-512 or b >= north+512 or d <= north-512:
        continue
    path = folder / (feature['id'] + '.laz')
    if path.parent != folder:
        raise ValueError(feature['id'])
    files[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
    with laspy.open(path) as reader:
        if reader.header.point_count != feature['properties']['pc:count']:
            raise ValueError(path)
        for points in reader.chunk_iterator(500000):
            lon, lat = degrees.transform(np.asarray(points.x), np.asarray(points.y))
            x = np.floor((lon-8.245278)*scale*4 + width/2).astype(np.int32)
            z = np.floor((62.235-lat)*111320*4 + width/2).astype(np.int32)
            rgb = np.column_stack((points.red, points.green, points.blue))
            valid = (x>=0)&(z>=0)&(x<width)&(z<width)&np.any(rgb, axis=1)
            if not valid.any():
                continue
            index = (x+width*z)[valid]
            used += len(index)
            h = np.asarray(points.z, dtype=np.float32)[valid]
            # Top visible sample per cell, even across chunks and file boundaries.
            np.maximum.at(heights, index, h)
            winner = h == heights[index]
            at = index[winner]
            pixels[at, :3] = rgb[valid][winner] >> 8
            pixels[at, 3] = 255

pixels = pixels.reshape(width, width, 4)
valid = pixels[:, :, 3] != 0
coverage = float(valid.mean())
if coverage < .65:
    raise ValueError(f'Insufficient colour coverage {coverage}')
# Interpolate isolated gaps from immediate measured neighbours only.
# Larger holes stay transparent and reveal the normal provider at runtime.
padded = np.pad(pixels, ((1,1),(1,1),(0,0)))
r, c = np.where(~valid)
total = np.zeros((len(r), 4), dtype=np.uint16)
for i in range(3):
    for j in range(3):
        total += padded[r+i, c+j]
count = total[:, 3] // 255
ok = count >= 4
pixels[r[ok], c[ok], :3] = (total[ok, :3] // count[ok, None]).astype(np.uint8)
pixels[r[ok], c[ok], 3] = 255
image = output / 'ortho.png'
# Encode fully covered surveys without an alpha channel so the worker can
# prove that the provider underlay is redundant for interior tiles.
valid_fraction = float((pixels[:, :, 3] != 0).mean())
raster = Image.fromarray(pixels)
if valid_fraction == 1:
    raster = raster.convert('RGB')
raster.save(image, compress_level=2)
manifest = dict(version=1, site='ENLB', source='Kartverket Bilde Gudbrandsdal del1 2025, 6463, projected point RGB',
                epoch='2025', licence='Local survey evaluation only. Redistribution unverified.',
                attribution='© Kartverket · Bilde Gudbrandsdal del1 2025 · resampled point colours',
                stepM=.25, boundsEastSouthM=[-500,-500,500,500], image=image.name,
                sha256=hashlib.sha256(image.read_bytes()).hexdigest(), measuredFraction=coverage,
                validFraction=valid_fraction, pointCount=used)
print(manifest)
(output / 'ortho.json').write_text(json.dumps(dict(manifest, inputs=files), indent=2))
