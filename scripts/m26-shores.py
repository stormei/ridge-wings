"""Check coast tile gutters and ENLB land and water controls offline."""
from pathlib import Path
import json
import math
import numpy as np
from PIL import Image

root = Path('public/scenery/m26/coast')
meta = json.loads((root/'manifest.json').read_text())
def get(c,r):
    key = f'{c}-{r}'
    if key in meta['uniform']:
        return np.broadcast_to(np.uint8(meta['uniform'][key]),(2050,2050))
    return np.asarray(Image.open(root/(key+'.png')))
north = {}
count = 0
for r in range(meta['rows']):
    for c in range(meta['cols']):
        tile = get(c,r)
        if c:
            assert np.array_equal(tile[:,:2],last),(c,r,'west')
            count += 1
        if r:
            assert np.array_equal(tile[:2],north[c]),(c,r,'north')
            count += 1
        last = tile[:,-2:].copy()
        north[c] = tile[-2:].copy()
print(count,'matching edges')
def at(x,z):
    lon = 8.245278+x/(111320*math.cos(math.radians(62.235)))
    lat = 62.235-z/111320
    col,row = (lon-meta['west'])/.16,(meta['north']-lat)/.08
    return get(int(col),int(row))[1+int(row%1*2048),1+int(col%1*2048)]
assert at(0,0)==0 and at(67330,53500)==0
assert at(16164,-101291)==255 and at(-37093,-42079)==255
