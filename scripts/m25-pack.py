"""105 km ENLB road and building pack, with 4 km of streaming context."""
from collections import defaultdict, deque
from importlib import import_module
import json
import math

base = import_module('m23-pack')
radius = 109000
cache = base.ROOT/'tmp/m25/ways.jsonl'
speeds = dict(motorway=26, trunk=21, primary=19, secondary=17, tertiary=14,
              residential=8, unclassified=10, living_street=5)
ends = defaultdict(list)
routes = {}


def collect(key, tags, points, road, width, dirt, tile):
    if not any(math.hypot(*p) <= radius+1000 for p in points):
        return
    points = [p for i,p in enumerate(points) if not i or points[i-1]!=p]
    if len(points)<2:
        return
    bridge = tags.get('bridge','no')!='no'
    one = tags.get('oneway','yes' if tags.get('junction')=='roundabout' or road=='motorway' else 'no')
    if one=='-1':
        points.reverse()
    one = one in ('yes','true','1','-1')
    main = road in ('trunk','primary','secondary','tertiary','motorway')
    divided = main and not one and width>=6 and tags.get('lanes')!='1'
    # 0 local asphalt, 1 gravel, 2 dashed edge, 3 yellow divider, 4 one way
    style = 1 if dirt else 4 if main and one else 3 if divided else 2 if main else 0
    speed = speeds.get(road,0)
    if dirt or tags.get('access') in ('no','private') or tags.get('motor_vehicle') in ('no','private'):
        speed = 0
    link = (tags.get('ref',''), speed, one)
    routes[key] = (points,width,style,speed,one,bridge,link)
    for p in [points[0],points[-1]]:
        ends[(*p,link)].append(key)


def chain(key):
    # Keep chainage continuous across OSM way splits, e.g. bridge abutments.
    run = deque([routes.pop(key)])
    for start in (False,True):
        while True:
            points,_,_,speed,one,_,link = run[0 if start else -1]
            p = points[0 if start else -1]
            choices = ends[(*p,link)]
            if len(choices)!=2 or not speed:
                break
            k = next((i for i in choices if i in routes),None)
            if k is None:
                break
            row = routes[k]
            if row[0][-1 if start else 0]!=p:
                if one:
                    break
                row[0].reverse()
            (run.appendleft if start else run.append)(routes.pop(k))
    return run


def emit(tile, key, run):
    station = 0
    phase = key%10007
    for pts,width,style,speed,one,bridge,_ in run:
        length = sum(math.dist(a,b) for a,b in zip(pts,pts[1:]))
        deck = [*pts[0],*pts[-1],round(station,3),round(length,3)] if bridge else None
        angles = [math.atan2(v-z,u-x) for (x,z),(u,v) in zip(pts,pts[1:])]
        turns = [0]+[round(max(-1,min(1,math.tan((b-a)/2))),4) for a,b in zip(angles,angles[1:])]+[0]
        for j,((x,z),(u,v)) in enumerate(zip(pts,pts[1:])):
            dist = math.hypot(u-x,v-z)
            steps = math.ceil(dist/80)
            a,b = x,z
            for i in range(1,steps+1):
                c,d = round(x+(u-x)*i/steps,1),round(z+(v-z)*i/steps,1)
                mx,mz = (a+c)/2,(b+d)/2
                if math.hypot(mx,mz)<=radius:
                    row = [a,b,c,d,width,style,round(station,3),-speed if one else speed,phase,
                           turns[j] if i==1 else 0,turns[j+1] if i==steps else 0]
                    if deck:
                        row.append(deck)
                    tile(mx,mz)['roads'].append(row)
                station += dist/steps
                a,b = c,d


if __name__=='__main__':
    cache.parent.mkdir(parents=True,exist_ok=True)
    if not cache.exists():
        temp = cache.with_suffix('.part')
        with temp.open('w') as out:
            for way in base.extract(1.2,2.6):
                print(json.dumps(way),file=out)
        temp.rename(cache)
    with cache.open() as f:
        tiles = base.build(map(json.loads,f),radius,collect)

    def tile(x,z):
        k = f'{math.floor(x/base.SPAN)}_{math.floor(z/base.SPAN)}'
        return tiles.setdefault(k,dict(roads=[],buildings=[]))

    for k in list(routes):
        if k in routes:
            emit(tile,k,chain(k))
    base.save(tiles,base.ROOT/'public/scenery/m25',radius)
