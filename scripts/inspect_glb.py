import bpy
import sys


def arg_after_separator():
    return sys.argv[sys.argv.index("--") + 1]


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=arg_after_separator())
bpy.context.view_layer.update()

print("SCENE OBJECTS")
for obj in bpy.context.scene.objects:
    dimensions = tuple(round(value, 4) for value in obj.dimensions)
    location = tuple(round(value, 4) for value in obj.location)
    materials = [slot.material.name if slot.material else "<none>" for slot in obj.material_slots]
    print(f"{obj.type:8} {obj.name!r:40} dims={dimensions} loc={location} materials={materials}")

mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
if mesh_objects:
    xs, ys, zs = [], [], []
    for obj in mesh_objects:
        for corner in obj.bound_box:
            world = obj.matrix_world @ __import__("mathutils").Vector(corner)
            xs.append(world.x)
            ys.append(world.y)
            zs.append(world.z)
    print("WORLD BOUNDS", (min(xs), max(xs)), (min(ys), max(ys)), (min(zs), max(zs)))

print("MATERIALS")
for material in bpy.data.materials:
    print(material.name, "blend=", material.surface_render_method if hasattr(material, "surface_render_method") else material.blend_method)

print("ACTIONS", [action.name for action in bpy.data.actions])
