"""Bake LS8 cockpit ambient occlusion into a dedicated UV1 atlas.

The FlightGear interior atlas contains diffuse colour and legacy painted
lighting, but no spatially correct occlusion.  This pass packs the panel,
cockpit shell, upholstery and controls into a non-overlapping second UV set
and bakes contact depth from the complete aircraft/cockpit geometry.

Run with:
  blender --background --python scripts/bake_ls8_cockpit_ao.py
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
import bmesh


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND = ROOT / "assets" / "source" / "flightgear-ls8" / "ls8-flightgear.blend"
OUTPUT_GLB = ROOT / "public" / "models" / "sailplane" / "ls8-flightgear.glb"
OUTPUT_AO = ROOT / "public" / "textures" / "aircraft" / "ls8-cockpit-ao.png"
AO_SIZE = 2048
AO_UV_NAME = "AOMap"


def rebuild_panel_normals(obj: bpy.types.Object) -> None:
    """Normalize panel topology and rebuild continuous surface normals.

    The FlightGear panels arrive marked smooth but retain coarse imported
    normals. A conservative weld is harmless when no duplicate boundaries are
    present; recalculating afterward is the important step. The authored
    silhouette and instrument apertures remain unchanged.
    """
    if obj.name not in {"panel.1", "panel.2"}:
        return
    mesh = obj.data
    before = len(mesh.vertices)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.000075)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.update()
    print(f"Rebuilt {obj.name} panel normals: {before} -> {len(mesh.vertices)} vertices")


def is_cockpit_surface(obj: bpy.types.Object) -> bool:
    if obj.type != "MESH":
        return False
    identity = " ".join(
        [obj.name, *(slot.material.name for slot in obj.material_slots if slot.material)]
    ).lower()
    if any(term in identity for term in ("glass", "pilot", "fgi_")):
        return False
    cockpit_terms = (
        "panel", "interior", "intparts", "cockpit", "nose.int",
        "canopy.frame.int", "seat", "cushion", "armrest", "belt",
        "stick", "grip", "pedal", "lever", "handle", "knob",
    )
    return any(term in identity for term in cockpit_terms)


def main() -> None:
    if not SOURCE_BLEND.exists():
        raise FileNotFoundError(f"Missing LS8 source blend: {SOURCE_BLEND}")

    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND))
    # These legacy transparent cards are compositing overlays in FlightGear,
    # not physical cockpit surfaces. They must not cast AO onto the panel;
    # otherwise their rectangular geometry leaves a dark box around the
    # scaled mechanical variometer even when the cards are hidden at runtime.
    transparent_overlay_occluders = [
        obj for obj in bpy.context.scene.objects
        if obj.name.lower() in {
            "fgi_vario_vario.face2",
            "fgi_vario_vario.shadow",
        }
    ]
    for obj in transparent_overlay_occluders:
        obj.hide_render = True
    cockpit = [obj for obj in bpy.context.scene.objects if is_cockpit_surface(obj)]
    if not cockpit:
        raise RuntimeError("No LS8 cockpit meshes found")
    for obj in cockpit:
        rebuild_panel_normals(obj)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in cockpit:
        obj.select_set(True)
        uv = obj.data.uv_layers.get(AO_UV_NAME) or obj.data.uv_layers.new(name=AO_UV_NAME)
        obj.data.uv_layers.active = uv
        uv.active_render = True
    bpy.context.view_layer.objects.active = cockpit[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(58.0),
        island_margin=0.008,
        area_weight=0.55,
        correct_aspect=True,
        scale_to_bounds=False,
    )
    bpy.ops.uv.pack_islands(rotate=True, margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")

    old_image = bpy.data.images.get("LS8_Cockpit_AO")
    if old_image:
        bpy.data.images.remove(old_image)
    ao_image = bpy.data.images.new(
        "LS8_Cockpit_AO", width=AO_SIZE, height=AO_SIZE,
        alpha=False, float_buffer=False,
    )
    ao_image.generated_color = (1.0, 1.0, 1.0, 1.0)
    ao_image.colorspace_settings.name = "Non-Color"

    bake_nodes: list[tuple[bpy.types.Material, bpy.types.Node, bpy.types.Node, bpy.types.Node, bpy.types.NodeSocket | None]] = []
    for obj in cockpit:
        for slot in obj.material_slots:
            material = slot.material
            if material is None or not material.use_nodes:
                continue
            existing = next((entry for entry in bake_nodes if entry[0] == material), None)
            if existing is None:
                nodes = material.node_tree.nodes
                links = material.node_tree.links
                image_node = nodes.new("ShaderNodeTexImage")
                image_node.name = "TEMP_LS8_COCKPIT_AO_BAKE"
                image_node.label = "LS8 cockpit AO bake target"
                image_node.image = ao_image
                ao_node = nodes.new("ShaderNodeAmbientOcclusion")
                ao_node.samples = 32
                ao_node.inputs["Distance"].default_value = 0.18
                emission_node = nodes.new("ShaderNodeEmission")
                emission_node.inputs["Strength"].default_value = 1.0
                output_node = next(
                    node for node in nodes
                    if node.type == "OUTPUT_MATERIAL" and node.is_active_output
                )
                surface = output_node.inputs["Surface"]
                original_surface = surface.links[0].from_socket if surface.links else None
                links.new(ao_node.outputs["Color"], emission_node.inputs["Color"])
                links.new(emission_node.outputs["Emission"], surface)
                existing = (material, image_node, ao_node, emission_node, original_surface)
                bake_nodes.append(existing)
            material.node_tree.nodes.active = existing[1]

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 18
    scene.render.bake.use_clear = True
    scene.render.bake.target = "IMAGE_TEXTURES"
    bpy.ops.object.bake(type="EMIT", margin=18, use_clear=True)

    for obj in transparent_overlay_occluders:
        obj.hide_render = False

    OUTPUT_AO.parent.mkdir(parents=True, exist_ok=True)
    ao_image.filepath_raw = str(OUTPUT_AO)
    ao_image.file_format = "PNG"
    ao_image.save()

    for material, image_node, ao_node, emission_node, original_surface in bake_nodes:
        nodes = material.node_tree.nodes
        links = material.node_tree.links
        surface = next(
            node for node in nodes
            if node.type == "OUTPUT_MATERIAL" and node.is_active_output
        ).inputs["Surface"]
        if original_surface is not None:
            links.new(original_surface, surface)
        nodes.remove(image_node)
        nodes.remove(ao_node)
        nodes.remove(emission_node)

    # Keep the authored FlightGear texture on TEXCOORD_0. AOMap exports as
    # TEXCOORD_1 and is sampled explicitly by the runtime material.
    for obj in cockpit:
        obj.data.uv_layers[0].active_render = True
        obj.data.uv_layers.active_index = 0

    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_BLEND))
    OUTPUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT_GLB), export_format="GLB", export_apply=True,
        export_animations=False, export_cameras=False, export_lights=False,
        export_yup=True, export_image_format="AUTO", export_materials="EXPORT",
        export_extras=True,
    )
    print(f"Baked {AO_SIZE}x{AO_SIZE} cockpit AO for {len(cockpit)} meshes: {OUTPUT_AO}")
    print(f"Exported LS8 with cockpit {AO_UV_NAME} as UV1: {OUTPUT_GLB}")


main()
