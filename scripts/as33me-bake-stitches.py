"""Run in Blender with the AS 33 Me master loaded, after exporting its game GLB.

The original thread paths and binding remain editable. Only the three thread
primitives in the game file are replaced. All other buffer payloads are copied.
"""
import json
import math
import struct
import zlib
from pathlib import Path

import bpy
from mathutils import Vector


def png_chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


def thread_maps():
    # One stitch in tangent space. Its crown and twisted fibres share a height field.
    width, height = 96, 32
    layers = [bytearray() for _ in range(3)]

    def relief(u, v):
        dome = max(0, 1 - ((u - .5) / .49) ** 4 - ((v - .5) / .47) ** 2)
        return math.sqrt(dome) * (.94 + .06 * math.cos(2 * math.pi * (u * 9 + v * .65)))

    for y in range(height):
        for layer in layers:
            layer.append(0)
        for x in range(width):
            u, v = (x + .5) / width, (y + .5) / height
            h = relief(u, v)
            nx = -(relief(u + .002, v) - relief(u - .002, v)) * 15
            ny = (relief(u, v + .002) - relief(u, v - .002)) * 52
            normal = Vector((nx, ny, 1)).normalized()
            value = round(220 + 35 * h)
            layers[0].extend((value, value, value, min(255, round(2000 * h))))
            layers[1].extend([round(127.5 * (c + 1)) for c in normal] + [255])
            layers[2].extend((255, round(247 - 39 * h), 0, 255))
    header = png_chunk(b'IHDR', struct.pack('>2I5B', width, height, 8, 6, 0, 0, 0))
    return [b'\x89PNG\r\n\x1a\n' + header + png_chunk(b'IDAT', zlib.compress(raw, 9))
            + png_chunk(b'IEND', b'') for raw in layers]


def ribbons(obj):
    if obj.type == 'CURVE':
        liner = bpy.context.scene.objects[obj.name.split(' | upholstery')[0]]
        for spline in obj.data.splines:
            points = [p.co.xyz.copy() for p in spline.points]
            centers = [points[0], (points[1] + points[2]) / 2, points[-1]]
            yield centers, [liner.closest_point_on_mesh(p)[2] for p in centers], .00046
    else:
        mesh = obj.data
        assert len(mesh.vertices) == 72 * 9 * 6
        for start in range(0, len(mesh.vertices), 54):
            centers = [sum((mesh.vertices[start + 6*k+i].co for i in range(6)), Vector())/6
                       for k in (0, 4, 8)]
            yield centers, [Vector((0, 0, 1))] * 3, .00025


def gltf_vector(p):
    return (p.x, p.z, -p.y)


def optimize(path):
    data = path.read_bytes()
    n = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20+n])
    binary = data[28+n:]
    views = doc['bufferViews']
    chunks = [binary[v.get('byteOffset', 0):v.get('byteOffset', 0)+v['byteLength']] for v in views]

    def add_view(payload):
        i = len(chunks)
        chunks.append(payload)
        views.append({'buffer': 0, 'byteLength': len(payload)})
        return i

    names = ['Port | fitted console liner | upholstery stitching',
             'Starboard | fitted console liner | upholstery stitching', 'Stick boot | circular lower topstitch']
    textures = []
    for label, pixels in zip(('thread coverage', 'thread normal', 'thread roughness'), thread_maps()):
        doc['images'].append(dict(name=label, bufferView=add_view(pixels), mimeType='image/png'))
        textures.append({'index': len(doc['textures'])})
        doc['textures'].append({'source': len(doc['images'])-1})

    for name in names:
        node = next(n for n in doc['nodes'] if n['name'] == name)
        prim, = doc['meshes'][node['mesh']]['primitives']
        mat = doc['materials'][prim['material']]
        pos, normals, uv, indices = [], [], [], []
        for centers, ns, radius in ribbons(bpy.context.scene.objects[name]):
            base = len(pos)
            for k, (p, normal) in enumerate(zip(centers, ns)):
                tangent = centers[min(2,k+1)] - centers[max(0,k-1)]
                side = normal.cross(tangent).normalized()
                for sign in (-1, 1):
                    pos.append(gltf_vector(p + side * (radius * sign)))
                    normals.append(gltf_vector(normal))
                    uv.append((k / 2, (1-sign)/2))
            indices.extend(base+i for i in (0,2,3,0,3,1,2,4,5,2,5,3))
        attrs = prim['attributes']
        for accessor, rows, fmt in [(attrs['POSITION'],pos,'3f'),(attrs['NORMAL'],normals,'3f'),
                                    (attrs['TEXCOORD_0'],uv,'2f'),(prim['indices'],[(i,) for i in indices],'H')]:
            a = doc['accessors'][accessor]
            v = a['bufferView']
            assert sum(b.get('bufferView') == v for b in doc['accessors']) == 1
            payload = b''.join(struct.pack('<'+fmt,*row) for row in rows)
            chunks[v] = payload
            views[v].pop('byteStride', None)
            views[v]['byteLength'] = len(payload)
            a.update(componentType=5123 if fmt=='H' else 5126,count=len(rows),byteOffset=0)
            for key, fn in [('min', min), ('max', max)]:
                if key in a: a[key]=[fn(c) for c in zip(*rows)]
        pbr=mat['pbrMetallicRoughness']
        pbr.update(baseColorTexture=textures[0],metallicRoughnessTexture=textures[2],roughnessFactor=1)
        mat.update(normalTexture=textures[1],alphaMode='MASK',alphaCutoff=.4)
        # The original boot thread used its sole UV set for contact AO. The
        # binding beneath this submillimetre thread retains its complete AO map.
        mat.pop('occlusionTexture',None)
    packed=bytearray()
    for v,chunk in zip(views,chunks):
        packed.extend(bytes(-len(packed)%4))
        v['byteOffset']=len(packed)
        packed.extend(chunk)
    packed.extend(bytes(-len(packed)%4))
    doc['buffers'][0]['byteLength']=len(packed)
    j=json.dumps(doc,separators=(',',':')).encode()
    j+=b' '*(-len(j)%4)
    output=path.with_suffix('.tmp')
    output.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(j)+len(packed),len(j),0x4e4f534a)+j+
                       struct.pack('<II',len(packed),0x004e4942)+packed)
    output.replace(path)


if __name__ == '__main__':
    optimize(Path(bpy.data.filepath).with_suffix('.glb'))
