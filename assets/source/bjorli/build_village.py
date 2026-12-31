"""Run from repository root in Blender after scripts/bjorli-landmark-plans.mjs."""
import bpy
import json
import math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parent
plans = json.loads(Path("tmp/b10/landmark-plans.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
up = Vector((0, 0, 1))


def point(p):
    return Vector((p[0], -p[2], p[1]))


def rgb(hexcode):
    def linear(c):
        return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4
    return [linear(((hexcode >> n) & 255)/255) for n in (16, 8, 0)]


def material(name, roughness, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    colour = m.node_tree.nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "Timber and AO"
    colour.location = (-420, 260)
    m.node_tree.links.new(colour.outputs["Color"], bsdf.inputs["Base Color"])
    return m


materials = [material("Weathered timber", .79, 0), material("Window glass", .115, .23),
             material("Folded zinc and slate", .52, .25), material("Lime trim", .64, 0),
             material("Granite and brick", .93, 0)]
materials[1]["bjorliGlass"] = True


def details(site, parts):
    angle = .766 if site == "station" else -2.082
    c, s = math.cos(angle), math.sin(angle)

    def box(x, y, z, w, h, d, tint):
        parts.append(["box", [x*c-z*s, y, x*s+z*c], w, h, d, angle, tint, None])

    def bench(x, z, base, sign):
        for dx in (-.93, .93):
            for dz in (-.17, .17):
                box(x+dx, base+.225, z+dz, .063, .45, .063, 0x242B28)
            box(x+dx, base+.68, z-sign*.215, .063, .55, .063, 0x242B28)
        for k in range(5):
            box(x, base+.47, z+k*.098-.196, 2.36, .055, .088, 0x775037)
            box(x, base+.59+.084*k, z-sign*.18, 2.36, .07, .05, 0x835C3B)

    if site == "station":
        for p in parts:
            if p[0] == "box" and p[6] == 0x513223:
                p[6] = 0x234644
        box(6.47, .055, 7.27, 7.1, .43, 2.33, 0x66503A)
        for k in range(17):
            box(6.47, .292, 6.18+.136*k, 7.12, .055, .127,
                (0xAF885A, 0xA77F52, 0xAE835C)[k % 3])
        box(6.47, .06, 8.62, 7.26, .18, .38, 0xAD895F)
        bench(5.03, 6.73, .32, 1)
        for x in (-7.7, -6.1, -4.5):
            box(x, .21, 5.52, 1.54, .49, .66, 0x594335)
            for k in range(15):
                dx = .64*math.sin(3.1*x+k*2.4)
                dz = .23*math.cos(k*4.73)
                box(x+dx, .49, 5.52+dz, .23, .21, .22, 0x445526)
                box(x+dx, .61+.052*math.sin(k), 5.52+dz, .092, .09, .09,
                    (0xC8515A, 0xEFE1B6, 0xAB4558)[k % 3])
        for k in range(11):
            box(7.88+k*.145, .892, 6.355, .13, .60, .038, 0x264948)
        box(9.19, 1.36, 6.45, .19, .038, .09, 0xCFAC6A)
    else:
        for x in (-7.22, 2.54, 11.4):
            bench(x, -22.95, .08, -1)
        for x in (-4.64, .64):
            box(x, .67, -25.8, .59, .68, .6, 0x6C4935)
            for j in range(5):
                box(x, 1.04+.125*j, -25.8, .83-.12*j, .19, .82-.12*j, 0x32462A)


def build(site, parts):
    details(site, parts)
    vertices, faces, surfaces = [], [], []

    def face(indices, tint, top=None):
        faces.append(indices)
        surfaces.append((tint, top or tint))

    for typ, *p in parts:
        if typ == 'triangle':
            n = len(vertices)
            vertices.extend(point(q) for q in p[:3])
            face([n, n+1, n+2], p[3])
            continue
        if typ == 'box':
            pos, length, height, width, a, color, top = p
            centre, axis = point(pos), Vector((math.cos(a), -math.sin(a), 0))
            vertical = up
        else:
            a, b, width, height, color = p
            a, b = point(a), point(b)
            centre, length, axis = (a+b)/2, (b-a).length, (b-a).normalized()
            if length < .001:
                continue
            vertical = axis.cross(up).cross(axis).normalized()
            if not vertical.length:
                vertical = Vector((1, 0, 0))
            top = None
        across = vertical.cross(axis)
        n = len(vertices)
        for k in range(8):
            vertices.append(centre + axis*length*((k & 1)-.5)
                            + across*width*(((k >> 1) & 1)-.5)
                            + vertical*height*((k >> 2)-.5))
        for quad in [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4),
                     (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]:
            face([n+k for k in quad], color, top)
    mesh = bpy.data.meshes.new(site)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for m in materials:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(site, mesh)
    bpy.context.collection.objects.link(obj)
    # Bake short-range visibility into each face corner. Bias rays towards
    # the face centre to avoid grazing the adjacent faces of the same board.
    tree = BVHTree.FromPolygons(vertices, faces)
    tint = mesh.color_attributes.new(name="Timber and AO", type="FLOAT_COLOR", domain="CORNER")
    directions = []
    for k in range(12):
        h = math.sqrt((k+.5)/12)
        r = math.sqrt(1-h*h)
        directions.append((r*math.cos(k*2.4), r*math.sin(k*2.4), h))
    for f, (base, top) in zip(mesh.polygons, surfaces):
        normal = f.normal
        tangent = normal.orthogonal().normalized()
        side = normal.cross(tangent)
        glass = base in (0x192125, 0x435661, 0x344959, 0x435968)
        f.material_index = (1 if glass else 2 if base in (0x343538, 0x505157, 0x232528)
                            else 3 if base == 0xEEE8D5 else 4 if base in
                            (0x342D24, 0x8E887E, 0xC39562) else 0)
        centre = f.center
        for i, v in zip(f.loop_indices, f.vertices):
            pos = vertices[v]
            start = pos.lerp(centre, .07) + .012*normal
            occ = 0
            for x, y, z in directions:
                distance = tree.ray_cast(start, x*tangent+y*side+z*normal, 1.45)[3]
                if distance is not None:
                    occ += 1-distance/1.45
            ao = 1-.77*occ/len(directions)
            paint = rgb(top if v % 8 >= 4 else base)
            tint.data[i].color = (*[channel*ao for channel in paint], 1)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=str(root/(site+'.glb')), use_selection=True,
                              export_extras=True, export_vertex_color='ACTIVE', export_yup=True)
    return obj


for site, parts in plans.items():
    build(site, parts)
# Keep the two editable models apart in the master, with local origins in GLB.
bpy.data.objects['bjorliheimen'].location.x = 70
bpy.ops.wm.save_as_mainfile(filepath=str(root/'bjorli-village.blend'), compress=True)
