"""Clip the Geofabrik Norway extract to the ENLB scene. See docs/m23-validation.md."""
import gzip
import hashlib
import json
import math
from pathlib import Path
import subprocess

import osmium
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'tmp/m23'
SOURCE = CACHE / 'norway.osm.pbf'
TARGET = ROOT / 'public/scenery/m23'
LAT, LON = 62.235, 8.245278
SX = 111320 * math.cos(math.radians(LAT))
SPAN = 2000
RADIUS = 54000  # four km of context beyond the playable disk
WIDTH = dict(motorway=10, trunk=8, primary=7, secondary=6.5, tertiary=6,
             residential=4.8, unclassified=4.5, service=3.5, track=3,
             living_street=4, road=4, pedestrian=3, cycleway=2.5)


def position(n):
    return (round((n.lon-LON)*SX, 1), round((LAT-n.lat)*111320, 1))


def extract(lat_span=.7, lon_span=1.5):
    # Keep the node index on disk. Only pass tagged ways into Python.
    reader = osmium.FileProcessor(str(SOURCE), osmium.osm.NODE | osmium.osm.WAY)
    reader.with_locations('sparse_file_array').with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(
        osmium.filter.KeyFilter('building', 'highway'))
    for w in reader:
        if len(w.nodes) < 2 or not w.nodes[0].location.valid():
            continue
        n = w.nodes[0]
        if abs(n.lat-LAT) > lat_span or abs(n.lon-LON) > lon_span:
            continue
        if not all(v.location.valid() for v in w.nodes):
            continue
        yield w.id, dict(w.tags), [position(v) for v in w.nodes]


def numeric(raw, default):
    try:
        v = float(raw.removesuffix(' m'))
        if 0 < v < 100:
            return round(v, 1)
    except (ValueError, AttributeError):
        pass
    return default


def build(ways, radius=RADIUS, road_writer=None):
    local = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
        """import {BJORLI_VEGETATION_EXCLUSIONS as d} from './src/scenery/bjorli/bjorli-vegetation-exclusions.js';
        console.log(JSON.stringify([d.structures,d.roads]));"""], cwd=ROOT))
    homes = STRtree([Point(x,z) for x,z,*_ in local[0]])
    roads = STRtree([LineString([(x,z),(u,v)]) for x,z,u,v,*_ in local[1]])
    town = ROOT / 'public/scenery/andalsnes'
    existing = {b['id'] for b in json.loads((town/'buildings.json').read_text())['buildings']}
    bridges = {b['id'] for b in json.loads((town/'transport.json').read_text())['bridges']}
    tiles = {}

    def tile(x,z):
        key = f'{math.floor(x/SPAN)}_{math.floor(z/SPAN)}'
        return tiles.setdefault(key, dict(roads=[], buildings=[]))

    for id_, tags, points in ways:
        kind = tags.get('building')
        if kind and kind not in ('no','construction','ruins') and id_ not in existing:
            if len(points)<4 or points[0]!=points[-1]:
                continue
            shape = Polygon(points)
            if not shape.is_valid or shape.area<4:
                continue
            center = shape.centroid
            x,z = center.x,center.y
            if math.hypot(x,z)>radius or homes.query(center,'dwithin',4).size:
                continue
            industrial = kind in ('industrial','warehouse','commercial','retail','hangar')
            low = kind in ('shed','garage','hut','cabin','boathouse','farm_auxiliary')
            levels = numeric(tags.get('building:levels'), None)
            h = numeric(tags.get('height'), None)
            default = 3*levels if levels else 7 if industrial else 3 if low or shape.area<60 else 5
            b = dict(id=id_,kind=kind,p=points[:-1],h=h or default,estimated=h is None,
                     home=not industrial,roof=tags.get('roof:shape','flat' if industrial else 'gabled'))
            for k,t in [('colour','building:colour'),('roofColour','roof:colour')]:
                if t in tags:
                    b[k] = tags[t]
            tile(x,z)['buildings'].append(b)
        road = tags.get('highway','').removesuffix('_link')
        if road not in WIDTH or (not road_writer and id_ in bridges) or tags.get('area')=='yes' or tags.get('tunnel','no')!='no':
            continue
        width = min(16,numeric(tags.get('width'),WIDTH[road]))
        dirt = int(tags.get('surface') in ('unpaved','dirt','ground','gravel','fine_gravel','grass') or
                   (road=='track' and 'surface' not in tags))
        if road_writer:
            road_writer(id_, tags, points, road, width, dirt, tile)
            continue
        for (x,z),(u,v) in zip(points,points[1:]):
            if (x,z)==(u,v):
                continue
            # Limit ownership overhang beyond a tile even on long straight ways.
            steps = math.ceil(math.hypot(u-x,v-z)/80)
            a,b = x,z
            for i in range(1,steps+1):
                c,d = round(x+(u-x)*i/steps,1),round(z+(v-z)*i/steps,1)
                mx,mz = (a+c)/2,(b+d)/2
                if math.hypot(mx,mz)<=radius and not roads.query(Point(mx,mz),'dwithin',1.5).size:
                    tile(mx,mz)['roads'].append([a,b,c,d,width,dirt])
                a,b = c,d
    return tiles


def save(tiles, target=TARGET, radius=RADIUS):
    target.mkdir(exist_ok=True,parents=True)
    manifest = dict(source='https://download.geofabrik.de/europe/norway/norway-261219.osm.pbf',
                    attribution='© OpenStreetMap contributors',license='https://opendatacommons.org/licenses/odbl/1-0/',
                    lat=LAT,lon=LON,span=SPAN,radius=radius,tiles={})
    for key,data in sorted(tiles.items()):
        buf = gzip.compress(json.dumps(data,separators=(',',':')).encode(),mtime=0)
        (target/f'{key}.json.gz').write_bytes(buf)
        manifest['tiles'][key] = dict(roads=len(data['roads']),buildings=len(data['buildings']),
                                     bytes=len(buf),sha256=hashlib.sha256(buf).hexdigest())
    (target/'manifest.json').write_text(json.dumps(manifest,indent=1,ensure_ascii=False)+'\n')
    print(len(tiles),'tiles',sum(len(t['buildings']) for t in tiles.values()),'buildings',
          sum(len(t['roads']) for t in tiles.values()),'road segments')


if __name__ == '__main__':
    raw = CACHE/'ways.json'
    if not raw.exists():
        ways = list(extract())
        print(len(ways), 'regional ways', flush=True)
        raw.write_text(json.dumps(ways))
    tiles = build(json.loads(raw.read_text()))
    save(tiles)
