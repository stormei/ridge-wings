import bpy
import sys
from mathutils import Vector


source = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)

if "--hide-powerplant" in sys.argv:
    for name in ("COCKPIT_AND_POWERPLANT", "POWERPLANT_COVER"):
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = True

palette = [
    (0.95, 0.18, 0.12, 1),
    (0.12, 0.65, 1.0, 1),
    (0.25, 0.9, 0.3, 1),
    (1.0, 0.65, 0.08, 1),
    (0.72, 0.25, 1.0, 1),
    (1.0, 0.2, 0.68, 1),
]
for index, obj in enumerate(obj for obj in bpy.context.scene.objects if obj.type == "MESH"):
    material = bpy.data.materials.new(f"layer-{obj.name}")
    material.diffuse_color = palette[index % len(palette)]
    print("LAYER", index, obj.name, palette[index % len(palette)])
    obj.data.materials.clear()
    obj.data.materials.append(material)

scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "MATERIAL"
scene.display.shading.show_shadows = True
scene.display.shading.show_cavity = True
scene.render.resolution_x = 1400
scene.render.resolution_y = 700
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.world = bpy.data.worlds.new("LayerWorld")
scene.world.color = (0.025, 0.025, 0.025)

camera_data = bpy.data.cameras.new("LayerCamera")
camera = bpy.data.objects.new("LayerCamera", camera_data)
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.type = "ORTHO"


def render(position, target, ortho, path):
    camera.location = position
    camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = ortho
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


render((0, 0, 25), (0, 0, 0), 18, "/private/tmp/ask21_layers_top.png")
render((18, 0, 1), (0, 0, 0.25), 9, "/private/tmp/ask21_layers_side.png")
