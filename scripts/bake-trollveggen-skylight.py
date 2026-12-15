"""Bake local horizon obstruction into the crest raster's unused blue channel."""
from math import cos, sin, tau, hypot, radians
from pathlib import Path

import numpy as np
from PIL import Image

path = Path(__file__).resolve().parents[1] / "public/terrain/trollveggen/crest-dtm.png"
rgb = np.array(Image.open(path).convert("RGB"))
height = (rgb[:, :, 0].astype(np.float32) * 256 + rgb[:, :, 1]) * .1
rows, cols = height.shape
east_step = 111320 * cos(radians(62.4835)) * .044 / cols
south_step = 111320 * .021 / rows
blocked = np.zeros_like(height)
for direction in range(16):
    angle = tau * direction / 16
    slope = np.zeros_like(height)
    for distance in (3, 6, 12, 24, 48, 96, 160):
        x = round(cos(angle) * distance / east_step)
        y = round(sin(angle) * distance / south_step)
        # Only use pairs inside the survey so distant edges never wrap around.
        near = np.s_[max(0, -y):min(rows, rows-y), max(0, -x):min(cols, cols-x)]
        far = np.s_[max(0, y):min(rows, rows+y), max(0, x):min(cols, cols+x)]
        rise = (height[far] - height[near]) / hypot(x*east_step, y*south_step)
        np.maximum(slope[near], rise, out=slope[near])
    blocked += slope**2 / (1 + slope**2)
rgb[:, :, 2] = np.rint(blocked * (255 / 16)).astype(np.uint8)
Image.fromarray(rgb).save(path)
