"""Extract OSM coastlines and rasterize Molde regional tiles (osmium,numpy,Pillow).
Run from project root: python scripts/build-regional-coast.py source.osm.pbf
Source stays outside public; derived coastline geometry is distributed under ODbL.
"""
import json, sys, bisect
from pathlib import Path
import osmium
import numpy as np
from PIL import Image

OUT=Path('public/scenery/molde-longflight');OUT.mkdir(parents=True,exist_ok=True)
WEST,SOUTH,EAST,NORTH=5.11,61.55,8.79,62.99
COLS,ROWS,SIZE=23,18,2048

class Ways(osmium.SimpleHandler):
    def __init__(self):
        super().__init__();self.ways=[];self.ids=set()
    def way(self,w):
        if w.tags.get('natural')=='coastline':
            refs=[n.ref for n in w.nodes];self.ways.append((w.id,refs));self.ids.update(refs)
class Nodes(osmium.SimpleHandler):
    def __init__(self,ids):super().__init__();self.ids=ids;self.points={}
    def node(self,n):
        if n.id in self.ids:self.points[n.id]=(n.location.lon,n.location.lat)

if sys.argv[1].endswith('.json'):
    extracted=json.loads(Path(sys.argv[1]).read_text())['ways']
else:
    w=Ways();w.apply_file(sys.argv[1]);print('Coastline ways:',len(w.ways),flush=True)
    n=Nodes(w.ids);n.apply_file(sys.argv[1])
    extracted=[]
    for ident,refs in w.ways:
        if any(ref not in n.points for ref in refs):raise ValueError('Missing coastline node')
        extracted.append({'id':ident,'coordinates':[n.points[ref] for ref in refs]})
segments=[];source=[]
for way in extracted:
    ident,points=way['id'],way['coordinates']
    if max(p[1] for p in points)<SOUTH or min(p[1] for p in points)>NORTH:continue
    source.append({'id':ident,'coordinates':points})
    for a,b in zip(points,points[1:]):
        if a[1]!=b[1]:segments.append((*a,*b))
(OUT/'coastline.json').write_text(json.dumps({'source':'Geofabrik Vestlandet 2026-09-20','license':'ODbL-1.0','ways':source},separators=(',',':')))
coords=np.array(segments)
# Rasterize strips rather than allocating a multi-gigabyte regional image.
overview=Image.new('L',(2560,ROWS*128))
ax,ay,bx,by=coords.T
for row in range(ROWS):
    top=NORTH-row*(NORTH-SOUTH)/ROWS;bottom=top-(NORTH-SOUTH)/ROWS
    pixel=(NORTH-SOUTH)/(ROWS*SIZE)
    band=(np.minimum(ay,by)<top+pixel)&(np.maximum(ay,by)>=bottom-pixel)
    x0,y0,x1,y1=coords[band].T;low=np.minimum(y0,y1);high=np.maximum(y0,y1)
    strip=np.empty((SIZE+2,COLS*SIZE),dtype=np.uint8)
    for local in range(-1,SIZE+1):
        y=max(0,min(ROWS*SIZE-1,row*SIZE+local));coverage=np.zeros(COLS*SIZE)
        for sub in range(4):
            lat=NORTH-(y+(sub+.5)/4)*(NORTH-SOUTH)/(ROWS*SIZE)
            active=(low<=lat)&(lat<high)
            crossings=sorted(zip((x0[active]+(lat-y0[active])*(x1[active]-x0[active])/(y1[active]-y0[active])).tolist(),(y1[active]>y0[active]).tolist()))
            if not crossings:raise ValueError('No coastline context for scanline')
            xs=[p[0] for p in crossings]
            edges=[WEST]+[x for x in xs if WEST<x<EAST]+[EAST]
            for left,right in zip(edges,edges[1:]):
                i=bisect.bisect_right(xs,(left+right)/2)
                water=not crossings[i][1] if i<len(xs) else crossings[-1][1]
                if not water:continue
                a=(left-WEST)/(EAST-WEST)*COLS*SIZE;b=(right-WEST)/(EAST-WEST)*COLS*SIZE
                start=max(0,int(a));end=min(COLS*SIZE,int(b)+1);pixels=np.arange(start,end)
                coverage[start:end]+=np.maximum(0,np.minimum(b,pixels+1)-np.maximum(a,pixels))*.25
        strip[local+1]=np.rint(np.clip(coverage,0,1)*255).astype(np.uint8)
    for col in range(COLS):
        xx=np.clip(np.arange(col*SIZE-1,(col+1)*SIZE+1),0,COLS*SIZE-1)
        Image.fromarray(strip[:,xx]).save(OUT/f'{col}-{row}.png')
    overview.paste(Image.fromarray(strip[1:-1]).resize((2560,128),Image.Resampling.BOX),(0,row*128))
    print('Raster strip',row+1,'/',ROWS,flush=True)
overview.resize((2560,2048),Image.Resampling.BOX).save(OUT/'overview.png')
(OUT/'manifest.json').write_text(json.dumps({'west':WEST,'south':SOUTH,'east':EAST,'north':NORTH,'cols':COLS,'rows':ROWS,'size':SIZE,'gutter':1,'source':'Geofabrik Vestlandet 2026-09-20','license':'ODbL-1.0'},indent=2))
print('Complete:',len(segments),'segments',flush=True)
