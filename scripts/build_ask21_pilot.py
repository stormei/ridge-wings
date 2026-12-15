"""Build the CC0 MakeHuman pilot fitted to Flightline's ASK 21 cockpit.

Run with Blender in background mode. The runtime output is static geometry;
the source FBX retains the editable rig without imposing web skinning cost.
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
AIRCRAFT_BLEND = ROOT / "assets/source/flightgear-ask21/ask21-flightgear.blend"
SOURCE = ROOT / "assets/source/makehuman-ask21-pilot/pilot-base.fbx"
OUTPUT = ROOT / "public/models/sailplane/ask21-pilot.glb"
SOURCE_BLEND = ROOT / "assets/source/makehuman-ask21-pilot/ask21-pilot-fitted.blend"
PREVIEW = ROOT / "artifacts/ask21-pilot-fitted-preview.png"


def point_at(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()


def material(name, color, roughness, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


def bone_world(armature, name, tail=False):
    bone = armature.pose.bones[name]
    return armature.matrix_world @ (bone.tail if tail else bone.head)


def add_ik(armature, bone_name, target, chain, label):
    target_obj = bpy.data.objects.new(label, None)
    bpy.context.scene.collection.objects.link(target_obj)
    target_obj.location = target
    constraint = armature.pose.bones[bone_name].constraints.new("IK")
    constraint.target = target_obj
    constraint.chain_count = chain
    constraint.use_tail = True
    return target_obj


def add_beam(name, start, end, width, depth, mat):
    direction = end - start
    bpy.ops.mesh.primitive_cube_add(size=1, location=(start + end) * 0.5)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
    obj.dimensions = (width, depth, direction.length)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    bevel = obj.modifiers.new("Soft webbing edges", "BEVEL")
    bevel.width = min(width, depth) * 0.22
    bevel.segments = 2
    return obj


def add_strap(name, points, width, mat):
    """Create a thin flat ribbon that follows the pilot instead of floating."""
    vertices = []
    for index, point in enumerate(points):
        previous = points[max(0, index - 1)]
        following = points[min(len(points) - 1, index + 1)]
        tangent = (following - previous).normalized()
        side = tangent.cross(Vector((0, 1, 0))).normalized() * (width * 0.5)
        vertices.extend((point - side, point + side))
    faces = [(index * 2, index * 2 + 1, index * 2 + 3, index * 2 + 2)
             for index in range(len(points) - 1)]
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    solidify = obj.modifiers.new("Webbing thickness", "SOLIDIFY")
    solidify.thickness = 0.006
    bevel = obj.modifiers.new("Soft webbing edges", "BEVEL")
    bevel.width = 0.002
    bevel.segments = 2
    return obj


def add_headset(head, exported):
    dark = material("Headset charcoal", (0.018, 0.024, 0.03, 1), 0.34)
    metal = material("Headset hardware", (0.08, 0.09, 0.10, 1), 0.22, 0.35)
    lens = material("Sunglass lenses", (0.012, 0.025, 0.03, 1), 0.08, 0.18)
    shader = lens.node_tree.nodes.get("Principled BSDF")
    if "Coat Weight" in shader.inputs:
        shader.inputs["Coat Weight"].default_value = 0.9

    for side in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.046, depth=0.021,
                                            location=head + Vector((side * 0.105, 0.0, -0.005)),
                                            rotation=(0, math.pi / 2, 0))
        cup = bpy.context.object
        cup.name = f"PILOT_HEADSET_CUP_{'L' if side < 0 else 'R'}"
        cup.data.materials.append(dark)
        exported.append(cup)

    curve = bpy.data.curves.new("Headset headband", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.009
    curve.bevel_resolution = 2
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(4)
    points = [head + Vector((-0.105, 0, 0.015)), head + Vector((-0.085, 0, 0.105)),
              head + Vector((0, 0, 0.145)), head + Vector((0.085, 0, 0.105)),
              head + Vector((0.105, 0, 0.015))]
    for point, co in zip(spline.bezier_points, points):
        point.co = co
        point.handle_left_type = "AUTO"
        point.handle_right_type = "AUTO"
    band = bpy.data.objects.new("PILOT_HEADSET_BAND", curve)
    bpy.context.scene.collection.objects.link(band)
    band.data.materials.append(metal)
    exported.append(band)

    # Neutral sunglasses avoid the fixed-stare effect common to static pilots.
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12,
                                             location=head + Vector((side * 0.047, 0.102, 0.012)))
        glass = bpy.context.object
        glass.name = f"PILOT_SUNGLASS_{'L' if side < 0 else 'R'}"
        glass.scale = (0.045, 0.007, 0.026)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        glass.data.materials.append(lens)
        exported.append(glass)
    exported.append(add_beam("PILOT_SUNGLASS_BRIDGE", head + Vector((-0.010, 0.104, 0.012)),
                             head + Vector((0.010, 0.104, 0.012)), 0.006, 0.006, metal))
    exported.append(add_beam("PILOT_HEADSET_MIC", head + Vector((0.105, 0.005, -0.005)),
                             head + Vector((0.055, 0.112, -0.055)), 0.008, 0.008, dark))


def recolor_clothing(obj):
    for slot in obj.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes:
            continue
        shader = mat.node_tree.nodes.get("Principled BSDF")
        if not shader:
            continue
        shader.inputs["Roughness"].default_value = 0.62
        source = next((n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image), None)
        if source and source.outputs["Color"].is_linked:
            for link in list(source.outputs["Color"].links):
                mat.node_tree.links.remove(link)
            mix = mat.node_tree.nodes.new("ShaderNodeMixRGB")
            mix.blend_type = "MULTIPLY"
            mix.inputs[0].default_value = 0.96
            mix.inputs[2].default_value = (0.10, 0.18, 0.29, 1)
            mat.node_tree.links.new(source.outputs["Color"], mix.inputs[1])
            mat.node_tree.links.new(mix.outputs["Color"], shader.inputs["Base Color"])


def main():
    if not SOURCE.exists():
        raise FileNotFoundError(f"Missing MakeHuman pilot source: {SOURCE}")
    bpy.ops.wm.open_mainfile(filepath=str(AIRCRAFT_BLEND))
    aircraft_objects = set(bpy.context.scene.objects)
    bpy.ops.import_scene.fbx(filepath=str(SOURCE))
    imported = [obj for obj in bpy.context.scene.objects if obj not in aircraft_objects]
    armature = next(obj for obj in imported if obj.type == "ARMATURE")

    rig_root = bpy.data.objects.new("ASK21_PILOT_RIG_ROOT", None)
    bpy.context.scene.collection.objects.link(rig_root)
    for obj in imported:
        if obj.parent is None:
            obj.parent = rig_root
    rig_root.scale = (0.087, 0.087, 0.087)
    # The ASK 21 front seat is a semi-supine glider posture, not an upright
    # powered-aircraft/chair posture. Recline the complete body chain about the
    # hip before the limb IK is solved; the pelvis is re-anchored immediately
    # below so this moves the shoulders and head aft rather than lifting the
    # pilot out of the cushion.
    rig_root.rotation_euler = (math.radians(-20), 0, math.pi)
    bpy.context.view_layer.update()

    desired_pelvis = Vector((0.0, 2.67, 0.485))
    rig_root.location += desired_pelvis - bone_world(armature, "spine05")
    bpy.context.view_layer.update()

    ik_targets = [
        add_ik(armature, "foot.L", Vector((-0.095, 3.67, 0.435)), 5, "IK_FOOT_L"),
        add_ik(armature, "foot.R", Vector((0.095, 3.67, 0.435)), 5, "IK_FOOT_R"),
        add_ik(armature, "wrist.R", Vector((0.035, 3.105, 0.615)), 5, "IK_HAND_STICK"),
        add_ik(armature, "wrist.L", Vector((-0.205, 2.94, 0.64)), 5, "IK_HAND_AIRBRAKE"),
    ]
    bpy.context.view_layer.update()

    exported = []
    for obj in [o for o in imported if o.type == "MESH"]:
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        for modifier in list(obj.modifiers):
            if modifier.type == "ARMATURE":
                bpy.ops.object.modifier_apply(modifier=modifier.name)
        obj.select_set(False)
        world_matrix = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world_matrix
        obj.name = f"PILOT_{obj.name}"
        if "worksuit" in obj.name.lower():
            recolor_clothing(obj)
        if "pilotmesh" in obj.name.lower():
            obj.modifiers.new("Pilot body optimization", "DECIMATE").ratio = 0.82
        elif "short02" in obj.name.lower():
            obj.modifiers.new("Pilot hair optimization", "DECIMATE").ratio = 0.72
        exported.append(obj)

    # Place the harness from the final posed skeleton rather than fixed scene
    # coordinates, so it conforms when the cockpit recline is adjusted.
    pelvis = bone_world(armature, "spine05")
    shoulder_l = bone_world(armature, "clavicle.L", True)
    shoulder_r = bone_world(armature, "clavicle.R", True)
    webbing = material("Harness webbing", (0.48, 0.035, 0.014, 1), 0.66)
    buckle_mat = material("Harness buckle", (0.19, 0.21, 0.22, 1), 0.24, 0.72)
    buckle = pelvis + Vector((0.0, 0.105, 0.055))
    shoulder_l += Vector((0.0, 0.045, -0.025))
    shoulder_r += Vector((0.0, 0.045, -0.025))
    exported.extend([
        add_strap("PILOT_HARNESS_L", [shoulder_l, shoulder_l.lerp(buckle, 0.55) + Vector((0, 0.018, 0)), buckle + Vector((-0.018, 0, 0.012))], 0.031, webbing),
        add_strap("PILOT_HARNESS_R", [shoulder_r, shoulder_r.lerp(buckle, 0.55) + Vector((0, 0.018, 0)), buckle + Vector((0.018, 0, 0.012))], 0.031, webbing),
        add_strap("PILOT_LAPBELT_L", [pelvis + Vector((-0.16, 0.055, -0.015)), buckle], 0.038, webbing),
        add_strap("PILOT_LAPBELT_R", [pelvis + Vector((0.16, 0.055, -0.015)), buckle], 0.038, webbing),
    ])
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.038, depth=0.018,
                                        location=buckle + Vector((0, 0.012, 0)), rotation=(math.pi / 2, 0, 0))
    buckle_obj = bpy.context.object
    buckle_obj.name = "PILOT_HARNESS_BUCKLE"
    buckle_obj.data.materials.append(buckle_mat)
    exported.append(buckle_obj)

    head = (bone_world(armature, "head") + bone_world(armature, "head", True)) * 0.5
    add_headset(head, exported)
    for obj in ik_targets + [armature, rig_root]:
        if obj and obj.name in bpy.data.objects:
            bpy.data.objects.remove(obj, do_unlink=True)

    # Cap embedded textures at 1K. At normal chase-camera distance this is
    # visually lossless and substantially reduces the pilot download.
    for image in bpy.data.images:
        if image.size[0] > 1024 or image.size[1] > 1024:
            scale = min(1024 / image.size[0], 1024 / image.size[1])
            image.scale(max(1, round(image.size[0] * scale)), max(1, round(image.size[1] * scale)))
            image.pack()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in exported:
        obj["flightline_role"] = "pilot"
        obj.select_set(True)
    bpy.context.view_layer.objects.active = exported[0]
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format="GLB", use_selection=True,
                              export_apply=True, export_materials="EXPORT", export_yup=True)

    world = bpy.context.scene.world or bpy.data.worlds.new("Pilot Preview World")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.22, 0.38, 0.62, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.45
    bpy.ops.object.light_add(type="AREA", location=(-3.0, 4.5, 5.0))
    key = bpy.context.object
    key.data.energy = 1050
    key.data.shape = "DISK"
    key.data.size = 4.0
    point_at(key, Vector((0, 2.8, 0.75)))
    bpy.ops.object.camera_add(location=(1.8, 4.35, 1.55))
    camera = bpy.context.object
    camera.data.lens = 72
    point_at(camera, Vector((0, 2.87, 0.76)))
    scene = bpy.context.scene
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1000
    scene.render.resolution_y = 700
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(PREVIEW)
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_BLEND))
    bpy.ops.render.render(write_still=True)

    triangles = sum(len(obj.data.loop_triangles) for obj in exported if obj.type == "MESH")
    print(f"Exported {OUTPUT} ({triangles} source triangles before evaluated modifiers)")
    print(f"Rendered {PREVIEW}")


if __name__ == "__main__":
    main()
