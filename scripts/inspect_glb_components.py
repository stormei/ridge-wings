import bpy
import sys
from mathutils import Vector


source = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)

target = max(
    (obj for obj in bpy.context.scene.objects if obj.type == "MESH"),
    key=lambda obj: len(obj.data.vertices),
)
target.select_set(True)
bpy.context.view_layer.objects.active = target
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.separate(type="LOOSE")
bpy.ops.object.mode_set(mode="OBJECT")
bpy.context.view_layer.update()

parts = []
for obj in bpy.context.selected_objects:
    if obj.type != "MESH":
        continue
    corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    low = Vector((min(v.x for v in corners), min(v.y for v in corners), min(v.z for v in corners)))
    high = Vector((max(v.x for v in corners), max(v.y for v in corners), max(v.z for v in corners)))
    size = high - low
    center = (high + low) / 2
    parts.append((len(obj.data.vertices), size.length, obj, low, high, size, center))

for index, (_, _, obj, low, high, size, center) in enumerate(
    sorted(parts, key=lambda item: (item[0], item[1]), reverse=True), 1
):
    if not (
        max(abs(low.y), abs(high.y)) > 2.0
        or high.x > 3.0
        or (high.z > 0.55 and -1.0 < center.x < 0.2)
    ):
        continue
    print(
        f"PART {index:02d} verts={len(obj.data.vertices):5d} "
        f"size={tuple(round(v, 3) for v in size)} "
        f"center={tuple(round(v, 3) for v in center)} "
        f"low={tuple(round(v, 3) for v in low)} high={tuple(round(v, 3) for v in high)}"
    )
