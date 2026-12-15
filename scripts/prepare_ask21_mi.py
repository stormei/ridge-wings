import bpy
import math
import os
import sys
from mathutils import Matrix, Vector


def args_after_separator():
    marker = sys.argv.index("--") + 1
    return sys.argv[marker:]


def world_bounds(obj):
    corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    low = Vector((min(v.x for v in corners), min(v.y for v in corners), min(v.z for v in corners)))
    high = Vector((max(v.x for v in corners), max(v.y for v in corners), max(v.z for v in corners)))
    return low, high, high - low, (high + low) / 2


def make_pivot(name, location, root):
    pivot = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(pivot)
    pivot.parent = root
    pivot.location = location
    pivot.empty_display_type = "ARROWS"
    pivot.empty_display_size = 0.28
    return pivot


def reparent_preserving_world(obj, parent):
    world_matrix = obj.matrix_world.copy()
    bpy.context.view_layer.update()
    obj.parent = parent
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.matrix_basis = parent.matrix_world.inverted() @ world_matrix


def join_meshes(objects, name):
    objects = [obj for obj in objects if obj and obj.name in bpy.data.objects]
    if not objects:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name
    return objects[0]


def make_closed_hatch(root, material):
    # Rebuild the upper fuselage as a low, rounded ASK 21-style turtledeck.
    # The Mi's open engine bay must not read as a raised hatch or a centre ridge.
    # Stations are (longitudinal Y, half-width X, crown Z, edge Z).
    sections = [
        (-1.08, 0.355, -0.105, -0.285),
        (-0.82, 0.360, -0.108, -0.292),
        (-0.48, 0.350, -0.114, -0.296),
        (-0.12, 0.335, -0.123, -0.296),
        (0.28, 0.310, -0.137, -0.292),
        (0.70, 0.280, -0.154, -0.284),
        (1.08, 0.247, -0.176, -0.276),
        (1.42, 0.215, -0.201, -0.270),
        (1.68, 0.190, -0.222, -0.266),
    ]
    lateral_samples = 9
    vertices = []
    for y, width, crown, edge in sections:
        for column in range(lateral_samples):
            lateral = -1.0 + 2.0 * column / (lateral_samples - 1)
            # Cosine-squared gives a broad, smooth crown and tangent side blend.
            blend = math.cos(abs(lateral) * math.pi * 0.5) ** 2
            z = edge + (crown - edge) * blend
            vertices.append((width * lateral, y, z))
    faces = []
    for section in range(len(sections) - 1):
        row = section * lateral_samples
        next_row = row + lateral_samples
        for column in range(lateral_samples - 1):
            faces.append((row + column, row + column + 1, next_row + column + 1, next_row + column))
    mesh = bpy.data.meshes.new("Smooth closed turtledeck mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    hatch = bpy.data.objects.new("TURTLEDECK_CLOSED", mesh)
    bpy.context.scene.collection.objects.link(hatch)
    hatch.parent = root
    if material:
        mesh.materials.append(material)
    solidify = hatch.modifiers.new("Composite shell thickness", "SOLIDIFY")
    solidify.thickness = 0.018
    solidify.offset = -0.65
    bevel = hatch.modifiers.new("Soft composite perimeter", "BEVEL")
    bevel.width = 0.012
    bevel.segments = 3
    bevel.limit_method = "ANGLE"
    return hatch


source, destination, blend_destination = args_after_separator()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)

# Normalize geometry without leaving a rotated parent, keeping each control
# pivot's local X axis aligned with the wing/elevator hinge line.
source_roots = [obj for obj in bpy.context.scene.objects if obj.parent is None]
normalization = Matrix.Rotation(math.radians(90), 4, "Z")
for obj in source_roots:
    obj.matrix_world = normalization @ obj.matrix_world

model_root = bpy.data.objects.new("ASK21_MI_HELIJAH", None)
bpy.context.scene.collection.objects.link(model_root)
for obj in source_roots:
    reparent_preserving_world(obj, model_root)
model_root["source"] = "ASK 21 Mi by helijah on Sketchfab"
model_root["license"] = "CC BY 4.0"
model_root["modified"] = "Motor removed, bay closed, animated controls, normalized axes, simulator markers"

# The engine, propeller, mast, and deployed bay hardware occupy these layers.
for name in ("Object_5", "Object_6"):
    obj = bpy.data.objects.get(name)
    if obj:
        bpy.data.objects.remove(obj, do_unlink=True)

semantic_names = {
    "Object_3": "INSTRUMENT_PANEL_TEXTURED",
    "Object_4": "AIRFRAME",
    "Object_12": "COCKPIT_INTERIOR",
    "Object_13": "INSTRUMENT_PANEL_REAR",
    "Object_17": "GLASS_INTERIOR",
    "Object_18": "GLASS_EXTERIOR",
}
for source_name, semantic_name in semantic_names.items():
    obj = bpy.data.objects.get(source_name)
    if obj:
        obj.name = semantic_name

# Split the authored exterior shell into its existing loose components.
airframe = bpy.data.objects.get("AIRFRAME")
bpy.ops.object.select_all(action="DESELECT")
airframe.select_set(True)
bpy.context.view_layer.objects.active = airframe
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.separate(type="LOOSE")
bpy.ops.object.mode_set(mode="OBJECT")
bpy.context.view_layer.update()
airframe_parts = [obj for obj in bpy.context.selected_objects if obj.type == "MESH"]

pivots = {
    "AILERON_L": make_pivot("AILERON_L", (-6.55, -1.16, 0.03), model_root),
    "AILERON_R": make_pivot("AILERON_R", (6.55, -1.16, 0.03), model_root),
    "ELEVATOR": make_pivot("ELEVATOR", (0.0, 3.80, 0.812), model_root),
    "RUDDER": make_pivot("RUDDER", (0.0, 3.79, 0.15), model_root),
    "AIRBRAKE_L": make_pivot("AIRBRAKE_L", (-3.45, -1.13, -0.005), model_root),
    "AIRBRAKE_R": make_pivot("AIRBRAKE_R", (3.45, -1.13, -0.005), model_root),
}
counts = {name: 0 for name in pivots}
removed_doors = 0
static_parts = []
for part in airframe_parts:
    low, high, size, center = world_bounds(part)
    group = None
    if abs(center.x) > 5.0 and size.x > 2.5 and 0.45 < size.y < 0.60:
        group = "AILERON_L" if center.x < 0 else "AILERON_R"
    elif low.y >= 3.78 and size.x > 2.8 and high.z > 0.76 and size.z < 0.10:
        group = "ELEVATOR"
    elif center.y > 3.90 and size.z > 1.0 and size.x < 0.06:
        group = "RUDDER"
    elif 2.5 < abs(center.x) < 4.5 and size.x > 1.3 and 0.12 < size.y < 0.18:
        group = "AIRBRAKE_L" if center.x < 0 else "AIRBRAKE_R"
    elif abs(center.x) < 0.31 and 0.20 < center.y < 0.75 and size.y > 1.5:
        bpy.data.objects.remove(part, do_unlink=True)
        removed_doors += 1
        continue
    if group:
        counts[group] += 1
        part.name = f"{group}_SHELL_{counts[group]:02d}"
        reparent_preserving_world(part, pivots[group])
    else:
        static_parts.append(part)

join_meshes(static_parts, "AIRFRAME")
for name, pivot in pivots.items():
    join_meshes(list(pivot.children), f"{name}_MESH")

# Group both original canopy shells for consistent exterior/cockpit visibility.
glass_group = bpy.data.objects.new("GLASS", None)
bpy.context.scene.collection.objects.link(glass_group)
glass_group.parent = model_root
for name in ("GLASS_INTERIOR", "GLASS_EXTERIOR"):
    canopy = bpy.data.objects.get(name)
    if canopy:
        reparent_preserving_world(canopy, glass_group)

make_closed_hatch(model_root, bpy.data.materials.get("DefaultWhite"))

physics_cg = make_pivot("PHYSICS_CG", (0.0, 0.0, 0.0), model_root)
physics_cg.empty_display_type = "PLAIN_AXES"
cockpit_camera = make_pivot("COCKPIT_CAMERA", (0.0, -2.72, -0.12), model_root)
cockpit_camera.empty_display_type = "PLAIN_AXES"

for obj in bpy.context.scene.objects:
    if obj.type == "MESH":
        for polygon in obj.data.polygons:
            polygon.use_smooth = True

print("CONTROL PARTS", counts, "REMOVED BAY DOORS", removed_doors)
if any(count == 0 for count in counts.values()):
    raise RuntimeError(f"Control-surface extraction incomplete: {counts}")

os.makedirs(os.path.dirname(destination), exist_ok=True)
os.makedirs(os.path.dirname(blend_destination), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=blend_destination)
bpy.ops.export_scene.gltf(
    filepath=destination,
    export_format="GLB",
    export_apply=True,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
)
print(f"Prepared {destination}")
