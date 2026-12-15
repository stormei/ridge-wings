"""Check tile seams and agreement with the accepted Molde mask."""
import json
from functools import lru_cache
from pathlib import Path
from PIL import Image
import numpy as np
p=Path('public/scenery/molde-longflight');m=json.loads((p/'manifest.json').read_text());s=m['size']
@lru_cache(maxsize=32)
def tile(c,r):
 return np.asarray(Image.open(p/f'{c}-{r}.png'))
for r in range(m['rows']):
 for c in range(m['cols']):
  a=tile(c,r);assert a.shape==(s+2,s+2)
  if c+1<m['cols']:assert np.array_equal(a[:,-2:],tile(c+1,r)[:,:2]),(c,r,'east seam')
  if r+1<m['rows']:assert np.array_equal(a[-2:,:],tile(c,r+1)[:2,:]),(c,r,'south seam')
old=np.asarray(Image.open('public/scenery/molde/water-mask.png'));errors=0;count=0
for lat in np.linspace(62.551,62.809,300):
 for lon in np.linspace(6.871,7.529,300):
  x=(lon-m['west'])/(m['east']-m['west'])*m['cols'];y=(m['north']-lat)/(m['north']-m['south'])*m['rows'];c=int(x);r=int(y)
  new=tile(c,r)[1+int((y-r)*s),1+int((x-c)*s)]
  previous=old[int((62.81-lat)/.26*8192),int((lon-6.87)/.66*8192)]
  errors+=int((new>=128)!=(previous>=128));count+=1
assert errors/count<.005,(errors,count)
print(f"{m['cols']*m['rows']} tiles: exact gutter continuity; Molde agreement {100*(1-errors/count):.4f}% ({count} samples)")
