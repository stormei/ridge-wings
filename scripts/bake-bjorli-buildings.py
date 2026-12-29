"""Blender background job. Pass the directory of surface-pass-5 originals after --."""
import json
from pathlib import Path
import struct
import sys

import bpy
import numpy as np

source = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
output = Path(__file__).resolve().parents[1] / 'public/models/bjorli'


def bake(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source / (name + '.glb')))
    obj = bpy.context.object
    mesh = obj.data
    obj.name = 'Bjorli ' + name
    mesh.uv_layers.new(name='AO')
    mesh.uv_layers.active_index = 1
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=.0016, margin_method='ADD', scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -.02))
    bpy.context.object.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4
    image = bpy.data.images.new('Contact', 2048, 2048, alpha=False, float_buffer=True)
    image.colorspace_settings.name = 'Non-Color'
    for m in mesh.materials:
        tree = m.node_tree
        target = tree.nodes.new('ShaderNodeTexImage')
        target.image = image
        ao = tree.nodes.new('ShaderNodeAmbientOcclusion')
        ao.inputs['Distance'].default_value = 2.5
        ao.samples = 16
        tree.links.new(ao.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Emission Color'])
        tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value = 1
        tree.nodes.active = target
    bpy.ops.object.bake(type='EMIT', margin=3, uv_layer='AO')
    pixels = np.empty(2048*2048*4, np.float32)
    image.pixels.foreach_get(pixels)
    np.save(source / (name + '.npy'), pixels[::4])
    np.save(source / (name + '-uv.npy'), np.array([v.uv[:] for v in mesh.uv_layers[1].data]))


# Linear base colour, roughness, metalness, surface pattern.
finishes = {
    'Weathered pale': ((.29, .34, .36), .84, 0, 'boards'),
    'Warm painted': ((.69, .54, .37), .68, 0, 'grain'),
    'Oiled terrace': ((.36, .205, .105), .77, 0, 'grain'),
    'Concrete': ((.34, .32, .29), .94, 0, 'concrete'),
    'Standing seam': ((.16, .195, .22), .44, .48, 'zinc'),
    'Galvanized': ((.235, .265, .28), .36, .6, 'zinc'),
    'Blue grey': ((.028, .065, .092), .16, .22, None),
    'Hangar cream': ((.59, .56, .48), .84, 0, 'lining'),
}


def finish(m):
    return next((v for k, v in finishes.items() if m.startswith(k)), None)


def pattern(kind):
    # Seamless 4 m square in object space. Values modulate sRGB albedo.
    rng = np.random.default_rng(73)
    y, x = np.indices((1024, 1024)) / 1024

    def noise(w, h):
        grid = rng.normal(size=(h, w))
        u, v = x*w, y*h
        i, j = u.astype(int), v.astype(int)
        a, b = u-i, v-j
        lo = grid[j, i]*(1-a) + grid[j, (i+1)%w]*a
        hi = grid[(j+1)%h, i]*(1-a) + grid[(j+1)%h, (i+1)%w]*a
        return lo*(1-b) + hi*b

    value = 224 + 4*noise(1024, 1024) + 5*noise(7, 8)
    if kind in ('boards', 'grain'):
        value += 9*noise(480, 12) + 7*noise(105, 5)
        if kind == 'boards':
            value += rng.uniform(-20, 20, 20)[(20*x).astype(int)]
            value -= 36*np.clip(1-y*3, 0, 1)*(.8+.3*noise(28, 3))
    elif kind == 'concrete':
        value += 14*noise(390, 370) + 9*noise(32, 39)
    else:
        value += 4*noise(160, 6)
    panels = {'boards': 20, 'zinc': 8, 'lining': 5}.get(kind)
    if panels:
        edge = (x*panels % 1)*1024/panels
        value += 30*(edge < 5) - 119*(edge < 3)
        value += rng.uniform(-9, 9, panels)[(x*panels).astype(int)]
    # Downsample fine grain before mip generation.
    return value.reshape(512, 2, 512, 2).mean(axis=(1, 3))


def png(values):
    import zlib

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag+data))

    h, w = values.shape
    raw = np.pad(values.clip(0, 255).astype('uint8'), ((0, 0), (1, 0)))
    header = struct.pack('>2I5B', w, h, 8, 0, 0, 0, 0)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(raw.tobytes())) + chunk(b'IEND', b'')


def export(name):
    # Reload clean materials, preserving the packing mat and its original UVs.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = source / (name + '.glb')
    bpy.ops.import_scene.gltf(filepath=str(path))
    obj = bpy.context.object
    obj.name = 'Bjorli ' + name
    mesh = obj.data
    uv = mesh.uv_layers.new(name='AO')
    uv.data.foreach_set('uv', np.load(source / (name + '-uv.npy')).astype('f').ravel())
    mesh.uv_layers.active_index = 0
    for face in mesh.polygons:
        spec = finish(mesh.materials[face.material_index].name)
        if not spec or not spec[3]:
            continue
        # Vertical grain on walls, across the roof slope on horizontal faces.
        axis = 0 if abs(face.normal.x) < .7 else 1
        for i in face.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co
            height = p.z if abs(face.normal.z) < .7 else p.y
            mesh.uv_layers[0].data[i].uv = (p[axis]/4, height/4)

    temp = source / (name + '-packed.glb')
    bpy.ops.export_scene.gltf(filepath=str(temp), export_format='GLB', use_selection=True)
    data = temp.read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20+size])
    binary = bytearray(data[28+size:])

    def texture(label, values):
        blob = png(values)
        views = gltf['bufferViews']
        images = gltf.setdefault('images', [])
        textures = gltf.setdefault('textures', [])
        views.append(dict(buffer=0, byteOffset=len(binary), byteLength=len(blob)))
        binary.extend(blob)
        binary.extend(bytes(-len(binary)%4))
        images.append(dict(name=label, mimeType='image/png', bufferView=len(views)-1))
        textures.append(dict(source=len(images)-1))
        return len(textures)-1

    ao = np.load(source / (name + '.npy')).reshape(2048, 2048)[::-1]
    print(name, 'visibility', np.percentile(ao, [0, 25, 50, 75, 100]))
    # Remove sample noise inside the three-pixel island padding.
    for axis in (0, 1):
        ao = (np.roll(ao, 1, axis) + 2*ao + np.roll(ao, -1, axis)) / 4
    contact = texture(name+' AO', 36 + 219*ao**1.6)
    tiles = {}
    for m in gltf['materials']:
        m.setdefault('extras', {})['analyticalLightAO'] = .88
        m['occlusionTexture'] = dict(index=contact, texCoord=1)
        spec = finish(m['name'])
        if spec:
            color, roughness, metal, kind = spec
            pbr = m['pbrMetallicRoughness']
            pbr.update(baseColorFactor=[*color, 1], roughnessFactor=roughness, metallicFactor=metal)
            if kind:
                if kind not in tiles:
                    tiles[kind] = texture(kind, pattern(kind))
                pbr['baseColorTexture'] = dict(index=tiles[kind])
    gltf['buffers'][0]['byteLength'] = len(binary)
    text = json.dumps(gltf, separators=(',', ':')).encode()
    text += b' '*(-len(text)%4)
    header = struct.pack('<4sIII4s', b'glTF', 2, 28+len(text)+len(binary), len(text), b'JSON')
    (output / path.name).write_bytes(header + text + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


for building in ('clubhouse', 'hangar'):
    if '--reuse' not in sys.argv:
        bake(building)
    export(building)
