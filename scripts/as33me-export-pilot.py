"""Export only the fitted first-person pilot from AS33-Me-electric.blend.

Run with Blender in background. Vertices stay in aircraft rest space. Collapse
the native hook + parent rigs to four skin joints shared by all six draws.
The cockpit and its lighting atlas remain separate, byte-stable assets.
"""
import json
import math
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
import numpy as np


def y_up(v):
    return v.x, v.z, -v.y


def occluders(scene, pilot):
    # Only local contacts are baked. Keep cast shadows from the canopy, etc.
    # dynamic, and exclude the loose unoccupied-seat restraints.
    near = ('R2 Right hand palm', 'R2 Trim paddle', 'R2 Green trim', 'R2 Rear switch',
            'R2 Pedal ', 'R2 Upholstery panel', 'R2 Heel', 'R2 Backrest hinge')
    points, faces = [], []
    for obj in [*pilot, *(o for o in scene.objects if o.type == 'MESH' and o.name.startswith(near))]:
        base = len(points)
        world = obj.matrix_world
        points.extend(world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(base + j for j in t.vertices) for t in obj.data.loop_triangles)
    return BVHTree.FromPolygons(points, faces, all_triangles=True)


def hemisphere(count):
    for i in range(count):
        r = math.sqrt((i + .5) / count)
        a = i * math.pi * (3 - math.sqrt(5))
        yield Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r*r)))


SAMPLES = tuple(hemisphere(96))


def contact(tree, p, n):
    rot = n.to_track_quat('Z', 'Y')
    start = p + .00016 * n
    blocked = 0
    for ray in SAMPLES:
        hit = tree.ray_cast(start, rot @ ray, .048)[3]
        if hit is not None:
            blocked += (1 - hit / .048) ** 2
    return 1 - .885 * blocked / len(SAMPLES)


def part(obj, tree):
    mesh, world = obj.data, obj.matrix_world
    normal_matrix = world.to_3x3().inverted().transposed()
    group = obj.name[3:5]
    joint = {'LH': 0, 'LA': 0, 'RH': 1, 'RA': 1, 'LF': 2, 'LT': 2, 'RF': 3, 'RT': 3}[group]
    hook = next((m for m in obj.modifiers if m.type == 'HOOK'), None)
    if hook:
        vg = obj.vertex_groups[hook.vertex_group].index
    nodes = obj.active_material.node_tree.nodes
    shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    rough = shader.inputs['Roughness'].default_value
    finish = obj.active_material['PF finish']

    def tint(name, index=2):
        return Vector(nodes[name].inputs[index].default_value[:3])

    lo, hi = tint('Dye', 1), tint('Dye')
    warmth = tint('Knuckles & joints') if 'Knuckles & joints' in nodes else None
    vein = tint('Subdermal colour') if 'Subdermal colour' in nodes else None
    attrs = {a.name: a.data for a in mesh.attributes if a.data_type == 'FLOAT'}
    wash = tint('Worn knee') if 'Worn knee' in nodes else None

    for v in mesh.vertices:
        p, n = world @ v.co, (normal_matrix @ v.normal).normalized()
        if not n.length_squared:
            n = Vector((0, 0, 1))
        w = next((g.weight for g in v.groups if g.group == vg), 0.) if hook else 1.
        # The shader's broad dye, joint flush and vein tint are sampled once.
        # Leave the fine folds for the fragment shader, in rest coordinates.
        dye = .53 + .38 * noise.noise(p * (62 if warmth else 44), noise_basis='PERLIN_ORIGINAL')
        color = lo.lerp(hi, min(1, max(0, dye)))
        dist, fold = 0., 0.
        if 'Blood flow' in attrs:
            color = color.lerp(warmth, .86 * attrs['Blood flow'][v.index].value)
        if vein:
            color = color.lerp(vein, .34 * attrs['Vein mask'][v.index].value)
            dist = attrs['Fold distance'][v.index].value
            fold = attrs['Fold weight'][v.index].value
        if wash:
            color = color.lerp(wash, .59 * attrs['PF fabric wash'][v.index].value)
        ao = contact(tree, p, n)
        if finish == 0:
            # Preserve a warm tint in the shaded valleys and reduce the
            # near-white hotspot on the web between the thumb and index.
            color.x *= 1 + .19 * (1 - ao)
            color.z *= .96
        if group in ('LF','RF'):
            # Falloff into the enclosed footwell and edge scuffing.
            color *= .76-.2*min(1,max(0,(p.z-.38)/.17))
            if finish==8:
                rough+=.072*noise.noise(p*145)
        if finish==10:
            color *= .83+.17*ao
        if group=='RH' and finish==0:
            color.y *= .88+.12*ao
            color.z *= .84+.16*ao
        color *= ao
        yield (y_up(p), y_up(n), (*color, 1.), (joint, 0, 0, 0),
               (w, 1-w, 0, 0), (rough, finish/16., .5 + dist / 36, fold))


class PilotFile:
    def __init__(self, straps, lift):
        self.data = bytearray()
        self.asset = {
            'asset': {'version': '2.0', 'generator': 'Flightline / AS 33 Me pilot fit'},
            'scene': 0, 'scenes': [{'name': 'PF Pilot', 'nodes': [0],
                                    'extras': {'restraints': straps, 'heelLift': lift}}],
            'nodes': [{'name': 'PF Rig', 'children': [1, 2, 3, 4]},
                      {'name': 'PF Rest'}, {'name': 'PF Grip'}, {'name': 'PF Left'}, {'name': 'PF Right'}],
            'skins': [{'joints': [1, 2, 3, 4], 'skeleton': 0}],
            'materials': [{'name': 'PF Cloth and skin', 'pbrMetallicRoughness':
                           {'roughnessFactor': .65, 'metallicFactor': 0}}],
            'meshes': [], 'accessors': [], 'bufferViews': []
        }

    def maps(self):
        # The custom shader reads independent linear data channels. Do not
        # treat the fourth channel as opacity or bind the fields as colour.
        self.asset['samplers'] = [{'minFilter': 9987, 'magFilter': 9729, 'wrapS': 10497, 'wrapT': 10497}]
        views = self.asset['bufferViews']
        images, textures = [], []
        for name in ('PF grain and knit', 'PF seams and ribbing', 'PF fit and wear'):
            data = bpy.data.images[name].packed_file.data
            assert data.startswith(b'\x89PNG')
            self.data.extend(bytes(-len(self.data)%4))
            images.append({'name': name, 'mimeType':'image/png', 'bufferView':len(views)})
            textures.append({'name':name, 'source':len(textures), 'sampler':0})
            views.append({'buffer':0, 'byteOffset':len(self.data), 'byteLength':len(data)})
            self.data.extend(data)
        self.asset.update(images=images, textures=textures)
        self.asset['scenes'][0]['extras']['surfaceMaps'] = {'micro':0, 'tailoring':1, 'wear':2}

    def add(self, values, kind='f', bounds=False):
        a = np.asarray(values)
        if kind == 'H':
            a = np.rint(np.clip(a, 0, 1) * 65535)
        if kind == 'index':
            kind = 'S' if a.max() < 65535 else 'I'
        a = a.astype('<H' if kind == 'S' else '<' + kind)
        self.data.extend(bytes(-len(self.data) % 4))
        views = self.asset['bufferViews']
        views.append({'buffer': 0, 'byteOffset': len(self.data), 'byteLength': a.nbytes})
        self.data.extend(a.tobytes())
        entry = {'bufferView': len(views) - 1, 'count': len(a),
                 'componentType': {'B': 5121, 'H': 5123, 'S': 5123, 'I': 5125, 'f': 5126}[kind],
                 'type': 'SCALAR' if a.ndim == 1 else 'VEC' + str(a.shape[1])}
        if bounds:
            entry.update(min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist())
        if kind == 'H':
            entry['normalized'] = True
        self.asset['accessors'].append(entry)
        return len(self.asset['accessors']) - 1

    def limb(self, name, objects, tree):
        vertices, indices = [], []
        for obj in objects:
            data = list(part(obj, tree))
            uv = obj.data.uv_layers['PF grain'].data
            detail = obj.data.uv_layers['PF wear'].data
            # Blender has per-corner UVs. Split only the UV seams while
            # sharing the same rest normals, colours and joint weights.
            unique = {}
            for tri in obj.data.loop_triangles:
                for j, loop in zip(tri.vertices, tri.loops):
                    u, v = uv[loop].uv
                    a, b = detail[loop].uv
                    assert 0 <= a <= 1 and 0 <= b <= 1
                    key = (j, round(u,6), round(v,6), round(a,6), round(b,6))
                    if key not in unique:
                        unique[key] = len(vertices)
                        vertices.append((*data[j], (u, 1-v), (a, 1-b)))
                    indices.append(unique[key])
        pos, normal, color, joints, weights, finish, coords, wear = zip(*vertices)
        attrs = {'POSITION': self.add(pos, bounds=True), 'NORMAL': self.add(normal),
                 'TEXCOORD_0': self.add(coords), 'TEXCOORD_1': self.add(wear, 'H'),
                 'COLOR_0': self.add(color, 'H'), 'JOINTS_0': self.add(joints, 'B'),
                 'WEIGHTS_0': self.add(weights, 'H'), '_SURFACE': self.add(finish, 'H')}
        meshes = self.asset['meshes']
        self.asset['scenes'][0]['nodes'].append(len(self.asset['nodes']))
        self.asset['nodes'].append({'name': 'PF ' + name, 'mesh': len(meshes), 'skin': 0})
        meshes.append({'primitives': [{'attributes': attrs, 'indices': self.add(indices, 'index'), 'material': 0}]})
        print(name, len(vertices), 'vertices,', len(indices)//3, 'triangles', flush=True)

    def write(self, path):
        self.data.extend(bytes(-len(self.data) % 4))
        self.asset['buffers'] = [{'byteLength': len(self.data)}]
        header = json.dumps(self.asset, separators=(',', ':'), allow_nan=False).encode()
        header += b' ' * (-len(header) % 4)
        with path.open('wb') as f:
            f.write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(header) + len(self.data), len(header), b'JSON'))
            f.write(header)
            f.write(struct.pack('<I4s', len(self.data), b'BIN\0'))
            f.write(self.data)


def export(path):
    scene = bpy.context.scene
    scene.frame_set(1)
    pilot = sorted((o for o in scene.objects if o.type == 'MESH' and o.name.startswith('PF.')), key=lambda o: o.name)
    assert len(pilot) == 44
    assert all(o.data.uv_layers.get('PF grain') and o.data.uv_layers.get('PF wear') for o in pilot)
    tree = occluders(scene, pilot)
    straps = sorted(o.name for o in bpy.data.collections['R2   06  Restraints'].all_objects)
    c = scene.objects['PF | Heel lift L'].constraints['Heel lift along tread']
    glb = PilotFile(straps, {'angle': c.from_min_x_rot, 'distance': c.to_min_z})
    for name, groups in [('Stick hand', ('RH', 'RA')), ('Resting hand', ('LH', 'LA')),
                         ('Left leg', ('LT',)), ('Right leg', ('RT',)),
                         ('Left shoe', ('LF',)), ('Right shoe', ('RF',))]:
        glb.limb(name, [o for o in pilot if o.name[3:5] in groups], tree)
    glb.maps()
    glb.write(path)


if __name__ == '__main__':
    export(Path(sys.argv[sys.argv.index('--') + 1]))
