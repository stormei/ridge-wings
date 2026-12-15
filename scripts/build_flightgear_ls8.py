"""Convert the official GPLv2+ FlightGear LS8 into a Flightline glTF.

The first shipping configuration is the pure 15 m sailplane. The source's
optional 18 m tips, FES propulsion parts and ground-handling dolly remain in
the source package but are deliberately excluded from this runtime asset.

Run with: blender --background --python scripts/build_flightgear_ls8.py
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_flightgear_ask21 import ac_to_blender, create_material, fg_to_blender, parse_ac


SOURCE = ROOT / "assets" / "source" / "flightgear-ls8"
MODEL_ROOT = SOURCE / "Models"
FGDATA_ROOT = SOURCE / "Aircraft" / "Instruments-3d"
INPUT = MODEL_ROOT / "ls8.ac"
PILOT_ROOT = ROOT / "assets" / "source" / "flightgear-ask21" / "interior" / "pilots"
PILOT_INPUT = PILOT_ROOT / "pilots.ac"
OUTPUT = ROOT / "public" / "models" / "sailplane" / "ls8-flightgear.glb"
BLEND = SOURCE / "ls8-flightgear.blend"


def main():
    if not INPUT.exists():
        raise FileNotFoundError(f"Missing FlightGear LS8 source model: {INPUT}")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    source_materials, root = parse_ac(INPUT)
    imported = {}
    material_cache = {}

    # Standard LS8-sc 15 m configuration. Retain the complete cockpit but omit
    # alternative FES geometry and parts visible only during ground handling.
    excluded = {
        "fuselage.e", "spinner", "spinner.axis", "prop.1", "prop.1.axis",
        "prop.2", "prop.2.axis", "propblur", "propdisc", "wings.18",
        "aileron.L.18", "aileron.R.18", "tail_dolly.main", "tail_dolly.gear",
        "tail_dolly.gear.axis", "tail_dolly.wheel", "tail_dolly.wheel.axis",
    }

    def visit(
        node,
        parent_location=Vector((0, 0, 0)),
        materials=None,
        texture_root=MODEL_ROOT,
        include=None,
    ):
        materials = source_materials if materials is None else materials
        world_location = parent_location + node.location
        allowed = include is None or include(node)
        if node.kind == "poly" and node.name not in excluded and node.vertices and allowed:
            faces, surface_data = [], []
            for surface in node.surfaces:
                if len(surface.refs) >= 3 and (surface.flags & 0x0F) == 0:
                    faces.append(tuple(ref[0] for ref in surface.refs))
                    surface_data.append(surface)
            if faces:
                mesh = bpy.data.meshes.new(f"{node.name}_mesh")
                mesh.from_pydata([ac_to_blender(v + world_location) for v in node.vertices], [], faces)
                mesh.update()
                obj = bpy.data.objects.new(node.name, mesh)
                bpy.context.collection.objects.link(obj)

                indices = sorted({max(0, min(s.material, len(materials) - 1)) for s in surface_data})
                lower_name = node.name.lower()
                glass = "glass" in lower_name or lower_name in {"canopy.window", "canopy.window.int", "canopy.window.small_window", "canopy.window.small_window.int"}
                # FlightGear swaps the nearly blank base atlas at runtime via
                # its livery system. glTF has no equivalent XML mechanism, so
                # bake the official D-8454 scheme into the web asset. Cockpit
                # and placard atlases remain exactly as authored.
                texture = (
                    "Liveries/D-8454.png"
                    if texture_root == MODEL_ROOT and node.texture == "ls8.png"
                    else node.texture
                )
                for source_index in indices:
                    key = (str(texture_root), source_index, texture, glass)
                    if key not in material_cache:
                        material_cache[key] = create_material(
                            f"LS8_{materials[source_index]['name']}_{texture or 'plain'}",
                            materials[source_index], texture, texture_root, glass,
                        )
                    obj.data.materials.append(material_cache[key])

                slots = {source_index: slot for slot, source_index in enumerate(indices)}
                uv_layer = mesh.uv_layers.new(name="UVMap")
                for polygon, surface in zip(mesh.polygons, surface_data):
                    source_index = max(0, min(surface.material, len(materials) - 1))
                    polygon.material_index = slots[source_index]
                    polygon.use_smooth = bool(surface.flags & 0x10)
                    for loop_index, ref in zip(polygon.loop_indices, surface.refs):
                        uv_layer.data[loop_index].uv = (ref[1], ref[2])
                imported[node.name] = obj
        for child in node.children:
            visit(child, world_location, materials, texture_root, include)

    visit(root)

    # Import the instrument meshes that ship inside the LS8 package instead of
    # recreating them as screen-space circles. Their FlightGear attachment
    # offsets are copied from Models/ls8.xml; the resulting glTF parts retain
    # real bezels, glass, face depth and individually addressable needles.
    instrument_specs = (
        # name, source root, AC path, FlightGear offsets, pitch, scale
        ("COMPASS", MODEL_ROOT / "Instruments", "winter-airpath-c2400/compass.ac", (-1.13386, 0.0, 0.115), -7.0, 1.0),
        ("FLARM", FGDATA_ROOT, "glider/flarm/traditional/flarm_traditional.ac", (-1.028, -0.035, 0.07), -2.5, 1.0),
        ("ASI", MODEL_ROOT / "Instruments", "winter-asi-kph/asi.ac", (-1.033, 0.0, 0.006829), 0.0, 1.0),
        ("S3", FGDATA_ROOT, "glider/vario/S3/S3.ac", (-1.03, 0.08, 0.04), 0.0, 1.0),
        ("ALT", MODEL_ROOT / "Instruments", "alti-4220/alti-4220.ac", (-1.03, -0.08, -0.038), 0.0, 1.0),
        # The instrument XML applies this authored 0.7125 scale animation.
        ("VARIO", MODEL_ROOT / "Instruments", "vario-5stv5/winter-vario-5stv5.ac", (-1.03, 0.08, -0.038), 0.0, 0.7125),
        ("AR6201", FGDATA_ROOT, "ar-6201/ar-6201.ac", (-1.03, 0.0, -0.091247), 0.0, 1.0),
        ("BXP6401", FGDATA_ROOT, "bxp6401/bxp6401.ac", (-1.03, -0.017, -0.170831), 0.0, 1.0),
    )
    for instrument_name, source_root, relative_path, offset, pitch_deg, instrument_scale in instrument_specs:
        instrument_path = source_root / relative_path
        if not instrument_path.exists():
            continue
        before = set(bpy.context.scene.objects)
        instrument_materials, instrument_root = parse_ac(instrument_path)
        visit(
            instrument_root,
            materials=instrument_materials,
            texture_root=instrument_path.parent,
        )
        created = [obj for obj in bpy.context.scene.objects if obj not in before]
        instrument_group = bpy.data.objects.new(f"FGI_{instrument_name}", None)
        instrument_group.location = fg_to_blender(Vector(offset))
        instrument_group.rotation_euler.x = math.radians(pitch_deg)
        instrument_group.scale = (instrument_scale,) * 3
        bpy.context.collection.objects.link(instrument_group)
        for obj in created:
            obj.name = f"FGI_{instrument_name}_{obj.name}"
            obj.data.name = f"{obj.name}_MESH"
            obj.parent = instrument_group

    # The LS8 package has pilot mass and viewpoint definitions, but no visible
    # pilot mesh. Reuse the authored front-seat pilot from FlightGear's GPL
    # ASK 21 package and fit it to this single-seat, reclined cockpit.
    if PILOT_INPUT.exists():
        pilot_materials, pilot_root = parse_ac(PILOT_INPUT)
        visit(
            pilot_root,
            materials=pilot_materials,
            texture_root=PILOT_ROOT,
            include=lambda node: node.name == "pilot",
        )
        pilot = imported.get("pilot")
        if pilot:
            source_center = Vector((-0.028, 3.021, 0.683))
            target_center = Vector((0.0, 0.62, -0.05))
            pilot_scale = 0.83
            for vertex in pilot.data.vertices:
                vertex.co = (vertex.co - source_center) * pilot_scale + target_center
            pilot.name = "PILOT_FLIGHTGEAR_FRONT"
            pilot.data.name = "PILOT_FLIGHTGEAR_FRONT_MESH"

    def repair(obj, weld_distance=0.00008):
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=weld_distance)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        for face in bm.faces:
            face.smooth = True
        for edge in bm.edges:
            if len(edge.link_faces) == 2:
                edge.smooth = edge.calc_face_angle(0.0) < math.radians(48)
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.validate(clean_customdata=False)
        obj.data.update()

    # Repair only aerodynamic exterior parts. Cockpit hard-surface objects need
    # their authored sharp edges and must not be welded across nearby panels.
    aerodynamic = (
        "fuselage", "wings", "wings.15", "aileron.L", "aileron.R",
        "elevator", "rudder", "hstab", "speedbrake.L.1", "speedbrake.L.2",
        "speedbrake.R.1", "speedbrake.R.2",
    )
    for name in aerodynamic:
        if name in imported:
            repair(imported[name])

    marker = bpy.data.objects.new("LS8_FLIGHTGEAR", None)
    bpy.context.collection.objects.link(marker)
    cg = bpy.data.objects.new("PHYSICS_CG", None)
    cg.location = fg_to_blender(Vector((0.36, 0, -0.20)))
    bpy.context.collection.objects.link(cg)
    cockpit = bpy.data.objects.new("COCKPIT_CAMERA", None)
    # Move the eye point 6 cm toward the panel. This matches the seated LS8
    # sight picture while keeping the complete instrument binnacle in view.
    cockpit.location = fg_to_blender(Vector((-0.36, 0, 0.20)))
    bpy.context.collection.objects.link(cockpit)

    def pivot_group(name, pivot_fg, members):
        pivot = bpy.data.objects.new(name, None)
        pivot.location = fg_to_blender(Vector(pivot_fg))
        bpy.context.collection.objects.link(pivot)
        for member_name in members:
            member = imported.get(member_name)
            if member:
                member.name = f"{name}_{member_name}_MESH"
                for vertex in member.data.vertices:
                    vertex.co -= pivot.location
                member.parent = pivot
                member.location = (0, 0, 0)
        return pivot

    pivot_group("AILERON_L", (0.707118, -3.345, 0.210653), ["aileron.L"])
    pivot_group("AILERON_R", (0.707118, 3.345, 0.210653), ["aileron.R"])
    pivot_group("ELEVATOR", (4.494, 0, 0.9745), ["elevator"])
    pivot_group("RUDDER", (4.49432, 0, -0.2217), ["rudder"])
    # Both FlightGear stick animations share this authored hinge centre. The
    # runtime composes aileron and elevator rotations on this single pivot.
    pivot_group("STICK", (-0.89, 0.0, -0.30), ["stick"])
    pivot_group("AIRBRAKE_L", (0.420027, -2.61448, 0.180288),
                ["speedbrake.L.1", "speedbrake.L.2", "speedbrake.L.3", "speedbrake.L.4"])
    pivot_group("AIRBRAKE_R", (0.420027, 2.61448, 0.180288),
                ["speedbrake.R.1", "speedbrake.R.2", "speedbrake.R.3", "speedbrake.R.4"])

    # Preserve FlightGear's documented landing-gear hinge lines as semantic
    # pivots. The airborne simulator can start with the wheel retracted while
    # retaining the exact authored door and wheel motion.
    def axis_pivot_group(name, pivot_fg, axis_fg, members):
        pivot = pivot_group(name, pivot_fg, members)
        axis = fg_to_blender(Vector(axis_fg)).normalized()
        pivot["rotation_axis"] = [axis.x, axis.y, axis.z]
        return pivot

    door_axis = (0.350555, 0.0, 0.045471)
    axis_pivot_group("GEAR_DOOR_L", (0.008397, -0.085964, -0.441757), door_axis,
                     ["gear.door.L"])
    axis_pivot_group("GEAR_DOOR_R", (0.008397, 0.085964, -0.441757), door_axis,
                     ["gear.door.R", "placards.geardoor"])
    axis_pivot_group("GEAR_WHEEL", (-0.090532, 0.0, -0.375106), (0.0, 1.0, 0.0),
                     ["wheel.M"])

    glass_root = bpy.data.objects.new("GLASS", None)
    bpy.context.collection.objects.link(glass_root)
    for source_name, obj in imported.items():
        if "glass" in source_name.lower() or source_name.lower() in {
            "canopy.window", "canopy.window.int", "canopy.window.small_window",
            "canopy.window.small_window.int",
        }:
            obj.parent = glass_root

    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT), export_format="GLB", export_apply=True,
        export_animations=False, export_cameras=False, export_lights=False,
        export_yup=True, export_image_format="AUTO", export_materials="EXPORT",
        export_extras=True,
    )
    triangles = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects if o.type == "MESH" for p in o.data.polygons)
    vertices = sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type == "MESH")
    print(f"LS8 FlightGear export: {vertices:,} vertices, {triangles:,} triangles, {OUTPUT}")


if __name__ == "__main__":
    main()
