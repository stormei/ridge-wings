"""Build an ENLB-centred atmospheric surface from the M25 and M14 packs."""
from pathlib import Path
import json
import zlib
import numpy as np
from PIL import Image

root = Path('public/terrain/alpine')
cover = Path('public/vegetation/region')
manifest = json.loads((root/'manifest.json').read_text())
n = 2240
metres = (np.arange(n) + .5 - n/2)*100
height = np.full((n,n),4095,dtype=np.uint16)
for tile in manifest['tiles']:
    x,z = (tile['ix']+14)*80,(tile['iz']+14)*80
    p = np.asarray(Image.open(root/tile['file']))[:800,:800]
    raw = p[:,:,0].astype(np.uint16)*256+p[:,:,1]
    assert np.all(raw != 65535),tile['file']
    # Mean of 100 ten-metre nodes per cell, centred 5 m NW of cell centre.
    mean = raw.reshape(80,10,80,10).mean(axis=(1,3))
    height[z:z+80,x:x+80] = np.maximum(0,np.rint((mean-1000)*.1))
xx = np.floor((manifest['lon']+metres/(111320*np.cos(np.deg2rad(manifest['lat']))))*3000).astype(int)
zz = np.floor((manifest['lat']-metres/111320)*6000).astype(int)
land = np.zeros_like(height)
for i in np.unique(xx//1500):
    for j in np.unique(zz//1500):
        file = cover/f'{i}_{j}.bin'
        if not file.exists():
            continue
        data = np.frombuffer(zlib.decompress(file.read_bytes()),dtype=np.uint8).reshape(1500,750)
        row,col = np.ix_(zz//1500==j,xx//1500==i)
        u = xx[col]%1500
        land[row,col] = (data[1499-zz[row]%1500,u//2] >> ((u%2)*4)) & 15
inside = np.hypot(metres[:,None],metres[None,:])<=106000
assert np.all(height[inside]<4095)
assert np.all(land<=11) and np.all(land[inside]>0)
packed = (height | (land<<12)).astype('<u2')
out = Path('public/terrain/bjorli-air.bin')
out.write_bytes(zlib.compress(packed.tobytes(),9))
print(out.stat().st_size, np.bincount(land[inside]))
