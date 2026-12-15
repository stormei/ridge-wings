"""Editable, reversible AS33ME cockpit pass informed by AvAngel's Got Friends review.
Run with Blender --background --python scripts/as33me-reference-quality.py.
References are observations, never extracted commercial meshes or textures.
"""
import bpy, bmesh, math, json, random
from pathlib import Path
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[1] / 'aircraft/as33-me'
WORK = ROOT / 'authoring/reference-quality'
WORK.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / 'AS33-Me-electric.glb'))
scene = bpy.context.scene
scene.frame_set(0)
bpy.context.view_layer.update()
# Start from the current panel/radio revision, including evaluated edge radii.
for filename in ['AS33-Me-panel-refinement.glb', 'AS33-Me-radio-refinement.glb']:
    previous = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / filename))
    bpy.context.view_layer.update()
    imported = set(bpy.data.objects) - previous
    for part in imported:
        name = part.get('as33ReplaceName')
        if name and part.type == 'MESH':
            target = bpy.data.objects.get(name)
            if target and target not in imported:
                data = part.data.copy()
                data.transform(target.matrix_world.inverted() @ part.matrix_world)
                target.data = data
    for part in imported:
        bpy.data.objects.remove(part, do_unlink=True)

N = Vector((0, .9919, .1265)).normalized()
U = Vector((0, -N.z, N.y))
X = Vector((1, 0, 0))
parts = []

def mat(name, color, roughness, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Metallic'].default_value = metal
    return m

anodised = mat('AS33 quality | satin graphite instrument alloy', (.014, .019, .027), .46, .22)
grip = mat('AS33 quality | fine fluted elastomer', (.032, .036, .043), .49)
keys = mat('AS33 quality | tactile softkey polymer', (.045, .049, .054), .57)

# Exportable tangent-space microfinish. The subtle grain breaks up perfectly
# smooth plastic highlights without looking like large dents at cockpit scale.
random.seed(33)
grain = bpy.data.images.new('AS33 quality | moulded polymer micro-normal', width=128, height=128)
grain.colorspace_settings.name = 'Non-Color'
pixels = []
for i in range(128*128):
    pixels.extend((.5+random.uniform(-.025,.025), .5+random.uniform(-.025,.025), 1, 1))
grain.pixels.foreach_set(pixels)
grain.pack()
for material in [grip, keys]:
    nodes = material.node_tree.nodes
    p = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    texture = nodes.new('ShaderNodeTexImage'); texture.image = grain
    normal = nodes.new('ShaderNodeNormalMap'); normal.inputs['Strength'].default_value = .32
    material.node_tree.links.new(texture.outputs['Color'], normal.inputs['Color'])
    material.node_tree.links.new(normal.outputs['Normal'], p.inputs['Normal'])

def lathe(obj, centre, profile, material, flutes=0, amplitude=0):
    steps = 144
    vertices, faces = [], []
    for radius, depth in profile:
        for j in range(steps):
            angle = 2 * math.pi * j / steps
            r = radius + (amplitude * (.5 + .5 * math.cos(flutes * angle)) if flutes else 0)
            vertices.append(centre + X * (r * math.cos(angle)) + U * (r * math.sin(angle)) + N * depth)
    for k in range(len(profile)):
        for j in range(steps):
            faces.append((k*steps+j, k*steps+(j+1)%steps, ((k+1)%len(profile))*steps+(j+1)%steps, ((k+1)%len(profile))*steps+j))
    data = bpy.data.meshes.new(obj.name + ' | turned profile')
    data.from_pydata(vertices, [], faces)
    uv = data.uv_layers.new(name='Instrument grip coordinates')
    for polygon in data.polygons:
        for loop in polygon.loop_indices:
            vi = data.loops[loop].vertex_index
            uv.data[loop].uv = ((vi % steps)/steps, (vi//steps)/len(profile))
    bm = bmesh.new(); bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data); bm.free()
    data.transform(obj.matrix_world.inverted())
    obj.data = data
    data.materials.append(material)
    for p in data.polygons: p.use_smooth = True
    parts.append(obj)

# Retain native instrument centres and footprints. Closed radial profiles have
# a 0.55 mm rolled highlight, recessed shoulder and a dark inner return.
for name in ['Winter ASI mounting lip', 'Mechanical vario mounting lip']:
    o = bpy.data.objects[name]
    corners = [o.matrix_world @ Vector(v) for v in o.bound_box]
    centre = sum(corners, Vector()) / 8
    lathe(o, centre, [(.0230,-.003),(.02325,-.0025),(.02325,.0008),(.0230,.0015),(.0228,.0018),(.0224,.0033),(.0221,.0036),(.02145,.0036),(.0208,.0027),(.0206,.0010),(.0206,-.003)], anodised)

for o in list(bpy.data.objects):
    if o.type != 'MESH': continue
    if o.name.startswith('LX9070 corner encoder'):
        corners = [o.matrix_world @ Vector(v) for v in o.bound_box]
        centre = sum(corners, Vector()) / 8
        # A narrow centre bore closes behind the visible cap; no zero-radius
        # rings or coincident triangles at the pole.
        if o.name.endswith(('.002','.003')):
            profile=[(.00035,-.004),(.0055,-.004),(.0061,-.0033),(.0061,.0015),(.0057,.0022),(.0039,.0022),(.0039,.0085),(.00365,.0092),(.00035,.0092)]
        else:
            profile=[(.00035,-.004),(.0045,-.004),(.0050,-.0034),(.0050,.0038),(.0046,.0046),(.0039,.0049),(.00035,.0049)]
        lathe(o, centre, profile, grip, 36, .00018)
    elif o.name.startswith('LX9070 softkey'):
        o.data.materials.clear(); o.data.materials.append(keys)
        bevel = o.modifiers.new('Softkey edge highlight | 0.15 mm', 'BEVEL')
        bevel.width = .00015; bevel.segments = 3
        parts.append(o)

for name, width in [('LX9070 case',.00065), ('LX9070 bonded cover glass | bevelled lens seat',.00028)]:
    o = bpy.data.objects[name]
    bevel = o.modifiers.new('Moulded instrument edge radius', 'BEVEL')
    bevel.width = width; bevel.segments = 3
    o.data.materials.clear(); o.data.materials.append(anodised)
    parts.append(o)

# Keep authored texture detail and contact occlusion. Only calibrate the
# resin coating and anti-glare hood, which were too similar under daylight.
for name in ['Instrument faces • photo layout', 'Instrument panel and coaming', 'Instrument hood | padded upper lip']:
    o = bpy.data.objects[name]
    for slot in o.material_slots:
        m = slot.material.copy(); slot.material = m
        p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        if 'photo layout' in name:
            p.inputs['Roughness'].default_value = .44
            p.inputs['Coat Weight'].default_value = .16
            p.inputs['Coat Roughness'].default_value = .30
        else:
            p.inputs['Roughness'].default_value = .76 if 'coaming' in name else .69
            p.inputs['Coat Weight'].default_value = 0
        m.name = 'AS33 quality | ' + m.name
    parts.append(o)

scene['as33_quality_revision'] = 2
scene['as33_quality_reference'] = 'AvAngel Got Friends AS33 Me review FfcccIkrP2Q, cockpit 03:12, instruments 04:02'
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'AS33-Me-reference-quality.blend'))
exports, checks = [], {}
deps = bpy.context.evaluated_depsgraph_get()
for o in parts:
    data = bpy.data.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
    data.transform(o.matrix_world)
    copy = bpy.data.objects.new('quality ' + o.name, data)
    scene.collection.objects.link(copy)
    copy['as33ReplaceName'] = o.name
    exports.append(copy)
    if 'mounting lip' in o.name or 'corner encoder' in o.name:
        bm = bmesh.new(); bm.from_mesh(data)
        checks[o.name] = {'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges), 'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces), 'volumeM3':bm.calc_volume(signed=True)}
        bm.free()
bpy.ops.object.select_all(action='DESELECT')
for o in exports: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(ROOT / 'AS33-Me-reference-quality.glb'), export_format='GLB', use_selection=True, export_apply=True, export_animations=False, export_extras=True)
report = {'revision':2,'reference':'https://www.youtube.com/watch?v=FfcccIkrP2Q', 'shots':{'cockpit':192,'instruments':242}, 'parts':[o['as33ReplaceName'] for o in exports], 'surfaceChecks':checks, 'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in exports)}
(WORK / 'quality-report.json').write_text(json.dumps(report, indent=2))
print(json.dumps(report), flush=True)
