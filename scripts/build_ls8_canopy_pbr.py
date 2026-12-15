"""Build a closed, physically useful LS8 acrylic canopy from FlightGear data.

Run inside Blender. The source's mismatched hand-authored inner panes are
replaced by a four millimetre wall generated from each repaired outer pane.
The exported ``.int`` nodes are linked view instances of that same closed
geometry, not a second competing surface. Geometry-derived curvature and
frame-junction masks plus an authored roughness atlas are baked for Flightline.
"""

from __future__ import annotations

import json
import math
import random
import struct
import sys
import traceback
import zlib
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector
from mathutils.kdtree import KDTree


ROOT = Path("/Users/eivindstormyr/Documents/ChatGPT/flightsim")
SOURCE_BLEND = ROOT / "assets/source/flightgear-ls8/ls8-flightgear.blend"
CANDIDATE_MODE = "--candidate" in sys.argv
SAVE_BLEND = Path("/tmp/flightline-ls8-canopy-candidate.blend") if CANDIDATE_MODE else SOURCE_BLEND
OUTPUT_GLB = Path("/tmp/flightline-ls8-canopy-candidate.glb") if CANDIDATE_MODE else ROOT / "public/models/sailplane/ls8-flightgear.glb"
TEXTURE_DIR = Path("/tmp/flightline-ls8-canopy-textures") if CANDIDATE_MODE else ROOT / "public/textures/aircraft"
OUTER_PANES = (
    "canopy.glass",
    "canopy.window",
    "canopy.window.small_window",
)
UV_TILES = {
    "canopy.glass": (0.02, 0.02, 0.70, 0.96, (0, 1)),
    "canopy.window": (0.74, 0.53, 0.24, 0.45, (1, 2)),
    "canopy.window.small_window": (0.74, 0.02, 0.24, 0.45, (1, 2)),
}
LEGACY_INNER_PANES = tuple(f"{name}.int" for name in OUTER_PANES)
MASK_SIZE = 1024
WALL_METRES = 0.004
MERGE_DISTANCE = 0.00002
SOURCE_PREFIX = "__FLIGHTLINE_AUTHORED__"


def smoothstep(edge0: float, edge1: float, value: float) -> float:
    value = max(0.0, min(1.0, (value - edge0) / (edge1 - edge0)))
    return value * value * (3.0 - 2.0 * value)


def remove_existing_pipeline(obj: bpy.types.Object) -> None:
    for modifier in list(obj.modifiers):
        if modifier.name.startswith("Flightline Canopy"):
            obj.modifiers.remove(modifier)


def restore_or_preserve_authored_surface(obj: bpy.types.Object) -> None:
    """Keep a hidden, non-exported copy that makes this build repeatable."""
    backup_name = f"{SOURCE_PREFIX}{obj.name}"
    backup = bpy.data.objects.get(backup_name)
    if backup is not None:
        obj.data = backup.data.copy()
        remove_existing_pipeline(obj)
        return
    remove_existing_pipeline(obj)
    backup = obj.copy()
    backup.data = obj.data.copy()
    backup.name = backup_name
    backup.modifiers.clear()
    backup.hide_render = True
    backup["flightline_source_only"] = True
    obj.users_collection[0].objects.link(backup)
    backup.hide_set(True)


def repair_external_image_paths() -> int:
    """Resolve every original FlightGear image before saving a candidate."""
    source_root = SOURCE_BLEND.parent
    shared_root = source_root.parent
    restored = 0
    for image in list(bpy.data.images):
        if image.source != "FILE" or image.name.startswith("ls8-canopy-"):
            continue
        filename = Path(image.filepath).name or image.name.split(".")[0]
        search_root = shared_root if filename == "default.png" else source_root
        candidates = list(search_root.rglob(filename))
        if not candidates:
            raise RuntimeError(f"Unable to resolve FlightGear texture: {image.name} ({filename})")
        original_name = image.name
        loaded = bpy.data.images.load(str(candidates[0]), check_existing=False)
        # File images are lazily decoded in Blender 5.2; touching one pixel
        # forces allocation before packing and export.
        _ = loaded.pixels[0]
        image.user_remap(loaded)
        bpy.data.images.remove(image, do_unlink=True)
        loaded.name = original_name
        loaded.filepath = str(candidates[0])
        # Packing makes the repaired source blend portable and prevents a
        # future candidate save from rebasing FlightGear's relative paths.
        loaded.pack()
        restored += 1
    return restored


def repair_outer_surface(obj: bpy.types.Object) -> dict[str, int]:
    """Weld true duplicates, discard degenerates, and orient one open pane."""
    remove_existing_pipeline(obj)
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    before = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=MERGE_DISTANCE)
    degenerate_faces = [face for face in bm.faces if face.calc_area() < 1e-10]
    if degenerate_faces:
        bmesh.ops.delete(bm, geom=degenerate_faces, context="FACES")
    bmesh.ops.dissolve_degenerate(bm, dist=1e-8, edges=list(bm.edges))
    loose = [vertex for vertex in bm.verts if not vertex.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()

    # The canopy is open at its frame, so consistency alone cannot choose its
    # global side. Its outward faces should point away from the pane centroid.
    centroid = sum((vertex.co for vertex in bm.verts), Vector()) / max(len(bm.verts), 1)
    orientation = sum(
        face.calc_area() * face.normal.dot(face.calc_center_median() - centroid)
        for face in bm.faces
    )
    if orientation < 0.0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bm.normal_update()
    boundary_edges = sum(1 for edge in bm.edges if len(edge.link_faces) == 1)
    bad_edges = sum(1 for edge in bm.edges if len(edge.link_faces) > 2)
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.update()
    return {
        "vertices_before": before,
        "vertices_after": len(mesh.vertices),
        "boundary_edges": boundary_edges,
        "edges_with_more_than_two_faces": bad_edges,
    }


def assign_bake_uv(obj: bpy.types.Object) -> None:
    """Give every pane a non-overlapping, shape-preserving bake island."""
    tile_x, tile_y, tile_w, tile_h, axes = UV_TILES[obj.name]
    mesh = obj.data
    coordinates = [vertex.co for vertex in mesh.vertices]
    low = [min(coordinate[axis] for coordinate in coordinates) for axis in axes]
    high = [max(coordinate[axis] for coordinate in coordinates) for axis in axes]
    spans = [max(high[index] - low[index], 1e-7) for index in range(2)]
    uv_layer = mesh.uv_layers.get("UVMap") or mesh.uv_layers.new(name="UVMap")
    mesh.uv_layers.active = uv_layer
    for polygon in mesh.polygons:
        for loop_index in polygon.loop_indices:
            coordinate = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            u = tile_x + tile_w * (coordinate[axes[0]] - low[0]) / spans[0]
            v = tile_y + tile_h * (coordinate[axes[1]] - low[1]) / spans[1]
            uv_layer.data[loop_index].uv = (u, v)


def evaluated_bounds(obj: bpy.types.Object) -> tuple[Vector, Vector]:
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    low = Vector((min(v.co.x for v in mesh.vertices), min(v.co.y for v in mesh.vertices), min(v.co.z for v in mesh.vertices)))
    high = Vector((max(v.co.x for v in mesh.vertices), max(v.co.y for v in mesh.vertices), max(v.co.z for v in mesh.vertices)))
    evaluated.to_mesh_clear()
    return low, high


def apply_modifier(obj: bpy.types.Object, modifier: bpy.types.Modifier) -> None:
    # Avoid the UI-context-dependent modifier operator so this build behaves
    # identically from Blender's GUI, scripting workspace, and automation.
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    baked_mesh = bpy.data.meshes.new_from_object(
        evaluated, preserve_all_data_layers=True, depsgraph=depsgraph
    )
    baked_mesh.name = f"{obj.data.name}.{modifier.name}.baked"
    obj.data = baked_mesh
    obj.modifiers.clear()


def densify_and_close(obj: bpy.types.Object) -> str:
    """Smooth a repaired pane, then create one inward four-millimetre wall."""
    source_low, source_high = evaluated_bounds(obj)
    source_size = source_high - source_low
    subdivision = obj.modifiers.new("Flightline Canopy Smooth Surface", "SUBSURF")
    subdivision.subdivision_type = "CATMULL_CLARK"
    subdivision.levels = 2
    subdivision.render_levels = 2
    subdivision.quality = 4
    subdivision.boundary_smooth = "PRESERVE_CORNERS"
    candidate_low, candidate_high = evaluated_bounds(obj)
    candidate_size = candidate_high - candidate_low
    sane = all(candidate_size[i] <= max(source_size[i] * 1.08, source_size[i] + 0.008) for i in range(3))
    mode = "CATMULL_CLARK"
    if not sane:
        # The one-face ventilation panes cannot support curvature subdivision;
        # shape-preserving tessellation is correct for those already-flat parts.
        subdivision.subdivision_type = "SIMPLE"
        mode = "SIMPLE"
    apply_modifier(obj, subdivision)

    solidify = obj.modifiers.new("Flightline Canopy 4mm Closed Wall", "SOLIDIFY")
    solidify.thickness = WALL_METRES
    solidify.offset = -1.0
    solidify.use_even_offset = False
    solidify.use_quality_normals = True
    solidify.use_rim = True
    solidify.use_rim_only = False
    apply_modifier(obj, solidify)

    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.update()
    return mode


def manifold_report(obj: bpy.types.Object) -> dict[str, int]:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    result = {
        "vertices": len(bm.verts),
        "faces": len(bm.faces),
        "boundary_edges": sum(1 for edge in bm.edges if len(edge.link_faces) == 1),
        "nonmanifold_edges": sum(1 for edge in bm.edges if not edge.is_manifold),
    }
    bm.free()
    return result


def remove_legacy_inner_objects() -> None:
    for name in LEGACY_INNER_PANES:
        obj = bpy.data.objects.get(name)
        if obj is not None:
            bpy.data.objects.remove(obj, do_unlink=True)


def create_linked_inside_view(outer: bpy.types.Object) -> bpy.types.Object:
    inner = outer.copy()
    inner.data = outer.data
    inner.name = f"{outer.name}.int"
    inner["flightline_canopy_view"] = "inside"
    outer["flightline_canopy_view"] = "outside"
    outer.users_collection[0].objects.link(inner)
    return inner


def base_surface_values(obj: bpy.types.Object) -> tuple[list[float], list[float]]:
    """Return geometry curvature and distance-to-frame values per vertex."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    boundary_vertices = {vertex for edge in bm.edges if len(edge.link_faces) == 1 for vertex in edge.verts}
    tree = KDTree(max(len(boundary_vertices), 1))
    if boundary_vertices:
        for index, vertex in enumerate(boundary_vertices):
            tree.insert(vertex.co, index)
    else:
        tree.insert(Vector(), 0)
    tree.balance()
    curvature = [0.0] * len(mesh.vertices)
    perimeter = [0.0] * len(mesh.vertices)
    for vertex in bm.verts:
        if vertex.link_faces:
            variation = sum(max(0.0, 1.0 - vertex.normal.dot(face.normal)) for face in vertex.link_faces) / len(vertex.link_faces)
            curvature[vertex.index] = min(1.0, math.sqrt(variation) * 3.4)
        distance = tree.find(vertex.co)[2]
        perimeter[vertex.index] = 1.0 - smoothstep(0.004, 0.055, distance)
    bm.free()
    return curvature, perimeter


def rasterize_geometry_masks(sources: list[tuple[bpy.types.Object, list[float], list[float]]]) -> tuple[list[float], list[float], list[float]]:
    size = MASK_SIZE
    curvature_pixels = [0.0] * (size * size)
    perimeter_pixels = [0.0] * (size * size)
    thickness_pixels = [WALL_METRES / 0.005] * (size * size)
    for obj, curvature, perimeter in sources:
        mesh = obj.data
        uv_layer = mesh.uv_layers.active
        if uv_layer is None:
            raise RuntimeError(f"Canopy pane has no UV map: {obj.name}")
        mesh.calc_loop_triangles()
        for triangle in mesh.loop_triangles:
            loop_indices = list(triangle.loops)
            uv = [uv_layer.data[index].uv.copy() for index in loop_indices]
            vertex_indices = [mesh.loops[index].vertex_index for index in loop_indices]
            values_c = [curvature[index] for index in vertex_indices]
            values_p = [perimeter[index] for index in vertex_indices]
            px = [point.x * (size - 1) for point in uv]
            py = [point.y * (size - 1) for point in uv]
            x0, x1 = max(0, math.floor(min(px))), min(size - 1, math.ceil(max(px)))
            y0, y1 = max(0, math.floor(min(py))), min(size - 1, math.ceil(max(py)))
            denominator = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
            if abs(denominator) < 1e-10:
                continue
            for y in range(y0, y1 + 1):
                for x in range(x0, x1 + 1):
                    sx, sy = x + 0.5, y + 0.5
                    a = ((py[1] - py[2]) * (sx - px[2]) + (px[2] - px[1]) * (sy - py[2])) / denominator
                    b = ((py[2] - py[0]) * (sx - px[2]) + (px[0] - px[2]) * (sy - py[2])) / denominator
                    c = 1.0 - a - b
                    if min(a, b, c) < -0.001:
                        continue
                    index = y * size + x
                    curvature_pixels[index] = max(curvature_pixels[index], a * values_c[0] + b * values_c[1] + c * values_c[2])
                    perimeter_pixels[index] = max(perimeter_pixels[index], a * values_p[0] + b * values_p[1] + c * values_p[2])
    return thickness_pixels, curvature_pixels, perimeter_pixels


def save_scalar_mask(name: str, values: list[float]) -> bpy.types.Image:
    existing = bpy.data.images.get(name)
    if existing is not None:
        # Earlier candidates may contain packed 512px images. Reusing those
        # datablocks aliases stale packed pixels during save in Blender 5.2.
        bpy.data.images.remove(existing, do_unlink=True)
    image = bpy.data.images.new(name, width=MASK_SIZE, height=MASK_SIZE, alpha=True)
    rgba = [0.0] * (MASK_SIZE * MASK_SIZE * 4)
    rows = []
    for index, value in enumerate(values):
        value = max(0.0, min(1.0, value))
        rgba[index * 4:index * 4 + 4] = (value, value, value, 1.0)
    for y in range(MASK_SIZE):
        row = bytearray([0])  # PNG filter: none
        for x in range(MASK_SIZE):
            value = round(max(0.0, min(1.0, values[y * MASK_SIZE + x])) * 255.0)
            row.extend((value, value, value, 255))
        rows.append(bytes(row))

    def chunk(kind: bytes, payload: bytes) -> bytes:
        return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", zlib.crc32(kind + payload) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", MASK_SIZE, MASK_SIZE, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(b"".join(rows), 9))
    png += chunk(b"IEND", b"")
    output_path = TEXTURE_DIR / f"{name}.png"
    output_path.write_bytes(png)
    image.pixels.foreach_set(rgba)
    image.update()
    image.colorspace_settings.name = "Non-Color"
    image.filepath_raw = str(output_path)
    image.pack()
    return image


def make_roughness_mask() -> bpy.types.Image:
    rng = random.Random(82118)
    scratches = [
        (rng.uniform(0.06, 0.94), rng.uniform(0.08, 0.92), rng.uniform(-0.8, 0.8), rng.uniform(0.025, 0.11), rng.uniform(0.00055, 0.0016))
        for _ in range(46)
    ]
    fingerprints = ((.18, .38, .075, .11), (.82, .32, .065, .095), (.76, .70, .08, .12))
    values = [0.0] * (MASK_SIZE * MASK_SIZE)
    for y in range(MASK_SIZE):
        v = (y + 0.5) / MASK_SIZE
        for x in range(MASK_SIZE):
            u = (x + 0.5) / MASK_SIZE
            grain = math.sin(u * 911.0 + v * 337.0) * math.sin(u * 271.0 - v * 733.0)
            value = 0.20 + grain * 0.018
            for cx, cy, rx, ry in fingerprints:
                radius = math.sqrt(((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2)
                value += math.exp(-((radius - 0.64) / 0.22) ** 2) * 0.12
            for sx, sy, angle, length, width in scratches:
                dx, dy = u - sx, v - sy
                along = dx * math.cos(angle) + dy * math.sin(angle)
                across = -dx * math.sin(angle) + dy * math.cos(angle)
                value += math.exp(-(across / width) ** 2) * math.exp(-(along / length) ** 8) * 0.16
            values[y * MASK_SIZE + x] = min(1.0, value)
    return save_scalar_mask("ls8-canopy-roughness", values)


def configure_blender_material(roughness_image: bpy.types.Image, panes: list[bpy.types.Object]) -> None:
    material = bpy.data.materials.get("Flightline Canopy Acrylic") or bpy.data.materials.new("Flightline Canopy Acrylic")
    material.use_nodes = True
    material.diffuse_color = (0.93, 0.975, 1.0, 0.16)
    nodes = material.node_tree.nodes
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    principled = nodes.new("ShaderNodeBsdfPrincipled")
    principled.inputs["Base Color"].default_value = (0.93, 0.975, 1.0, 1.0)
    principled.inputs["Metallic"].default_value = 0.0
    principled.inputs["IOR"].default_value = 1.49
    principled.inputs["Alpha"].default_value = 0.16
    if principled.inputs.get("Transmission Weight"):
        principled.inputs["Transmission Weight"].default_value = 1.0
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = roughness_image
    texture.interpolation = "Linear"
    material.node_tree.links.new(texture.outputs["Color"], principled.inputs["Roughness"])
    material.node_tree.links.new(principled.outputs["BSDF"], output.inputs["Surface"])
    for pane in panes:
        pane.data.materials.clear()
        pane.data.materials.append(material)


def main() -> None:
    if Path(bpy.data.filepath).resolve() != SOURCE_BLEND.resolve():
        bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND))
    missing = [name for name in OUTER_PANES + LEGACY_INNER_PANES if bpy.data.objects.get(name) is None]
    if missing:
        raise RuntimeError(f"Missing LS8 canopy objects: {missing}")

    restored_images = repair_external_image_paths()

    bake_sources = []
    repair_reports = {}
    outer_objects = []
    for name in OUTER_PANES:
        obj = bpy.data.objects[name]
        restore_or_preserve_authored_surface(obj)
        repair_reports[name] = repair_outer_surface(obj)
        assign_bake_uv(obj)
        curvature, perimeter = base_surface_values(obj)
        bake_sources.append((obj, curvature, perimeter))
        outer_objects.append(obj)

    TEXTURE_DIR.mkdir(parents=True, exist_ok=True)
    thickness, curvature, perimeter = rasterize_geometry_masks(bake_sources)
    save_scalar_mask("ls8-canopy-thickness", thickness)
    save_scalar_mask("ls8-canopy-curvature", curvature)
    save_scalar_mask("ls8-canopy-perimeter", perimeter)
    roughness_image = make_roughness_mask()

    remove_legacy_inner_objects()
    subdivision_modes = {}
    manifold_reports = {}
    inside_views = []
    for obj in outer_objects:
        subdivision_modes[obj.name] = densify_and_close(obj)
        obj["flightline_canopy_closed_shell"] = True
        obj["flightline_canopy_wall_m"] = WALL_METRES
        obj["flightline_canopy_masks"] = {
            "thickness": "ls8-canopy-thickness.png",
            "curvature": "ls8-canopy-curvature.png",
            "roughness": "ls8-canopy-roughness.png",
            "perimeter": "ls8-canopy-perimeter.png",
        }
        manifold_reports[obj.name] = manifold_report(obj)
        if manifold_reports[obj.name]["nonmanifold_edges"]:
            raise RuntimeError(f"Generated canopy shell is not closed: {obj.name} {manifold_reports[obj.name]}")
        inside_views.append(create_linked_inside_view(obj))

    configure_blender_material(roughness_image, outer_objects)
    bpy.ops.wm.save_as_mainfile(filepath=str(SAVE_BLEND), relative_remap=False)
    OUTPUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    # Removing the legacy inner object can also remove Blender's active object.
    # Restore an explicit view-layer context required by the glTF exporter.
    bpy.ops.object.select_all(action="DESELECT")
    outer_objects[0].hide_set(False)
    outer_objects[0].select_set(True)
    bpy.context.view_layer.objects.active = outer_objects[0]
    with bpy.context.temp_override(
        active_object=outer_objects[0],
        object=outer_objects[0],
        selected_objects=[outer_objects[0]],
        selected_editable_objects=[outer_objects[0]],
    ):
        bpy.ops.export_scene.gltf(
            filepath=str(OUTPUT_GLB),
            export_format="GLB",
            export_apply=True,
            export_animations=False,
            export_cameras=False,
            export_lights=False,
            export_yup=True,
            export_image_format="AUTO",
            export_materials="EXPORT",
            export_extras=True,
            use_visible=True,
        )
    report = {
        "repair": repair_reports,
        "subdivision": subdivision_modes,
        "closed_shells": manifold_reports,
        "linked_inside_views": [obj.name for obj in inside_views],
        "mask_size": MASK_SIZE,
        "wall_metres": WALL_METRES,
        "restored_flightgear_images": restored_images,
    }
    print("FLIGHTLINE_CANOPY_BUILD=" + json.dumps(report, sort_keys=True))
    print(f"Exported repaired LS8 canopy: {OUTPUT_GLB}")
    if CANDIDATE_MODE:
        bpy.ops.wm.quit_blender()


def run_when_ui_is_ready():
    try:
        main()
    except Exception:
        traceback.print_exc()
        if CANDIDATE_MODE:
            bpy.ops.wm.quit_blender()
    return None


if bpy.context.window is None:
    # Blender 5.2 can execute --python before its first GUI window exists. The
    # glTF exporter needs that window for progress and cursor notifications.
    bpy.app.timers.register(run_when_ui_is_ready, first_interval=1.0)
else:
    run_when_ui_is_ready()
