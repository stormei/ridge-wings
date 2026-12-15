"""Add restrained manufactured edge highlights to the LS8 panel shells.

The FlightGear meshes have sharp mathematical boundaries. A narrow,
angle-limited bevel catches cockpit light along actual corners without touching
the coplanar triangulation or changing instrument placement.
"""

from pathlib import Path
import math

import bpy


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND = ROOT / "assets" / "source" / "flightgear-ls8" / "ls8-flightgear.blend"
OUTPUT_GLB = ROOT / "public" / "models" / "sailplane" / "ls8-flightgear.glb"
MODIFIER_NAME = "LS8_PANEL_MICRO_BEVEL"


def main() -> None:
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND))
    refined = []
    for name in ("panel.1", "panel.2"):
        obj = bpy.data.objects.get(name)
        if obj is None or obj.type != "MESH":
            raise RuntimeError(f"Missing LS8 cockpit mesh: {name}")
        old = obj.modifiers.get(MODIFIER_NAME)
        if old is not None:
            obj.modifiers.remove(old)
        bevel = obj.modifiers.new(MODIFIER_NAME, "BEVEL")
        bevel.width = 0.0012
        bevel.segments = 2
        bevel.limit_method = "ANGLE"
        bevel.angle_limit = math.radians(28.0)
        bevel.affect = "EDGES"
        bevel.harden_normals = True
        refined.append(obj)

    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_BLEND))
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
    print(f"Added 1.2 mm panel bevel to {len(refined)} meshes: {OUTPUT_GLB}")


main()
