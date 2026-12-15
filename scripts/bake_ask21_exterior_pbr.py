"""Bake a dedicated ASK 21 exterior AO atlas and export UV1 in the web GLB.

The original FlightGear UV map remains untouched for its livery. Exterior
parts receive a second, non-overlapping UV channel used by Three.js aoMap.

Run with:
  blender --background --python scripts/bake_ask21_exterior_pbr.py
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND = ROOT / "assets" / "source" / "flightgear-ask21" / "ask21-flightgear.blend"
OUTPUT_GLB = ROOT / "public" / "models" / "sailplane" / "ask21-flightgear.glb"
OUTPUT_AO = ROOT / "public" / "textures" / "aircraft" / "ask21-exterior-ao.png"
AO_SIZE = 2048
AO_UV_NAME = "AOMap"


def is_exterior(obj: bpy.types.Object) -> bool:
    if obj.type != "MESH":
        return False
    identity = " ".join([obj.name, *(slot.material.name for slot in obj.material_slots if slot.material)]).lower()
    if "glass" in identity or "intparts" in identity or "interior" in identity:
        return False
    exterior_names = (
        "wing", "aileron", "elevator", "rudder", "stabilizer", "vstabilizer",
        "fuselage", "airbrake", "speedbrake", "gearfairing",
    )
    return any(name in identity for name in exterior_names)


def main() -> None:
    if not SOURCE_BLEND.exists():
        raise FileNotFoundError(f"Missing ASK 21 source blend: {SOURCE_BLEND}")

    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND))
    exterior = [obj for obj in bpy.context.scene.objects if is_exterior(obj)]
    if not exterior:
        raise RuntimeError("No ASK 21 exterior meshes found")

    # Add UV1 while preserving the FlightGear livery in UV0. Multi-object edit
    # mode lets Blender pack every exterior island into one shared atlas.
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
        area_weight=0.35,
        correct_aspect=True,
        scale_to_bounds=False,
    )
    bpy.ops.uv.pack_islands(rotate=True, margin=0.006)
    bpy.ops.object.mode_set(mode="OBJECT")

    ao_image = bpy.data.images.get("ASK21_Exterior_AO") or bpy.data.images.new(
        "ASK21_Exterior_AO", width=AO_SIZE, height=AO_SIZE, alpha=False, float_buffer=False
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
                node.name = "TEMP_ASK21_AO_BAKE"
                node.label = "ASK 21 exterior AO bake target"
                node.image = ao_image
                bake_nodes.append((material, node))
            else:
                node = existing
            material.node_tree.nodes.active = node

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 14
    scene.render.bake.use_clear = True
    scene.render.bake.target = "IMAGE_TEXTURES"
    bpy.ops.object.bake(type="AO", margin=14, use_clear=True)

    OUTPUT_AO.parent.mkdir(parents=True, exist_ok=True)
    ao_image.filepath_raw = str(OUTPUT_AO)
    ao_image.file_format = "PNG"
    ao_image.save()

    # The atlas is loaded once at runtime and attached as aoMap. Removing the
    # temporary bake nodes prevents accidental base-color export duplication.
    for material, node in bake_nodes:
        material.node_tree.nodes.remove(node)

    # Restore UV0 as the render UV while retaining AOMap as TEXCOORD_1.
    for obj in exterior:
        obj.data.uv_layers[0].active_render = True
        obj.data.uv_layers.active_index = 0

    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_BLEND))
    OUTPUT_GLB.parent.mkdir(parents=True, exist_ok=True)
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
    )
    print(f"Baked {AO_SIZE}x{AO_SIZE} exterior AO for {len(exterior)} meshes: {OUTPUT_AO}")
    print(f"Exported ASK 21 with {AO_UV_NAME} as UV1: {OUTPUT_GLB}")


main()
