"""Fit simple gables to NHM first returns inside ENLB footprints. Run from repo root."""
import json
import math
from pathlib import Path
import subprocess
import urllib.parse

import numpy as np
from PIL import Image
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree

root = Path('tmp/bjorli-roofs')
root.mkdir(exist_ok=True, parents=True)
homes = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    """import {BJORLI_VEGETATION_EXCLUSIONS as d} from './src/scenery/bjorli/bjorli-vegetation-exclusions.js';
    console.log(JSON.stringify(d.structures));"""]))
cache = {}


def raster(mode, x, z):
    path = root / f'{mode}{x}_{z}.tif'
    if not path.exists():
        sx = 111320 * math.cos(math.radians(62.235))
        bbox = [8.245278+(x-851)/sx, 62.235-(z+851)/111320,
                8.245278+(x+851)/sx, 62.235-(z-851)/111320]
        params = dict(f='image', bbox=','.join(map(str, bbox)), bboxSR=4326,
                      imageSR=4326, size='1702,1702', format='tiff', pixelType='F32',
                      renderingRule='{"rasterFunction":"None"}',
                      interpolation='RSP_BilinearInterpolation', adjustAspectRatio='false')
        url = f'https://hoydedata.no/arcgis/rest/services/NHM_{mode}_25833/ImageServer/exportImage?'
        subprocess.run(['curl', '--retry', '2', '-fsSL', url+urllib.parse.urlencode(params),
                        '-o', str(path)], check=True)
    return np.asarray(Image.open(path))


def fit(x, z, w, d, angle, _):
    a, b = (math.floor(t/1600)*1600+800 for t in (x, z))
    if a not in (-2400, -800, 800) or b not in (-4000, -2400, -800) or (a, b) == (800, -4000):
        return
    if min(w, d) < 4 or max(w, d) > 70:
        return
    if (a, b) not in cache:
        cache[a, b] = raster('DOM', a, b)-raster('DTM', a, b)
    # Sample each actual pixel once. Ignore the mixed ground/roof perimeter.
    r = math.ceil(math.hypot(w, d)/2)
    u, v = x-a+850.5, z-b+850.5
    rows, cols = np.mgrid[round(v)-r:round(v)+r+1, round(u)-r:round(u)+r+1]
    c, s = math.cos(angle), math.sin(angle)
    dx = abs((cols-u)*c+(rows-v)*s)
    dz = abs((rows-v)*c-(cols-u)*s)
    inside = (dx < w/2-.8) & (dz < d/2-.8)
    h = cache[a, b][rows[inside], cols[inside]]
    mask = (h > 1.8) & (h < 18)
    if mask.sum() < max(14, .78*h.size):
        return
    h = h[mask]
    best = .64
    result = None
    for axis, offset, span in [(0, dz, d), (1, dx, w)]:
        dist = offset[inside][mask]*2/span
        good = np.ones(len(h), dtype=bool)
        for _ in range(3):
            if good.sum() < .72*len(h):
                break
            rise, eave = np.polyfit(1-dist[good], h[good], 1)
            residual = abs(h-eave-rise*(1-dist))
            good = residual < 1
        score = np.mean(np.minimum(residual, 1.8))
        if (score < best and good.mean() >= .78 and 2.2 <= eave <= 11
                and .52 <= rise <= min(5, .52*span)):
            best = score
            result = [round(eave+rise, 1), round(rise, 1), axis]
    return result


# M24 centre matching, with extra checks against adjoining structures.
tree = STRtree([Point(x, z) for x, z, *_ in homes])
outlines = {}
for _, tags, p in json.loads(Path('tmp/m23/ways.json').read_text()):
    if not tags.get('building') or len(p) <= 5 or p[0] != p[-1] or max(map(abs, p[0])) > 6000:
        continue
    poly = Polygon(p).simplify(.22)
    if not poly.is_valid or len(poly.exterior.coords) <= 5:
        continue
    i = int(tree.nearest(poly.centroid))
    x, z, w, d, angle, _ = homes[i]
    if math.hypot(x, z) <= 1550 or poly.centroid.distance(Point(x, z)) > 2:
        continue
    if .55 < poly.area/(w*d) < .975 and poly.contains(Point(x, z)):
        outlines[i] = list(poly.exterior.coords)[:-1]

rows = {}
for i, home in enumerate(homes):
    if i in (0, 1, 206, 1890) or any(math.hypot(home[0]-x, home[1]-z)<1
                                      for x, z in [(230.8, 233.1), (266.9, 241.1)]):
        continue
    roof = fit(*home)
    if roof or i in outlines:
        rows[str(i)] = [roof, outlines.get(i)]
print(len(rows), 'updated,', sum(bool(v[0]) for v in rows.values()), 'roofs,', len(outlines), 'outlines')
Path('src/scenery/bjorli/village-survey.json').write_text('{\n'+',\n'.join(
    f'"{k}":'+json.dumps(v, separators=(',', ':')) for k, v in rows.items())+'\n}\n')
