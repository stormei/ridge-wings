"""Fair the pilot-facing shoulder of the exported Me console and fit its topstitch."""
import json
import math
import struct
from pathlib import Path

path = Path(__file__).resolve().parents[1] / 'aircraft/as33-me/AS33-Me-electric.glb'
raw = path.read_bytes()
end = 20 + struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:end])
data = bytearray(raw[end + 8:])

def rows(index):
    accessor = doc['accessors'][index]
    view = doc['bufferViews'][accessor['bufferView']]
    fmt = '<' + {'VEC3': 'fff', 'SCALAR': {5123: 'H', 5125: 'I'}.get(accessor['componentType'], '')}[accessor['type']]
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    stride = view.get('byteStride', struct.calcsize(fmt))
    return [struct.unpack_from(fmt, data, start + stride*i) for i in range(accessor['count'])]

def write_vectors(index, points):
    accessor = doc['accessors'][index]
    view = doc['bufferViews'][accessor['bufferView']]
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    for i, point in enumerate(points):
        struct.pack_into('<fff', data, start+i*view.get('byteStride', 12), *point)
    for key, fn in [('min', min), ('max', max)]:
        if key in accessor:
            accessor[key] = list(map(fn, zip(*points)))

def smooth(a, b, v):
    t = min(1, max(0, (v-a)/(b-a)))
    return t*t*(3-2*t)

def offset(x, y, z):
    # Two measured shoulders, beside the backrest recess and ahead of the flap slot.
    aft = -.012*math.exp(-((z+1.437)/.035)**2) + .005*math.exp(-((z+1.481)/.023)**2)
    front = -.009*math.exp(-((z+1.19)/.048)**2)
    return (aft+front)*smooth(.466, .497, y)*(1-smooth(.224, .251, abs(x)))

def unit(v):
    length = math.sqrt(sum(k*k for k in v))
    return tuple(k/length for k in v) if length else v

nodes = {node['name']:node for node in doc['nodes']}
for side, sign in [('Port', 1), ('Starboard', -1)]:
    name = side+' | fitted console liner'
    liner = nodes[name]
    already_faired = liner.get('extras', {}).get('fairedConsoleLip')
    surfaces = doc['meshes'][liner['mesh']]['primitives']
    for surface in ([] if already_faired else surfaces):
        attrs = surface['attributes']
        positions, normals = rows(attrs['POSITION']), rows(attrs['NORMAL'])
        fitted, directions = [], []
        for (x,y,z), (nx,ny,nz) in zip(positions,normals):
            h = .00005
            dx = (offset(x+h,y,z)-offset(x-h,y,z))/(2*h)
            dy = (offset(x,y+h,z)-offset(x,y-h,z))/(2*h)
            dz = (offset(x,y,z+h)-offset(x,y,z-h))/(2*h)
            fitted.append((x,y+offset(x,y,z),z))
            normal_y = ny/(1+dy)
            directions.append(unit((nx-dx*normal_y,normal_y,nz-dz*normal_y)))
        write_vectors(attrs['POSITION'], fitted)
        write_vectors(attrs['NORMAL'], directions)
    upholstery = next(p for p in surfaces if 'grained upholstery' in doc['materials'][p['material']]['name'])
    vertices = rows(upholstery['attributes']['POSITION'])
    indices = [i for i, in rows(upholstery['indices'])]
    triangles = [tuple(vertices[index] for index in indices[i:i+3]) for i in range(0,len(indices),3)]
    def section_at(z):
        section = []
        spans = []
        for tri in triangles:
            start = len(section)
            for a,b in zip(tri, tri[1:]+tri[:1]):
                if min(a[2],b[2]) <= z < max(a[2],b[2]):
                    t = (z-a[2])/(b[2]-a[2])
                    section.append((sign*(a[0]+t*(b[0]-a[0])),a[1]+t*(b[1]-a[1])))
            if len(section)==start+2:
                spans.append(section[start:])
        return max(y for x,y in section), spans

    def lip(z):
        top, spans = section_at(z)
        y = top-.010
        xs = [a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1])
              for a,b in spans if min(a[1],b[1])<=y<max(a[1],b[1])]
        if xs:
            return min(xs), y
        return min((p for segment in spans for p in segment),key=lambda p:(abs(p[1]-y),p[0]))
    thread = nodes[name+' | upholstery stitching']
    attrs = doc['meshes'][thread['mesh']]['primitives'][0]['attributes']
    pos, normals = rows(attrs['POSITION']), rows(attrs['NORMAL'])
    # The upper run precedes the two lower rows in the stitch bake.
    for i in range(0,len(pos),6):
        if i and pos[i][2] > pos[i-6][2]+.05:
            break
        for k in (i,i+2,i+4):
            z = (pos[k][2]+pos[k+1][2])/2
            x,y = lip(z)
            for j,edge in [(k,-1),(k+1,1)]:
                pos[j] = (sign*(x-.00022), y-sign*edge*.00044, z)
                normals[j] = (-sign,0,0)
    write_vectors(attrs['POSITION'], pos)
    write_vectors(attrs['NORMAL'], normals)
    liner.setdefault('extras', {})['fairedConsoleLip'] = True

encoded = json.dumps(doc,separators=(',',':')).encode()
encoded += b' '*(-len(encoded)%4)
output = struct.pack('<4sIIII',b'glTF',2,28+len(encoded)+len(data),len(encoded),0x4e4f534a)+encoded+raw[end:end+8]+data
if output != raw:
    tmp = path.with_suffix('.glb.tmp')
    tmp.write_bytes(output)
    tmp.replace(path)
