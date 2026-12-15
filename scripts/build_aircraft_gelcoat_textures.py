"""Build tileable ASK 21 gelcoat normal and roughness maps with Blender.

Run with:
  blender --background --python scripts/build_aircraft_gelcoat_textures.py
"""

from pathlib import Path
import math

import bpy


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/textures/aircraft/ask21-gelcoat-height-source.png"
OUTPUT_NORMAL = ROOT / "public/textures/aircraft/ask21-gelcoat-normal.png"
OUTPUT_ROUGHNESS = ROOT / "public/textures/aircraft/ask21-gelcoat-roughness.png"
SIZE = 512


def save_rgba(name, path, pixels):
    image = bpy.data.images.new(name, width=SIZE, height=SIZE, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    image.pixels = pixels
    image.filepath_raw = str(path)
    image.file_format = "PNG"
    image.save()
    bpy.data.images.remove(image)


source = bpy.data.images.load(str(SOURCE), check_existing=False)
source.scale(SIZE, SIZE)
rgba = list(source.pixels)
height = [0.0] * (SIZE * SIZE)

# Remove the source image's broad tonal variation. Only its fine gelcoat weave
# and tiny maintenance marks should affect the aircraft surface normal.
for index in range(SIZE * SIZE):
    r, g, b = rgba[index * 4:index * 4 + 3]
    height[index] = r * 0.2126 + g * 0.7152 + b * 0.0722


def sample(x, y):
    return height[(y % SIZE) * SIZE + (x % SIZE)]


normal_pixels = []
roughness_pixels = []
for y in range(SIZE):
    for x in range(SIZE):
        local_mean = sum(sample(x + ox, y + oy) for oy in range(-2, 3) for ox in range(-2, 3)) / 25.0
        high = sample(x, y) - local_mean
        dx = (sample(x + 1, y) - sample(x - 1, y)) * 7.5
        dy = (sample(x, y + 1) - sample(x, y - 1)) * 7.5
        nx, ny, nz = -dx, -dy, 1.0
        length = math.sqrt(nx * nx + ny * ny + nz * nz)
        normal_pixels.extend((nx / length * 0.5 + 0.5, ny / length * 0.5 + 0.5, nz / length * 0.5 + 0.5, 1.0))
        roughness = max(0.17, min(0.34, 0.235 + abs(high) * 1.8))
        roughness_pixels.extend((roughness, roughness, roughness, 1.0))

save_rgba("ASK21_Gelcoat_Normal_512", OUTPUT_NORMAL, normal_pixels)
save_rgba("ASK21_Gelcoat_Roughness_512", OUTPUT_ROUGHNESS, roughness_pixels)
print(f"Saved {OUTPUT_NORMAL}")
print(f"Saved {OUTPUT_ROUGHNESS}")
