"""Tile NIBIO SR16R on its 16 m UTM grid for the Bjorli moving window."""
from importlib import import_module
from pathlib import Path
from datetime import date
import json
import math

sr = import_module('build-sr16')
cache = Path('tmp/m26/sr16')
out = Path('public/scenery/m26/forest')
step = 1280
cx, cy = sr.utm.transform(8.245278, 62.235)
windows = {}
sr.COUNTIES.clear()
for i in range(-7,8):
    for j in range(-7,8):
        w, s = round(cx/16)+(i*step)-step//2, round(cy/16)+(j*step)-step//2
        if math.hypot(max(0,abs(i)-.5),max(0,abs(j)-.5))*16*step > 120000:
            continue
        name = f'{i}_{j}'
        windows[name] = (w,s,w+step,s+step)
        sr.COUNTIES[name] = (15,34,46,50)
index = cache/'index.json'
if not index.exists():
    sr.download(cache,windows)
sources = json.loads(index.read_text())
out.mkdir(parents=True,exist_ok=True)
tiles = []
for name, grid in windows.items():
    if not (out/(name+'.json')).exists():
        sr.build(name,grid,sources,out)
    meta = json.loads((out/(name+'.json')).read_text())
    tiles.append({k:meta[k] for k in ['id','projection','bytes','width','height']})
for source in sources.values():
    for info in source['layers'].values():
        del info['path']
record = dict(source='Kilde: NIBIO', dataset='SR16R', crs='EPSG:25833',
              license='https://data.norge.no/nlod/en/1.0', retrieved=str(date.fromtimestamp(index.stat().st_mtime)),
              changes='Flightline extracted, mosaicked, quantized and packed selected SR16R cells.',
              archives=sources, tiles=tiles)
(out/'index.json').write_text(json.dumps(record,separators=(',',':'))+'\n')
