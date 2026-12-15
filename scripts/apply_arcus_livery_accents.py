"""python scripts/apply_arcus_livery_accents.py (Pillow and NumPy).
Updates only the unused alpha channel of the existing finish atlas.
"""
from pathlib import Path
import sys, json
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from arcus_livery_accents import livery_mask
path=ROOT/'public/textures/aircraft/arcus-s/surface-contact-finish.png'
image=Image.open(path).convert('RGBA');w,h=image.size
pixels=np.array(image).copy()
# PNG scanlines are top-down; bake/GLSL coordinates are bottom-up.
pixels[:,:,3]=np.rint(np.flipud(livery_mask(w,h))*255).astype(np.uint8)
Image.fromarray(pixels).save(path)
print(json.dumps({'atlas':[w,h],'accentTexels':int((pixels[:,:,3]>25).sum()),'newTextures':0,'newTriangles':0}))
