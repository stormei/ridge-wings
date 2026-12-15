"""Enrich OSM building ways with paired Kartverket DOM/DTM and aerial samples.
Arguments: JSON ways (id, t, closed p in lon/lat), surface PNG, terrain PNG,
RGB orthophoto. All rasters use BOUNDS in EPSG:4326; height bytes are metres.
"""
import json
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image

BOUNDS = (7.62, 62.518, 7.75, 62.584)
west, south, east, north = BOUNDS
dom, dtm, photo = [np.asarray(Image.open(path)) for path in sys.argv[2:5]]
assert dom.shape == dtm.shape == photo.shape[:2]
H, W = dom.shape
scale = np.array([111320 * math.cos(math.radians(62.55)), 111320])
buildings = []
for w in json.loads(Path(sys.argv[1]).read_text())['ways']:
    t = w['t']
    kind = t.get('building')
    if not kind or kind in ('no', 'construction') or None in w['p']:
        continue
    assert w['p'][0] == w['p'][-1]
    points = np.array(w['p'][:-1])
    lon, lat = points.mean(axis=0)
    if not (west <= lon <= east and south <= lat <= north):
        continue
    local = (points - [lon, lat]) * scale
    area = abs(np.sum(local[:,0]*np.roll(local[:,1],1)-local[:,1]*np.roll(local[:,0],1)))/2
    if area < 1:
        continue
    px = (points[:,0]-west)*W/(east-west)
    py = (north-points[:,1])*H/(north-south)
    yy, xx = np.mgrid[max(0,int(py.min())):min(H,int(py.max())+1),max(0,int(px.min())):min(W,int(px.max())+1)]
    x, y = xx+.5, yy+.5
    inside = np.zeros(xx.shape, dtype=bool)
    distance = np.full(xx.shape, np.inf)
    for i in range(len(px)):
        j = i-1
        dx, dy = px[j]-px[i], py[j]-py[i]
        if dy:
            inside ^= ((py[i]>y)!=(py[j]>y)) & (x<px[i]+(y-py[i])*dx/dy)
        u = np.clip(((x-px[i])*dx+(y-py[i])*dy)/max(dx*dx+dy*dy,1e-9),0,1)
        distance = np.minimum(distance, np.hypot(x-px[i]-u*dx,y-py[i]-u*dy))
    ys, xs = yy[inside & (distance>.45)], xx[inside & (distance>.45)]
    home = kind in ('house','detached','residential','semidetached_house','terrace','cabin','farm') or kind=='yes' and area<260
    utility = kind in ('garage','garages','shed','boathouse','farm_auxiliary','carport')
    levels = int(float(t['building:levels'])) if t.get('building:levels','').replace('.','').isdigit() else None
    shape = t.get('roof:shape') or ('gabled' if home or utility or kind=='barn' else 'flat')
    h = float(t.get('height') or (levels*3 if levels else 3 if utility else 6 if home else 10))
    b = dict(id=w['id'],kind=kind,p=points.tolist(),home=bool(home),roof=shape,estimated=not levels and 'height' not in t)
    for src,key in [('name','name'),('ref:bygningsnr','buildingNumber'),('building:colour','colour'),('roof:colour','roofColour'),('building:material','wallMaterial')]:
        if src in t: b[key]=t[src]
    if levels: b['levels']=levels
    valid = (dom[ys,xs]<255)&(dtm[ys,xs]<255)
    zs = dom[ys,xs].astype(float)-dtm[ys,xs]
    good = valid & (zs>=1.5)&(zs<60)
    if len(xs):
        b['groundM']=int(np.median(dtm[ys,xs]))
    if good.sum()>=3 and good.mean()>=.55:
        low, high = np.percentile(zs[good],[18,88])
        h = max(2,round(high,1))
        b.update(estimated=False,heightSource='surface',h=h)
        if not t.get('roof:shape') and len(xs)>=12 and high-low<=1 and area>100: b['roof']='flat'
        if b['roof']!='flat': b['roofHeight']=round(max(.6,min(6,high-low+.5)),1)
        # Compare two orthogonal ridge directions against interior laser returns.
        # Low relief, a weak fit or contradictory mapped tags keep the prior roof.
        if good.sum() >= 14 and high-low >= 1.5 and b['roof'] in ('gabled','hipped','flat'):
            edges=np.roll(local,-1,axis=0)-local
            along=edges[np.argmax(np.linalg.norm(edges,axis=1))]
            along=along/np.linalg.norm(along)
            meters=np.column_stack(((west+(xs[good]+.5)*(east-west)/W-lon)*scale[0],
                                    (north-(ys[good]+.5)*(north-south)/H-lat)*scale[1]))
            z=zs[good]
            baseline=np.mean(np.minimum(np.abs(z-np.median(z)),4))
            best=.7*baseline
            for axis in (along,np.array([-along[1],along[0]])):
                cross=np.array([-axis[1],axis[0]])
                lo,hi=np.min((local*cross).sum(axis=1)),np.max((local*cross).sum(axis=1))
                profile=1-np.abs(((meters*cross).sum(axis=1)-(hi+lo)/2)/max(.1,(hi-lo)/2))
                fit=np.column_stack((np.ones(len(z)),profile))
                eave,rise=np.linalg.lstsq(fit,np.clip(z,*np.percentile(z,[8,92])),rcond=None)[0]
                error=np.mean(np.minimum(np.abs(z-eave-rise*profile),4))
                if error<best and eave>=2 and 1.2<rise<min(9,(hi-lo)*.65):
                    best=error
                    if not t.get('roof:shape'): b['roof']='gabled'
                    if b['roof'] in ('gabled','hipped'):
                        b['roofAxis']=[round(axis[0],4),round(-axis[1],4)]
                        b['roofHeight']=round(rise,1)
                        h=round(eave+rise,1)
    if len(xs)>=3 and 'roofColour' not in b:
        rgb=np.median(photo[ys,xs],axis=0).round().astype(int)
        if rgb.max()>28 and rgb[1]<max(rgb[0],rgb[2])*1.25: b['roofColour']='#%02x%02x%02x'%tuple(rgb)
    b['h']=h
    buildings.append(b)
out=dict(bounds=BOUNDS,source='OpenStreetMap contributors / Geofabrik Vestlandet 2026-09-20 (ODbL 1.0); Kartverket NHM DOM and DTM; Esri World Imagery roof colour samples',buildings=buildings)
Path('public/scenery/andalsnes/buildings.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
print(len(buildings),'footprints;',sum(b.get('heightSource')=='surface' for b in buildings),'surface heights;',sum('roofColour' in b for b in buildings),'roof colours')
