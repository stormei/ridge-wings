"""Re-estimate only missing NVE levels from M25 terrain inside each polygon."""
import gzip
import json
import math
from functools import lru_cache
from pathlib import Path
from statistics import median

import numpy as np
from PIL import Image
from shapely.geometry import Polygon, Point

@lru_cache(maxsize=16)
def field(i,j):
    path = Path(f'public/terrain/alpine/{i}_{j}.png')
    if path.exists():
        rgb = np.asarray(Image.open(path),dtype=np.int32)
        return (256*rgb[:,:,0]+rgb[:,:,1]-1000)/10

def sample(x,z):
    i,j = math.floor(x/8000),math.floor(z/8000)
    tile = field(i,j)
    if tile is not None:
        return float(tile[round(z/10)-800*j,round(x/10)-800*i])

levels = {}
seen = set()
for i in range(-6,6):
    for j in range(-6,6):
        with gzip.open(f'public/scenery/m14/{i}_{j}.json.gz') as f:
            data = json.load(f)
        for lake in data['lakes']:
            key = lake['id']
            if not lake.get('estimated') or key in seen:
                continue
            seen.add(key)
            poly = max((Polygon(p['outer'],p['holes']) for p in lake['polygons']), key=lambda p:p.area)
            if poly.is_empty or poly.distance(Point(0,0))>105000:
                continue
            # Avoid sampling a steep bank or an island. Fall back to the
            # previous estimate when a narrow pond has too few interior nodes.
            inner = poly.buffer(-5)
            if inner.is_empty:
                continue
            a,b,c,d = inner.bounds
            step = 10*max(1,math.ceil(max(c-a,d-b)/22/10))
            values = [sample(x,z) for x in range(10*math.ceil(a/10),math.ceil(c),step)
                      for z in range(10*math.ceil(b/10),math.ceil(d),step) if inner.contains(Point(x,z))]
            valid = [v for v in values if v is not None]
            if len(valid)>=3:
                levels[key] = max(0,round(median(valid),1))
out = Path('public/scenery/m26')
out.mkdir(parents=True,exist_ok=True)
(out/'levels.json').write_text(json.dumps(levels,sort_keys=True,separators=(',',':'))+'\n')
print(len(levels),'estimated lake levels')
