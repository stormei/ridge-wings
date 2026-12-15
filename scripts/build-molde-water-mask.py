"""Rasterise directed OSM coastlines: land is left, sea is right.
Usage: python3 scripts/build-molde-water-mask.py overpass.json
Writes a lossless water mask from the existing ODbL source; requires NumPy.
"""
import json, sys, struct, zlib, bisect
import numpy as np
from pathlib import Path

data=json.loads(Path(sys.argv[1]).read_text())
segments=[]
for way in data['elements']:
    points=way.get('geometry',[])
    for a,b in zip(points,points[1:]):
        if a['lat']!=b['lat']:
            segments.append((a['lon'],a['lat'],b['lon'],b['lat']))
if not segments: raise ValueError('No coastline segments retrieved')
west,south,east,north=6.87,62.55,7.53,62.81
size=8192
coordinates=np.array(segments)
ax,ay,bx,by=coordinates.T
low=np.minimum(ay,by);high=np.maximum(ay,by)
rows=[]
for y in range(size):
    coverage=np.zeros(size,dtype=np.float64)
    # Four latitude samples plus exact horizontal pixel coverage. No erosion:
    # erosion retreats the water by tens of metres and exposes a dark fringe.
    for sub in range(4):
        lat=north-(y+(sub+.5)/4)*(north-south)/size
        active=(low<=lat)&(lat<high)
        crossings=sorted(zip((ax[active]+(lat-ay[active])*(bx[active]-ax[active])/(by[active]-ay[active])).tolist(),(by[active]>ay[active]).tolist()))
        if not crossings: raise ValueError(f'No coastline crossing at latitude {lat}')
        boundaries=[west]+[lon for lon,_ in crossings if west<lon<east]+[east]
        xs=[c[0] for c in crossings]
        for left,right in zip(boundaries,boundaries[1:]):
            i=bisect.bisect_right(xs,(left+right)/2)
            water=not crossings[i][1] if i<len(crossings) else crossings[-1][1]
            if not water: continue
            a=(left-west)/(east-west)*size;b=(right-west)/(east-west)*size
            start=max(0,int(a));end=min(size,int(b)+1)
            x=np.arange(start,end)
            coverage[start:end]+=np.maximum(0,np.minimum(b,x+1)-np.maximum(a,x))*.25
    rows.append(np.rint(np.clip(coverage,0,1)*255).astype(np.uint8).tobytes())
raw=bytearray()
for y in range(size):
    raw.append(0)
    raw.extend(rows[y])
def chunk(kind,payload):
    return struct.pack('>I',len(payload))+kind+payload+struct.pack('>I',zlib.crc32(kind+payload)&0xffffffff)
png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,0,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b'')
out=Path('public/scenery/molde');out.mkdir(parents=True,exist_ok=True)
(out/'water-mask.png').write_bytes(png)
print(f'{len(segments)} segments, {len(png)} mask bytes; bounds {west,south,east,north}')
