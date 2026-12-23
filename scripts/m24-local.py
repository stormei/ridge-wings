"""Match M23 OSM building types to the original Bjorli structure centres."""
import json
import subprocess
from collections import Counter
from pathlib import Path
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree

root = Path(__file__).resolve().parents[1]
structures = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    """import {BJORLI_VEGETATION_EXCLUSIONS as d} from './src/scenery/bjorli/bjorli-vegetation-exclusions.js';
    console.log(JSON.stringify(d.structures));"""], cwd=root))
tree = STRtree([Point(x,z) for x,z,*_ in structures])
matches = {}
for id_,tags,p in json.loads((root/'tmp/m23/ways.json').read_text()):
    kind = tags.get('building')
    if not kind or kind in ('no','construction','ruins') or len(p)<4 or p[0]!=p[-1]:
        continue
    if max(map(abs,p[0]))>9000:
        continue
    centroid = Polygon(p).centroid
    indices, distances = tree.query_nearest(centroid,max_distance=4,return_distance=True)
    if len(indices):
        i = int(indices[0])
        if i not in matches or distances[0]<matches[i][0]:
            matches[i] = distances[0],kind
kinds = [matches.get(i,(None,None))[1] for i in range(len(structures))]
print(Counter(kinds))
(root/'src/scenery/bjorli/m24-kinds.json').write_text(json.dumps(kinds,separators=(',',':'))+'\n')
