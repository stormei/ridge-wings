"""Encode Kartverket NHM_DTM_25833 exportImage F32 TIFF into RG decimetres.

Export: bboxSR/imageSR 4326, size 2000x2000, rasterFunction None,
bbox 8.225994571534642,62.226016888250086,8.26456142846536,62.24398311174991.
Pixel centres cover local east/south -999.5..999.5 m, not the bbox edges.
Run: python build-bjorli-dtm1.py SOURCE.tif OUTPUT.png
"""
import sys
import numpy as np
from PIL import Image

height = np.asarray(Image.open(sys.argv[1]), dtype=np.float64)
assert height.shape == (2000, 2000), height.shape
assert np.isfinite(height).all() and height.min() > 0 and height.max() < 2500, 'Invalid/nodata elevation export'
encoded = np.rint(height * 10 + 1000).astype(np.uint16)
rgb = np.zeros((2000, 2000, 3), dtype=np.uint8)
rgb[:, :, 0] = encoded >> 8
rgb[:, :, 1] = encoded & 255
Image.fromarray(rgb).save(sys.argv[2], optimize=True)
print(f'Encoded 1 m grid: {height.min():.2f}..{height.max():.2f} m MSL')
