"""Bake a dedicated LS8 exterior AO atlas and export it as glTF UV1.

The authored FlightGear livery remains on UV0.  A separate, non-overlapping
atlas records broad ambient occlusion around the wing roots, tail junction,
control gaps, airbrake wells, cockpit rim and landing-gear opening.

Run with:
  blender --background --python scripts/bake_ls8_exterior_pbr.py
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND = ROOT / "assets" / "source" / "flightgear-ls8" / "ls8-flightgear.blend"
OUTPUT_GLB = ROOT / "public" / "models" / "sailplane" / "ls8-flightgear.glb"
OUTPUT_AO = ROOT / "public" / "textures" / "aircraft" / "ls8-exterior-ao.png"
AO_SIZE = 2048
AO_UV_NAME = "AOMap"


def is_exterior(obj: bpy.types.Object) -> bool:
    if obj.type != "MESH":
        return False
    identity = " ".join(
        [obj.name, *(slot.material.name for slot in obj.material_slots if slot.material)]
    ).lower()
    if any(term in identity for term in (
        "glass", "canopy.window", "pilot", "interior", "instrument", "panel",
        "gauge", "radio", "seat", "belt", "stick", "pedal", "placard",
    )):
        return False
    exterior_names = (
        "fuselage", "wing", "aileron", "elevator", "rudder", "hstab",
        "stabilizer", "airbrake", "speedbrake", "gear", "wheel", "canopy.frame",
    )
    return any(name in identity for name in exterior_names)


def main() -> None:
    if not SOURCE_BLEND.exists():
        raise FileNotFoundError(f"Missing LS8 source blend: {SOURCE_BLEND}")

    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND))
    exterior = [obj for obj in bpy.context.scene.objects if is_exterior(obj)]
    if not exterior:
        raise RuntimeError("No LS8 exterior meshes found")

    # Pack all selected objects together so their second UV sets share one
    # atlas.  UV0 remains byte-for-byte compatible with the D-8454 livery.
    bpy.ops.object.select_all(action="DESELECT")
    for obj in exterior:
        obj.select_set(True)
        uv = obj.data.uv_layers.get(AO_UV_NAME) or obj.data.uv_layers.new(name=AO_UV_NAME)
        obj.data.uv_layers.active = uv
        uv.active_render = True
    bpy.context.view_layer.objects.active = exterior[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(62.0),
        island_margin=0.006,
        area_weight=0.4,
        correct_aspect=True,
        scale_to_bounds=False,
    )
    bpy.ops.uv.pack_islands(rotate=True, margin=0.006)
    bpy.ops.object.mode_set(mode="OBJECT")

    old_image = bpy.data.images.get("LS8_Exterior_AO")
    if old_image:
        bpy.data.images.remove(old_image)
    ao_image = bpy.data.images.new(
        "LS8_Exterior_AO", width=AO_SIZE, height=AO_SIZE,
        alpha=False, float_buffer=False,
    )
    ao_image.generated_color = (1.0, 1.0, 1.0, 1.0)
    ao_image.colorspace_settings.name = "Non-Color"

    bake_nodes: list[tuple[bpy.types.Material, bpy.types.Node]] = []
    for obj in exterior:
        for slot in obj.material_slots:
            material = slot.material
            if material is None or not material.use_nodes:
                continue
            existing = next((node for owner, node in bake_nodes if owner == material), None)
            if existing is None:
                node = material.node_tree.nodes.new("ShaderNodeTexImage")
                node.name = "TEMP_LS8_AO_BAKE"
                node.label = "LS8 exterior AO bake target"
                node.image = ao_image
                bake_nodes.append((material, node))
            else:
                node = existing
            material.node_tree.nodes.active = node

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 14
    scene.render.bake.use_clear = True
    scene.render.bake.target = "IMAGE_TEXTURES"
    bpy.ops.object.bake(type="AO", margin=14, use_clear=True)

    OUTPUT_AO.parent.mkdir(parents=True, exist_ok=True)
    ao_image.filepath_raw = str(OUTPUT_AO)
    ao_image.file_format = "PNG"
    ao_image.save()

    for material, node in bake_nodes:
        material.node_tree.nodes.remove(node)

    # Restore the livery UV as TEXCOORD_0; AOMap remains TEXCOORD_1.
    for obj in exterior:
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
    print(f"Baked {AO_SIZE}x{AO_SIZE} exterior AO for {len(exterior)} meshes: {OUTPUT_AO}")
    print(f"Exported LS8 with {AO_UV_NAME} as UV1: {OUTPUT_GLB}")


main()
