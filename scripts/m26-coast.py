"""Extract oriented coastline segments from the same Norway PBF as M25."""
import osmium
import numpy as np
from pathlib import Path

cache = Path('tmp/m26/coast.npy')
cache.parent.mkdir(exist_ok=True, parents=True)
if not cache.exists():
    reader = osmium.FileProcessor('tmp/m23/norway.osm.pbf', osmium.osm.NODE | osmium.osm.WAY)
    reader.with_locations('sparse_file_array').with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(
        osmium.filter.TagFilter(('natural','coastline')))
    chunks = []
    for way in reader:
        if len(way.nodes)<2 or not way.nodes[0].location.valid():
            continue
        if not 60.8 < way.nodes[0].lat < 63.8:
            continue
        points = np.asarray([(p.lon,p.lat) for p in way.nodes])
        chunks.append(np.column_stack((points[:-1],points[1:])))
    coords = np.concatenate(chunks)
    np.save(cache,coords[coords[:,1]!=coords[:,3]])

# OSM coastline is directed with water on the right. Each northbound
# crossing enters water when scanning from west to east. Accumulate
# fractional edge pixels at four latitudes and integrate each scanline.
from PIL import Image
import json

west, north, cols, rows, size = 5.11, 63.39, 34, 28, 2048
out = Path('public/scenery/m26/coast')
out.mkdir(exist_ok=True, parents=True)
overview = Image.new('L',(2560,rows*128))
segments = np.load(cache)
x0,y0,x1,y1 = segments.T
width = cols*size
blank = {}
for r in range(rows):
    top = north-r*.08
    step = .08/size
    pick = (np.minimum(y0,y1)<top+step)&(np.maximum(y0,y1)>=top-.08-step)
    x,a,u,b = segments[pick].T
    strip = np.empty((size+2,width),np.uint8)
    for first in range(-1,size+1,32):
        end = min(first+32,size+1)
        near = (np.minimum(a,b)<top-first*step)&(np.maximum(a,b)>=top-end*step)
        l,h = a[near],b[near]
        base,rate = x[near],(u[near]-x[near])/(h-l)
        south,northern = np.minimum(l,h),np.maximum(l,h)
        for row in range(first,end):
            delta = np.zeros(width+2,np.float32)
            for k in range(4):
                lat = top-(row+(k+.5)/4)*step
                hit = (south<=lat)&(lat<northern)
                pos = (base[hit]+(lat-l[hit])*rate[hit]-west)*(size/.16)
                if not pos.size:
                    raise ValueError('Missing coastline at '+str(lat))
                order = np.argsort(pos)
                pos = pos[order]
                sea = (h[hit]>l[hit])[order].astype(np.int8)
                initial = 1-sea[0]
                delta[0] += initial
                change = np.diff(sea,prepend=initial)
                p = np.clip(pos,0,width)
                i = p.astype(int)
                np.add.at(delta,i,change*(1-(p-i)))
                np.add.at(delta,i+1,change*(p-i))
            coverage = delta[:width].cumsum()
            strip[row+1] = np.rint(np.clip(coverage,0,4)*63.75).astype(np.uint8)
    for c in range(cols):
        key = f'{c}-{r}'
        xx = np.clip(np.arange(c*size-1,(c+1)*size+1),0,width-1)
        tile = strip[:,xx]
        if tile.min()==tile.max():
            blank[key] = int(tile.min())
        else:
            Image.fromarray(tile).save(out/(key+'.png'))
    overview.paste(Image.fromarray(strip[1:-1]).resize((2560,128),Image.Resampling.BOX),(0,r*128))
    print('Strip',r+1,'of',rows,flush=True)
overview.resize((2560,2048),Image.Resampling.BOX).save(out/'overview.png')
manifest = dict(west=west,north=north,east=10.55,south=61.15,cols=cols,rows=rows,size=size,gutter=1,
                source='Geofabrik Norway 2026-12-19',license='ODbL-1.0',uniform=blank)
(out/'manifest.json').write_text(json.dumps(manifest,indent=1)+'\n')
