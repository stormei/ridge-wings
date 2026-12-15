"""Convert the GPL FlightGear ASK 21 exterior into a web-ready glTF asset.

Source: https://github.com/FGMEMBERS/ASK21
Blender coordinates used by Flightline: X span, Y nose-to-tail, Z up.
Run with: blender --background --python scripts/build_flightgear_ask21.py
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "source" / "flightgear-ask21"
INPUTS = (
    (SOURCE / "ask21.ac", SOURCE),
    (SOURCE / "interior" / "interior.ac", SOURCE / "interior"),
    (SOURCE / "interior" / "pilots" / "pilots.ac", SOURCE / "interior" / "pilots"),
)
OUTPUT = ROOT / "public" / "models" / "sailplane" / "ask21-flightgear.glb"
BLEND = SOURCE / "ask21-flightgear.blend"


@dataclass
class Surface:
    flags: int
    material: int
    refs: list[tuple[int, float, float]]


@dataclass
class AcObject:
    kind: str
    name: str = ""
    location: Vector = field(default_factory=lambda: Vector((0, 0, 0)))
    rotation: list[float] | None = None
    texture: str | None = None
    vertices: list[Vector] = field(default_factory=list)
    surfaces: list[Surface] = field(default_factory=list)
    children: list["AcObject"] = field(default_factory=list)


def parse_ac(path: Path, source_text: str | None = None) -> tuple[list[dict], AcObject]:
    lines = (source_text if source_text is not None else path.read_text(encoding="utf-8", errors="replace")).splitlines()
    materials: list[dict] = []
    index = 1
    material_re = re.compile(
        r'^MATERIAL\s+"([^"]+)"\s+rgb\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+).*?'
        r'spec\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+shi\s+([\d.eE+-]+)\s+trans\s+([\d.eE+-]+)'
    )
    while index < len(lines) and lines[index].startswith("MATERIAL"):
        match = material_re.match(lines[index])
        if match:
            values = [float(value) for value in match.groups()[1:]]
            materials.append({"name": match.group(1), "rgb": values[:3], "spec": values[3:6], "shine": values[6], "trans": values[7]})
        index += 1

    def read_object(position: int) -> tuple[AcObject, int]:
        kind = lines[position].split(maxsplit=1)[1]
        obj = AcObject(kind=kind)
        position += 1
        child_count = 0
        while position < len(lines):
            line = lines[position]
            if line.startswith("name "):
                obj.name = line[5:].strip().strip('"')
                position += 1
            elif line.startswith("loc "):
                obj.location = Vector(map(float, line.split()[1:4]))
                position += 1
            elif line.startswith("rot "):
                obj.rotation = list(map(float, line.split()[1:10]))
                position += 1
            elif line.startswith("texture "):
                obj.texture = line[8:].strip().strip('"')
                position += 1
            elif line.startswith("numvert "):
                count = int(line.split()[1])
                obj.vertices = [Vector(map(float, lines[position + offset].split()[:3])) for offset in range(1, count + 1)]
                position += count + 1
            elif line.startswith("numsurf "):
                count = int(line.split()[1])
                position += 1
                for _ in range(count):
                    flags = int(lines[position].split()[1], 16)
                    material = int(lines[position + 1].split()[1])
                    ref_count = int(lines[position + 2].split()[1])
                    refs = []
                    for offset in range(ref_count):
                        ref = lines[position + 3 + offset].split()
                        refs.append((int(ref[0]), float(ref[1]), float(ref[2])))
                    obj.surfaces.append(Surface(flags, material, refs))
                    position += 3 + ref_count
            elif line.startswith("kids "):
                child_count = int(line.split()[1])
                position += 1
                break
            else:
                position += 1
        for _ in range(child_count):
            child, position = read_object(position)
            obj.children.append(child)
        return obj, position

    root, _ = read_object(index)
    return materials, root


def ac_to_blender(value: Vector) -> Vector:
    # AC3D/FlightGear: X forward, Y up, Z left. Flightline: X span,
    # Y nose-to-tail (nose negative), Z up.
    return Vector((-value.z, -value.x, value.y))


def fg_to_blender(value: Vector) -> Vector:
    """Map documented FlightGear animation coordinates into Blender space."""
    return Vector((value.y, -value.x, value.z))


def create_material(
    name: str,
    source: dict,
    texture: str | None,
    texture_root: Path,
    glass: bool = False,
    texture_image=None,
    gelcoat_maps=None,
):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*source["rgb"], 1)
    shader.inputs["Metallic"].default_value = 0
    shader.inputs["Roughness"].default_value = 0.25 if not glass else 0.08
    if "Coat Weight" in shader.inputs:
        shader.inputs["Coat Weight"].default_value = 0.72 if not glass else 0.18
        shader.inputs["Coat Roughness"].default_value = 0.18
    if texture and ((texture_root / texture).exists() or texture_image) and not glass:
        image = texture_image or bpy.data.images.load(str(texture_root / texture), check_existing=True)
        image.colorspace_settings.name = "sRGB"
        image_node = material.node_tree.nodes.new("ShaderNodeTexImage")
        image_node.image = image
        material.node_tree.links.new(image_node.outputs["Color"], shader.inputs["Base Color"])
    luma = source["rgb"][0] * 0.2126 + source["rgb"][1] * 0.7152 + source["rgb"][2] * 0.0722
    chroma = max(source["rgb"]) - min(source["rgb"])
    if gelcoat_maps and not glass and luma > 0.58 and chroma < 0.18:
        normal_image, roughness_image = gelcoat_maps
        normal_texture = material.node_tree.nodes.new("ShaderNodeTexImage")
        normal_texture.name = "Gelcoat micro-normal"
        normal_texture.image = normal_image
        normal_texture.image.colorspace_settings.name = "Non-Color"
        normal_map = material.node_tree.nodes.new("ShaderNodeNormalMap")
        normal_map.inputs["Strength"].default_value = 0.12
        material.node_tree.links.new(normal_texture.outputs["Color"], normal_map.inputs["Color"])
        material.node_tree.links.new(normal_map.outputs["Normal"], shader.inputs["Normal"])
        roughness_texture = material.node_tree.nodes.new("ShaderNodeTexImage")
        roughness_texture.name = "Gelcoat roughness"
        roughness_texture.image = roughness_image
        roughness_texture.image.colorspace_settings.name = "Non-Color"
        material.node_tree.links.new(roughness_texture.outputs["Color"], shader.inputs["Roughness"])
    if glass:
        shader.inputs["Base Color"].default_value = (0.12, 0.32, 0.42, 1)
        shader.inputs["Alpha"].default_value = 0.32
        if "Transmission Weight" in shader.inputs:
            shader.inputs["Transmission Weight"].default_value = 0.86
        shader.inputs["IOR"].default_value = 1.49
        material.surface_render_method = "DITHERED"
        material.use_transparency_overlap = False
    return material


def main():
    for input_path, _ in INPUTS:
        if not input_path.exists():
            raise FileNotFoundError(f"Missing FlightGear source model: {input_path}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    material_cache = {}
    imported = {}

    def clean_decal_atlas(source_path: Path, name: str, retain_dark=True):
        """Remove legacy baked lighting while retaining markings and labels."""
        source = bpy.data.images.load(str(source_path), check_existing=False)
        source.colorspace_settings.name = "sRGB"
        width, height = source.size
        source_pixels = list(source.pixels)
        clean_pixels = [1.0] * len(source_pixels)
        for index in range(0, len(source_pixels), 4):
            red, green, blue, alpha = source_pixels[index:index + 4]
            luma = red * 0.2126 + green * 0.7152 + blue * 0.0722
            red_difference = red - max(green, blue)
            red_mask = max(0.0, min(1.0, (red_difference - 0.025) / 0.08))
            dark_mask = max(0.0, min(1.0, (0.18 - luma) / 0.10))
            marking = max(red_mask, dark_mask if retain_dark else 0.0) * alpha
            clean_pixels[index] = 1.0 + (red - 1.0) * marking
            clean_pixels[index + 1] = 1.0 + (green - 1.0) * marking
            clean_pixels[index + 2] = 1.0 + (blue - 1.0) * marking
            clean_pixels[index + 3] = 1.0
        image = bpy.data.images.new(name, width=width, height=height, alpha=False)
        image.colorspace_settings.name = "sRGB"
        image.pixels = clean_pixels
        image.pack()
        bpy.data.images.remove(source)
        return image

    def gelcoat_detail_maps(size=256):
        """Create subtle, deterministic composite micro-normal/roughness maps."""
        normal = bpy.data.images.new("ASK21_Gelcoat_Normal", width=size, height=size, alpha=False)
        roughness = bpy.data.images.new("ASK21_Gelcoat_Roughness", width=size, height=size, alpha=False)
        normal.colorspace_settings.name = "Non-Color"
        roughness.colorspace_settings.name = "Non-Color"
        normal_pixels = []
        roughness_pixels = []
        for y in range(size):
            for x in range(size):
                phase_x = x * 0.43 + math.sin(y * 0.17) * 0.8
                phase_y = y * 0.39 + math.sin(x * 0.13) * 0.7
                nx = math.sin(phase_x) * 0.018 + math.sin((x + y) * 0.91) * 0.006
                ny = math.cos(phase_y) * 0.018 + math.cos((x - y) * 0.83) * 0.006
                normal_pixels.extend((0.5 + nx, 0.5 + ny, 1.0, 1.0))
                grain = math.sin(phase_x) * math.cos(phase_y)
                value = 0.255 + grain * 0.018
                roughness_pixels.extend((value, value, value, 1.0))
        normal.pixels = normal_pixels
        roughness.pixels = roughness_pixels
        normal.pack()
        roughness.pack()
        return normal, roughness

    decal_images = {
        "D-3981.png": clean_decal_atlas(SOURCE / "D-3981.png", "ASK21_D3981_Body_Decals"),
        # Preserve the red tips but remove the legacy D-3981 / FGFS lettering.
        # Flightline adds sharper, model-consistent D-2100 markings at runtime.
        "D-3981-wings.png": clean_decal_atlas(SOURCE / "D-3981-wings.png", "ASK21_D2100_Wing_Base", retain_dark=False),
    }
    gelcoat_maps = gelcoat_detail_maps()

    excluded = {
        "engdoorL", "engdoorR", "engine", "engine_attach", "fuselage-mi",
        "gearfairing1mi", "propblur", "propdisc", "propeller", "propeller.na",
        "spinner1", "spinner2", "spinner3", "wingwheelL", "wingwheelR",
        "canopy.front.int", "canopy.rear.int",
    }

    def visit(node: AcObject, source_materials: list[dict], texture_root: Path, parent_location=Vector((0, 0, 0))):
        world_location = parent_location + node.location
        if node.kind == "poly" and node.name not in excluded and node.vertices:
            vertices = [ac_to_blender(vertex + world_location) for vertex in node.vertices]
            faces = []
            surface_data = []
            for surface in node.surfaces:
                if len(surface.refs) < 3 or (surface.flags & 0x0F) != 0:
                    continue
                faces.append(tuple(ref[0] for ref in surface.refs))
                surface_data.append(surface)
            if faces:
                mesh = bpy.data.meshes.new(f"{node.name}_mesh")
                mesh.from_pydata(vertices, [], faces)
                mesh.update()
                obj = bpy.data.objects.new(node.name, mesh)
                bpy.context.collection.objects.link(obj)
                texture = node.texture
                # The legacy atlases have a mid-gray background and rely on
                # FlightGear-specific effects. Their lifting-surface UV islands
                # can sample that background and become dark patches under our
                # PBR lighting. Use clean gelcoat on the fixed and movable white
                # surfaces; retain the atlas for red airbrakes and markings.
                exterior_livery = texture_root == SOURCE and texture in {"blank.png", "blank-wings.png"}
                material_texture = ({"blank.png": "D-3981.png", "blank-wings.png": "D-3981-wings.png"}[texture]
                                    if exterior_livery else texture)
                indices = sorted({max(0, min(surface.material, len(source_materials) - 1)) for surface in surface_data})
                is_glass = "window" in node.name.lower()
                is_pilot = node.name.lower() in {"pilot", "copilot"}
                for source_index in indices:
                    texture_path = texture_root / material_texture if material_texture else None
                    key = (tuple(source_materials[source_index]["rgb"]), str(texture_path), is_glass, is_pilot)
                    if key not in material_cache:
                        material_cache[key] = create_material(
                            f"FG_{source_materials[source_index]['name']}_{material_texture or 'clean-gelcoat'}_{'glass' if is_glass else 'paint'}",
                            source_materials[source_index], material_texture, texture_root, is_glass,
                            decal_images.get(material_texture), None if is_pilot else gelcoat_maps,
                        )
                        if is_pilot:
                            shader = material_cache[key].node_tree.nodes.get("Principled BSDF")
                            shader.inputs["Roughness"].default_value = 0.68
                            if "Coat Weight" in shader.inputs:
                                shader.inputs["Coat Weight"].default_value = 0.0
                    obj.data.materials.append(material_cache[key])
                material_slots = {source_index: slot for slot, source_index in enumerate(indices)}
                uv_layer = mesh.uv_layers.new(name="UVMap")
                for polygon, surface in zip(mesh.polygons, surface_data):
                    polygon.material_index = material_slots[max(0, min(surface.material, len(source_materials) - 1))]
                    polygon.use_smooth = bool(surface.flags & 0x10)
                    for loop_index, ref in zip(polygon.loop_indices, surface.refs):
                        uv_layer.data[loop_index].uv = (ref[1], ref[2])
                imported[node.name] = obj
        for child in node.children:
            visit(child, source_materials, texture_root, world_location)

    for input_path, texture_root in INPUTS:
        source_materials, root = parse_ac(input_path)
        visit(root, source_materials, texture_root)

    def repair_surface_mesh(obj, weld_distance=0.0001):
        """Weld legacy UV splits and generate stable aerodynamic normals."""
        mesh = bmesh.new()
        mesh.from_mesh(obj.data)
        bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=weld_distance)
        bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
        for face in mesh.faces:
            face.smooth = True
        for edge in mesh.edges:
            if len(edge.link_faces) == 2:
                edge.smooth = edge.calc_face_angle(0.0) < math.radians(55.0)
        mesh.to_mesh(obj.data)
        mesh.free()
        obj.data.validate(clean_customdata=False)
        obj.data.update()

    def merge_wing_sections(side: str):
        """Bake FlightGear's flex sections into one continuously shaded wing.

        The source aircraft keeps four independent meshes per wing so its XML
        animation system can bend them in flight. Flightline does not animate
        wing flex, and independent vertex normals make those sections appear as
        rectangular reflection bands under a glossy PBR material.
        """
        names = [f"wing.{side}{index}" for index in range(1, 5)]
        sections = [imported[name] for name in names if name in imported]
        if len(sections) != len(names):
            raise RuntimeError(f"Incomplete FlightGear wing {side}: {[obj.name for obj in sections]}")

        bpy.ops.object.select_all(action="DESELECT")
        for section in sections:
            section.select_set(True)
        bpy.context.view_layer.objects.active = sections[0]
        bpy.ops.object.join()
        wing = sections[0]
        wing.name = f"WING_{side}"
        wing.data.name = f"WING_{side}_mesh"

        # Adjacent source sections meet within five micrometres. A conservative
        # 0.1 mm weld removes only their duplicated seam/UV vertices.
        repair_surface_mesh(wing)

        for name in names:
            imported.pop(name, None)
        imported[wing.name] = wing

    merge_wing_sections("L")
    merge_wing_sections("R")

    # These must stay separate for animation, but their internal UV splits must
    # not create separate lighting normals. Repair them before moving their
    # vertices into the simulator pivot coordinate systems below.
    for control_name in ("aileronL", "aileronR", "elevator", "rudder"):
        if control_name not in imported:
            raise RuntimeError(f"Missing FlightGear control surface: {control_name}")
        repair_surface_mesh(imported[control_name])

    marker = bpy.data.objects.new("ASK21_FLIGHTGEAR", None)
    bpy.context.collection.objects.link(marker)
    cg = bpy.data.objects.new("PHYSICS_CG", None)
    bpy.context.collection.objects.link(cg)
    cockpit = bpy.data.objects.new("COCKPIT_CAMERA", None)
    cockpit.location = (0, 2.56, 0.95)
    bpy.context.collection.objects.link(cockpit)

    def pivot_group(name: str, pivot_fg: tuple[float, float, float], members: list[str]):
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

    pivot_group("AILERON_L", (-1.03399, -6.55355, 1.17163), ["aileronL"])
    pivot_group("AILERON_R", (-1.03399, 6.55355, 1.17163), ["aileronR"])
    pivot_group("AIRBRAKE_L", (-1.17459, -3.3164, 0.92774), ["speedbrakeL", "speedbrakeLac1", "speedbrakeLac2"])
    pivot_group("AIRBRAKE_R", (-1.17459, 3.3164, 0.92774), ["speedbrakeR", "speedbrakeRac1", "speedbrakeRac2"])
    pivot_group("ELEVATOR", (3.788, 0, 2.014), ["elevator"])
    pivot_group("RUDDER", (3.8348, 0, 1.3367), ["rudder", "tail.ac", "tail.ropeleft", "tail.roperight"])

    glass = bpy.data.objects.new("GLASS", None)
    bpy.context.collection.objects.link(glass)
    for name in ("windowF", "windowR"):
        if name in imported:
            imported[name].name = "GLASS_FRONT_SURFACE" if name == "windowF" else "GLASS_REAR_SURFACE"
            imported[name].parent = glass

    # Improve tangent shading while retaining all authored silhouettes and UVs.
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        obj.data.validate(clean_customdata=False)
        obj.data.update()

    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT),
        export_format="GLB",
        export_apply=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_yup=True,
        export_image_format="AUTO",
        export_materials="EXPORT",
        export_extras=True,
    )
    triangles = sum(len(poly.vertices) - 2 for obj in bpy.context.scene.objects if obj.type == "MESH" for poly in obj.data.polygons)
    vertices = sum(len(obj.data.vertices) for obj in bpy.context.scene.objects if obj.type == "MESH")
    print(f"ASK21 FlightGear export: {vertices:,} vertices, {triangles:,} triangles, {OUTPUT}")


if __name__ == "__main__":
    main()
