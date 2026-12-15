"""Bake contact AO for the LS8 structural cockpit interior.

The instrument panel, gauges, displays, compass and canopy are deliberately
not bake targets.  They remain visible to the AO rays where appropriate, but
only the cockpit tub, upholstery and physical controls receive this atlas.

Run with:
  blender --background assets/source/flightgear-ls8/ls8-flightgear.blend \
    --python scripts/bake_ls8_interior_ao.py
"""

from __future__ import annotations

from pathlib import Path

import bpy


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_AO = ROOT / "public" / "textures" / "aircraft" / "ls8-interior-ao.png"
AO_SIZE = 2048
AO_UV_NAME = "AOMap"

STRUCTURAL_NAMES = {
    "armrest_cushion",
    "backrest",
    "battery.switch.base.e",
    "battery.switch.base.sc",
    "battery.switch.e",
    "battery.switch.sc",
    "button",
    "button.radio",
    "button.vario",
    "button.xpdr",
    "canopy.frame.int",
    "gear.lever",
    "headrest",
    "interior",
    "interior2",
    "nose.int",
    "pushbuttons",
    "seatcushion",
    "speedbrake.lever",
    "stick_stick_mesh",
    "trim.lever",
    "ventilation_lever",
}


def is_structural_interior(obj: bpy.types.Object) -> bool:
    return obj.type == "MESH" and obj.name.lower() in STRUCTURAL_NAMES


def main() -> None:
    targets = [obj for obj in bpy.context.scene.objects if is_structural_interior(obj)]
    if not targets:
        raise RuntimeError("No LS8 structural cockpit meshes found")

    missing_uv = [obj.name for obj in targets if obj.data.uv_layers.get(AO_UV_NAME) is None]
    if missing_uv:
        raise RuntimeError(f"Structural cockpit meshes are missing {AO_UV_NAME}: {missing_uv}")

    # Transparent FlightGear overlay cards and removable occupants must not
    # paint rectangular or person-shaped darkness into the permanent interior.
    hidden: list[tuple[bpy.types.Object, bool]] = []
    for obj in bpy.context.scene.objects:
        name = obj.name.lower()
        if "glass" in name or "pilot" in name or name in {
            "fgi_vario_vario.face2",
            "fgi_vario_vario.shadow",
        }:
            hidden.append((obj, obj.hide_render))
            obj.hide_render = True

    old_image = bpy.data.images.get("LS8_Structural_Interior_AO")
    if old_image:
        bpy.data.images.remove(old_image)
    ao_image = bpy.data.images.new(
        "LS8_Structural_Interior_AO",
        width=AO_SIZE,
        height=AO_SIZE,
        alpha=False,
        float_buffer=False,
    )
    ao_image.generated_color = (1.0, 1.0, 1.0, 1.0)
    ao_image.colorspace_settings.name = "Non-Color"

    bake_nodes: list[
        tuple[
            bpy.types.Material,
            bpy.types.Node,
            bpy.types.Node,
            bpy.types.Node,
            bpy.types.NodeSocket | None,
        ]
    ] = []
    for obj in targets:
        uv = obj.data.uv_layers[AO_UV_NAME]
        obj.data.uv_layers.active = uv
        uv.active_render = True
        for slot in obj.material_slots:
            material = slot.material
            if material is None or not material.use_nodes:
                continue
            existing = next((entry for entry in bake_nodes if entry[0] == material), None)
            if existing is None:
                nodes = material.node_tree.nodes
                links = material.node_tree.links
                image_node = nodes.new("ShaderNodeTexImage")
                image_node.name = "TEMP_LS8_INTERIOR_AO_BAKE"
                image_node.label = "LS8 structural interior AO bake target"
                image_node.image = ao_image
                ao_node = nodes.new("ShaderNodeAmbientOcclusion")
                ao_node.samples = 48
                ao_node.inputs["Distance"].default_value = 0.22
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

    bpy.ops.object.select_all(action="DESELECT")
    for obj in targets:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 18
    scene.render.bake.use_clear = True
    scene.render.bake.target = "IMAGE_TEXTURES"
    bpy.ops.object.bake(type="EMIT", margin=18, use_clear=True)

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

    for obj in targets:
        obj.data.uv_layers[0].active_render = True
        obj.data.uv_layers.active_index = 0
    for obj, was_hidden in hidden:
        obj.hide_render = was_hidden

    print(f"Baked {AO_SIZE}x{AO_SIZE} structural cockpit AO for {len(targets)} meshes")
    print(f"Wrote {OUTPUT_AO}")


main()
