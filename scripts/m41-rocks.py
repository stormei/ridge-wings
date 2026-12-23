"""Build Bjorli rock masks offline. Run from the repository root."""
from pathlib import Path
from collections import Counter
import json
import math
import zlib

import numpy as np
from PIL import Image, ImageDraw

root = Path('public/terrain/alpine')
manifest = json.loads((root/'manifest.json').read_text())
sx = 111320 * math.cos(math.radians(manifest['lat']))
cache = Path('tmp/m41/rocks.jsonl')
cache.parent.mkdir(exist_ok=True, parents=True)
tags = dict(cliff=1, bare_rock=2, rock=3, stone=3, scree=4, shingle=5, gravel=5, blockfield=3)


def extract():
    import osmium
    reader = osmium.FileProcessor('tmp/m23/norway.osm.pbf', osmium.osm.NODE | osmium.osm.WAY)
    reader.with_locations('sparse_file_array').with_filter(
        osmium.filter.TagFilter(*[('natural', key) for key in tags]))
    with cache.with_suffix('.part').open('w') as f:
        for obj in reader:
            nodes = [obj] if obj.is_node() else obj.nodes
            if not len(nodes) or not all(n.location.valid() for n in nodes):
                continue
            if abs(nodes[0].lat-manifest['lat']) > 1.35 or abs(nodes[0].lon-manifest['lon']) > 2.7:
                continue
            pts = [(round((n.lon-manifest['lon'])*sx), round((manifest['lat']-n.lat)*111320)) for n in nodes]
            if any(math.hypot(x,z) <= 110000 for x,z in pts):
                print(json.dumps([obj.tags['natural'], pts]), file=f)
    cache.with_suffix('.part').replace(cache)


if not cache.exists():
    extract()
print(Counter(json.loads(row)[0] for row in cache.open()))

# Aggregate 64 native DEM cells and 16 WorldCover probes per 80 m pixel.
n = 2800
metres = (np.arange(n*4)+.5-n*2)*20
xx = np.floor((manifest['lon']+metres/sx)*3000).astype(int)
zz = np.floor((manifest['lat']-metres/111320)*6000).astype(int)
land = np.zeros((n*4,n*4), np.uint8)
for i in np.unique(xx//1500):
    for j in np.unique(zz//1500):
        path = Path(f'public/vegetation/region/{i}_{j}.bin')
        if path.exists():
            data = np.frombuffer(zlib.decompress(path.read_bytes()), np.uint8).reshape(1500,750)
            row,col = np.ix_(zz//1500==j,xx//1500==i)
            u = xx[col]%1500
            land[row,col] = (data[1499-zz[row]%1500,u//2] >> ((u%2)*4)) & 15


def fraction(mask):
    return mask.reshape(n,4,n,4).mean(axis=(1,3), dtype=np.float32)


bare = fraction(land == 6)
open_land = bare+fraction((land == 11) | (land == 3))
valid = fraction(land != 0) == 1
del land
weights = np.zeros((n,n,4), np.float32)
covered = np.zeros((n,n), bool)
for tile in manifest['tiles']:
    x,z = (tile['ix']+14)*100,(tile['iz']+14)*100
    p = np.asarray(Image.open(root/tile['file']))
    raw = p[:,:,0].astype(np.float32)*256+p[:,:,1]
    assert raw.shape == (801,801) and np.all(raw != 65535)
    slope = np.hypot(np.diff(raw,axis=0)[:,:800],np.diff(raw,axis=1)[:800,:])/100
    cells = slope.reshape(100,8,100,8)
    axis = (1,3)
    cliff = (cells > 1.15).mean(axis=axis)
    scree = ((cells > .42) & (cells < .86)).mean(axis=axis)
    rough = np.clip((cells.std(axis=axis)-.04)*5,0,1)
    flat = (cells < .24).mean(axis=axis)
    high = np.clip((raw[:800:8,:800:8]-9000)/4000,0,1)
    pos = np.s_[z:z+100,x:x+100]
    b = bare[pos]
    weights[pos] = np.stack([
        cliff*open_land[pos],
        b*high*(.18+.46*rough)*(1-cliff),
        b*scree*(.42+.34*rough),
        b*flat*(1-rough)*.26
    ], axis=2)
    covered[pos] = True

# Keep explicit rock evidence separate from terrain proxies until encoding.
# Open ways are lines, never implicitly closed across a valley.
layers = {k: Image.new('L',(n,n)) for k in set(tags.values())}
draw = {k: ImageDraw.Draw(v) for k,v in layers.items()}
for row in cache.open():
    key, pts = json.loads(row)
    k = tags[key]
    points = [(int(x/80+n/2),int(z/80+n/2)) for x,z in pts]
    if len(points)==1:
        draw[k].point(points[0],255)
    elif k!=1 and len(pts)>3 and pts[0]==pts[-1]:
        draw[k].polygon(points,255)
    else:
        draw[k].line(points,255)
for k, channel in [(1,0),(3,1),(4,2),(5,3)]:
    strength = .48+.52*open_land
    weights[:,:,channel] = np.maximum(weights[:,:,channel],(np.asarray(layers[k])>0)*strength)
bedrock = np.asarray(layers[2])>0
weights[:,:,0] = np.maximum(weights[:,:,0],bedrock*open_land*.6)
radius = np.hypot(metres[2::4,None]-10, metres[None,2::4]-10)
inside = radius <= 105080
assert np.all((covered & valid)[inside])
weights *= np.clip((106000-radius)/900,0,1)[:,:,None]
packed = np.rint(weights*15).astype(np.uint8)*17
out = Path('public/terrain/bjorli-rock.bin')
out.write_bytes(zlib.compress(packed.tobytes(),9))
print('cells',inside.sum(),'active',np.count_nonzero(packed[inside],axis=0),'bytes',out.stat().st_size)
