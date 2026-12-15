import bpy
import sys
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
sources=[argument for argument in sys.argv if argument.endswith('.glb')]
source=sources[-1] if sources else "/Users/eivindstormyr/Documents/ChatGPT/flightsim/public/models/sailplane/glider.glb"
bpy.ops.import_scene.gltf(filepath=source)
if "--deflected" in sys.argv:
    from math import radians
    for name, axis, angle in (
        ("AILERON_L", "X", -18), ("AILERON_R", "X", 18),
        ("ELEVATOR", "X", -20), ("RUDDER", "Z", 22),
        ("AIRBRAKE_L", "X", 58), ("AIRBRAKE_R", "X", 58),
    ):
        if name in bpy.data.objects:
            bpy.data.objects[name].rotation_euler.rotate_axis(axis, radians(angle))

scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "MATERIAL"
scene.display.shading.show_shadows = True
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = "WORLD"
scene.render.resolution_x = 1400
scene.render.resolution_y = 700
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.world = bpy.data.worlds.new("ReferenceWorld")
scene.world.color = (0.04, 0.04, 0.04)

camera_data = bpy.data.cameras.new("ReferenceCamera")
camera = bpy.data.objects.new("ReferenceCamera", camera_data)
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.type = "ORTHO"

def point_camera(position, target, ortho, path):
    camera.location = position
    camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
    camera.data.ortho_scale = ortho
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

point_camera((0, 0, 25), (0, 0, 0), 17, "/private/tmp/glider_top.png")
point_camera((18, 0, 1), (0, 0, 0.25), 7.5, "/private/tmp/glider_front.png")
point_camera((0, -18, 1), (0, 0, 0.25), 7.5, "/private/tmp/glider_side.png")
