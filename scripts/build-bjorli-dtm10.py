#!/usr/bin/env python3
"""Build a compact, browser-readable Bjorli height field from Kartverket DTM10.

The source TIFFs use EPSG:25833. The output PNG stores the height in decimetres
across the red/high and green/low channels. It is sampled on the simulator's
local east/south grid, so the runtime lookup is deliberately inexpensive.
"""

import math
import sys
from pathlib import Path

from PIL import Image


LAT = 62.235
LON = 8.245278
HALF_EXTENT_M = 8000
STEP_M = 10
OFFSET_DM = 1000


def utm33(lat_deg, lon_deg):
    a = 6378137.0
    f = 1 / 298.257222101
    k0 = 0.9996
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    lat = math.radians(lat_deg)
    lon = math.radians(lon_deg)
    lon0 = math.radians(15)
    n = a / math.sqrt(1 - e2 * math.sin(lat) ** 2)
    t = math.tan(lat) ** 2
    c = ep2 * math.cos(lat) ** 2
    aa = math.cos(lat) * (lon - lon0)
    m = a * (
        (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * lat
        - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * math.sin(2 * lat)
        + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * math.sin(4 * lat)
        - 35 * e2**3 / 3072 * math.sin(6 * lat)
    )
    east = 500000 + k0 * n * (aa + (1 - t + c) * aa**3 / 6 + (5 - 18 * t + t**2 + 72 * c - 58 * ep2) * aa**5 / 120)
    north = k0 * (m + n * math.tan(lat) * (aa**2 / 2 + (5 - t + 9 * c + 4 * c**2) * aa**4 / 24 + (61 - 58 * t + t**2 + 600 * c - 330 * ep2) * aa**6 / 720))
    return east, north


def source(path):
    image = Image.open(path)
    tie = image.tag_v2[33922]
    scale = image.tag_v2[33550]
    return image, image.load(), tie[3], tie[4], scale[0], scale[1]


def bilinear(src, east, north):
    image, pixels, origin_e, origin_n, dx, dy = src
    x = (east - origin_e) / dx
    y = (origin_n - north) / dy
    x0 = max(0, min(image.width - 2, int(math.floor(x))))
    y0 = max(0, min(image.height - 2, int(math.floor(y))))
    sx, sy = x - x0, y - y0
    a = pixels[x0, y0] * (1 - sx) + pixels[x0 + 1, y0] * sx
    b = pixels[x0, y0 + 1] * (1 - sx) + pixels[x0 + 1, y0 + 1] * sx
    return a * (1 - sy) + b * sy


def main():
    if len(sys.argv) != 4:
        raise SystemExit("usage: build-bjorli-dtm10.py WEST.tif EAST.tif OUTPUT.png")
    west, east = source(sys.argv[1]), source(sys.argv[2])
    output = Path(sys.argv[3])
    output.parent.mkdir(parents=True, exist_ok=True)
    size = HALF_EXTENT_M * 2 // STEP_M + 1
    image = Image.new("RGB", (size, size))
    out = image.load()
    cos_lat = math.cos(math.radians(LAT))
    for row in range(size):
        z = -HALF_EXTENT_M + row * STEP_M
        lat = LAT - z / 111320
        for col in range(size):
            x = -HALF_EXTENT_M + col * STEP_M
            lon = LON + x / (111320 * cos_lat)
            utm_e, utm_n = utm33(lat, lon)
            src = west if utm_e < 149800 else east
            height_dm = max(0, min(65535, round(bilinear(src, utm_e, utm_n) * 10 + OFFSET_DM)))
            out[col, row] = (height_dm >> 8, height_dm & 255, 0)
    image.save(output, optimize=True)
    print(f"wrote {output} ({size}x{size}, {STEP_M} m, +/-{HALF_EXTENT_M} m)")


if __name__ == "__main__":
    main()
