"""Convert Kartverket F32 export, bbox 6.87,62.55,7.53,62.81, to RG decimetres.
Usage: python build-molde-dtm.py /tmp/molde-dtm.tif
65535 marks missing data (runtime falls back to Mapzen).
"""
import numpy as np
from PIL import Image
import sys
h=np.asarray(Image.open(sys.argv[1]),dtype=np.float64)
assert h.shape==(4096,4096),h.shape
valid=np.isfinite(h)&(h>=-100)&(h<4000)
assert valid.mean()>.5,'Insufficient elevation coverage'
encoded=np.full(h.shape,65535,dtype=np.uint16)
encoded[valid]=np.rint(h[valid]*10+1000).astype(np.uint16)
rgb=np.zeros((*h.shape,3),dtype=np.uint8)
rgb[:,:,0]=encoded>>8;rgb[:,:,1]=encoded&255
Image.fromarray(rgb).save('public/scenery/molde/dtm.png',optimize=True)
print(f'Valid {valid.mean():.2%}; height {h[valid].min():.1f}..{h[valid].max():.1f}m')
