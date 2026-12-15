"""Crop NIBIO SR16R in its native 16 m grid. See docs/sr16.md."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import zipfile
import zlib

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.windows import Window

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://kart8.nibio.no/uttak_Download/sr16raster/{}_25833_sr16_RASTER.zip'
# Include both sides of county boundaries. Areas use the existing launch and film bounds.
COUNTIES = dict(bjorli=(34, 15, 46), romsdalen=(15, 34), andalsnes=(15,), molde=(15,),
                oppdal=(50, 34, 15), frya=(34,), vaga=(34,), starmoen=(34,), voss=(46,))
LAYERS = ('TRESLAG', 'MHOYDE', 'KRONEDEK', 'TREANTALL', 'GFWHAAR', '3DFAAR')
utm = Transformer.from_crs(4326, 25833, always_xy=True)
geo = Transformer.from_crs(25833, 4326, always_xy=True)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def grids():
    config = subprocess.check_output(['node', '--input-type=module', '-e',
        'import {WORLD_COVER_BOUNDS as b} from "./src/scenery/vegetation/worldcover.js"; console.log(JSON.stringify(b))'], cwd=ROOT)
    result = {}
    for name, bounds in json.loads(config).items():
        if name in COUNTIES:
            west, south, east, north = utm.transform_bounds(*bounds, densify_pts=41)
            # Align windows to the source grid. One cell of protection on all edges.
            w, s = np.floor([west / 16, south / 16]).astype(int) - 1
            e, n = np.ceil([east / 16, north / 16]).astype(int) + 1
            result[name] = tuple(map(int, (w, s, e, n)))
    return result


def request(url, span, dest, etag=None):
    headers = dest.with_suffix('.headers')
    command = ['curl', '-fsSL', '--max-time', '150', '--retry', '3', '--range', span,
               '--max-filesize', '134217728', '--dump-header', str(headers), '--output', str(dest)]
    if etag:
        command.extend(['-H', 'If-Match: ' + etag])
    subprocess.run([*command, url], check=True)
    fields = headers.read_text()
    match = re.search(r'content-range: bytes (\d+)-(\d+)/(\d+)', fields, re.I)
    start, last, length = map(int, match.groups())
    assert dest.stat().st_size == last - start + 1
    assert span == f'{start}-{last}' or (span == '-65536' and last == length - 1)
    return length, re.search(r'etag: (.+)', fields, re.I)[1], re.search(r'last-modified: (.+)', fields, re.I)[1]


def archive(county, cache):
    url = URL.format(county)
    dest = cache / f'{county}.zipend'
    size, etag, modified = request(url, '-65536', dest)
    # Reconstruct just the central directory including Zip64 offsets in a sparse file.
    with tempfile.TemporaryFile(dir=cache) as stream:
        stream.seek(size - 65536)
        stream.write(dest.read_bytes())
        entries = zipfile.ZipFile(stream)
        members = {key: entries.getinfo(f'sr16_{county}_SRR{key}.tif') for key in LAYERS}
    return dict(url=url, etag=etag, modified=modified), members


def fetch(member, source, county, layer, cache, windows):
    assert member.compress_type == zipfile.ZIP_STORED
    cache = cache / (str(county) + '-' + sha(source['etag'].encode())[:12])
    cache.mkdir(exist_ok=True)
    path = cache / (layer + '.tif')
    def get(first, last):
        dest = cache / f'{layer}-{first}-{last}.part'
        if not dest.exists() or dest.stat().st_size != last - first:
            request(source['url'], f'{first}-{last - 1}', dest, source['etag'])
        return dest.read_bytes()

    # Current NIBIO deliveries are uncompressed ZIP members containing
    # DEFLATE BigTIFFs. Read the strip index first, never download the full county.
    header = get(member.header_offset, member.header_offset + 524288)
    name, extra = struct.unpack_from('<HH', header, 26)
    assert header[:4] == b'PK\x03\x04' and header[30:30 + name].decode() == member.filename
    start = member.header_offset + 30 + name + extra
    header = header[30 + name + extra:]
    assert header[:4] == b'II+\0'
    directory, = struct.unpack_from('<Q', header, 8)
    tags = {}
    for i in range(struct.unpack_from('<Q', header, directory)[0]):
        tag, kind, count, pointer = struct.unpack_from('<HHQQ', header, directory + 8 + i * 20)
        tags[tag] = (kind, count, pointer)
    def array(tag):
        kind, count, pointer = tags[tag]
        return np.frombuffer(header, {16:'<u8', 4:'<u4', 3:'<u2'}[kind], count, pointer).astype(np.int64)
    offsets, lengths = array(273), array(279)
    with path.open('wb') as sparse:
        sparse.truncate(member.file_size)
        sparse.write(header)
    with rasterio.open(path) as dataset:
        assert dataset.crs.to_epsg() == 25833 and dataset.res == (16, 16) and dataset.transform.e == -16
        bands = 3 if layer in ('MHOYDE', 'TREANTALL') else 1
        assert dataset.count == bands and dataset.block_shapes == [(1, dataset.width)] * bands
        assert dataset.nodata == -9999 and tags[284][2] == 1
        assert all(x % 16 == 0 for x in dataset.bounds)
        left, bottom, right, top = [int(x / 16) for x in dataset.bounds]
        assert len(offsets) == len(lengths) == dataset.height
    rows = []
    for key, (w, s, e, n) in windows.items():
        if county in COUNTIES[key] and min(e, right) > max(w, left) and min(n, top) > max(s, bottom):
            rows.append((max(0, top - n), min(top - bottom, top - s)))
    merged = []
    for a, b in sorted(rows):
        if merged and a <= merged[-1][1] + 32:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    digest = hashlib.sha256(header)
    total = 0
    with path.open('r+b') as sparse:
        for a, b in merged:
            lo, hi = int(offsets[a:b].min()), int((offsets[a:b] + lengths[a:b]).max())
            assert lo >= 0 and hi <= member.file_size
            for first in range(lo, hi, 16 << 20):
                data = get(start + first, start + min(first + (16 << 20), hi))
                sparse.seek(first)
                sparse.write(data)
                digest.update(data)
                total += len(data)
    print(county, layer, merged, total, flush=True)
    return dict(file=member.filename, crc32=f'{member.CRC:08x}', rows=merged, bytes=total,
                indexAndStripsSHA256=digest.hexdigest(), path=str(path.resolve()))


def download(cache, windows):
    cache.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        sources, jobs = {}, {}
        for county in sorted(set(c for counties in COUNTIES.values() for c in counties)):
            source, members = archive(county, cache)
            sources[county] = source
            jobs[county] = {key:pool.submit(fetch, info, source, county, key, cache, windows)
                            for key, info in members.items()}
        for county, layers in jobs.items():
            sources[county]['layers'] = {k:v.result() for k, v in layers.items()}
    (cache / 'index.json').write_text(json.dumps(sources, indent=2) + '\n')


def projection(grid):
    """Fit a local forward transform, validate separately against PROJ."""
    w, s, e, n = grid
    lon, lat = geo.transform(8 * (w + e), 8 * (s + n))
    lo, so, hi, no = geo.transform_bounds(16*w, 16*s, 16*e, 16*n, densify_pts=41)

    def samples(size):
        x, y = np.meshgrid(np.linspace(lo, hi, size), np.linspace(so, no, size))
        east, north = utm.transform(x.ravel(), y.ravel())
        u, v = x.ravel() - lon, y.ravel() - lat
        basis = np.column_stack([np.ones_like(u), u, v, u*u, u*v, v*v, u**3, u*u*v, u*v*v, v**3])
        return basis, np.column_stack([east / 16 - w, n - north / 16])

    coeff = np.linalg.lstsq(*samples(11), rcond=None)[0]
    test, reference = samples(84)
    error = np.max(np.abs(test @ coeff - reference)) * 16
    assert error < .001, error
    return dict(lon=lon, lat=lat, bounds=[lo-lon, so-lat, hi-lon, no-lat],
                col=coeff[:, 0].tolist(), row=coeff[:, 1].tolist(), maxErrorM=float(error))


def read_layers(sources, name, grid):
    w, s, e, n = grid
    arrays = []
    for layer in LAYERS:
        values = np.full((n-s, e-w), -9999, dtype=np.int16)
        for county in COUNTIES[name]:
            info = sources[str(county)]['layers'][layer]
            with rasterio.open(info['path']) as d:
                left, bottom, right, top = [int(x / 16) for x in d.bounds]
                x, y, x1, y1 = max(w, left), min(n, top), min(e, right), max(s, bottom)
                if x >= x1 or y <= y1:
                    continue
                assert any(a <= top-y and top-y1 <= b for a, b in info['rows'])
                win = Window(x-left, top-y, x1-x, y-y1)
                # Height and tree count store estimate, lower and upper limits.
                data = d.read(window=win)
                if d.count == 3:
                    valid = (data[1] >= 0) & (data[2] >= 0) & (data[0] > 0)
                    assert np.all(data[1][valid] <= data[2][valid])
                band = data[0]
                assert np.all(band == np.rint(band))
                target = values[n-y:n-y1, x-w:x1-w]
                fill = (target == -9999) & (band != -9999)
                target[fill] = band[fill]
        arrays.append(values)
    return arrays


def build(name, grid, sources, out):
    w, s, e, n = grid
    g, h, c, k, cut, year = read_layers(sources, name, grid)
    assert np.isin(g, [-9999, 1, 2, 3]).all()
    assert h.max() <= 630 and c.max() <= 100 and k.max() <= 16129
    # Treat the detected loss as a clearing unless a more recent survey
    # reports positive tree height. Never infer felling from nodata alone.
    felled = (cut > 0) & ~((year > cut) & (h > 0))
    valid = (g > 0) | felled
    group = np.where(felled, 0, g)[valid].astype(np.uint32)
    height = np.where(h < 0, 127, (h + 2) // 5)[valid].astype(np.uint32)
    canopy = np.where(c < 0, 127, c)[valid].astype(np.uint32)
    stems = np.where(k < 0, 255, np.rint(np.sqrt(np.maximum(k, 0).astype(float))*2))[valid].astype(np.uint32)
    records = group | (height << 2) | (canopy << 9) | (stems << 16)
    records[group == 0] = 0
    mask = np.packbits(valid.ravel(), bitorder='little').tobytes()
    raw = mask + bytes(-len(mask) % 4) + records.astype('<u4').view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    packed = zlib.compress(raw, 9)
    (out / (name + '.bin')).write_bytes(packed)
    # Native source control points selected across each group, including
    # cleared areas. Coordinates are pixel centres in geographic degrees.
    checks = []
    for code in range(4):
        rows, cols = np.where(felled if code == 0 else (g == code) & ~felled & (h > 0) & (k > 0))
        if not len(rows):
            continue
        for j in (.18, .55, .82):
            i = int(len(rows)*j)
            r, col = int(rows[i]), int(cols[i])
            lon, lat = geo.transform((w+col+.5)*16, (n-r-.5)*16)
            checks.append(dict(col=col, row=r, lon=lon, lat=lat, group=code,
                               source=[int(a[r, col]) for a in (g, h, c, k, cut, year)]))
    def years(a):
        a = a[a > 0]
        return [int(a.min()), int(a.max())] if a.size else []
    meta = dict(id=name, version=1, west=w*16, north=n*16, width=e-w, height=n-s,
                projection=projection(grid), counties=COUNTIES[name],
                groups=np.bincount(group, minlength=4).tolist(), surveyYears=years(year), harvestYears=years(cut),
                bytes=len(raw), sha256=sha(raw), compressedSHA256=sha(packed), checks=checks)
    (out / (name + '.json')).write_text(json.dumps(meta, separators=(',', ':')) + '\n')
    print(name, meta['groups'], len(packed), meta['projection']['maxErrorM'], flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=ROOT / 'tmp/sr16-cache')
    parser.add_argument('--output', type=Path, default=ROOT / 'public/vegetation/sr16')
    parser.add_argument('--offline', action='store_true', help='use the cached source windows')
    args = parser.parse_args()
    windows = grids()
    if not args.offline:
        download(args.cache, windows)
    index = args.cache / 'index.json'
    sources = json.loads(index.read_text())
    args.output.mkdir(parents=True, exist_ok=True)
    for name, grid in windows.items():
        build(name, grid, sources, args.output)
    for source in sources.values():
        for info in source['layers'].values():
            del info['path']
    record = dict(source='Kilde: NIBIO', dataset='SR16R', crs='EPSG:25833',
                  license='https://data.norge.no/nlod/en/1.0', retrieved=str(date.fromtimestamp(index.stat().st_mtime)),
                  changes='RidgeWings extracted, mosaicked, quantized and packed selected SR16R cells.',
                  archives=sources)
    (args.output / 'sources.json').write_text(json.dumps(record, indent=2) + '\n')


if __name__ == '__main__':
    main()
