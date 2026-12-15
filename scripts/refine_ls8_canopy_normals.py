"""Make the LS8 inner canopy normals consistently face the cockpit.

The FlightGear import contains mixed winding on the inner acrylic meshes.  A
double-sided transparent material therefore shades neighbouring canopy panels
from opposite normal directions, producing a large artificial reflection band.
This pass preserves the geometry and UVs while orienting every inner face
toward the canopy volume and rebuilding smooth vertex normals.
"""

from __future__ import annotations

from pathlib import Path

import bpy
import bmesh
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND = ROOT / "assets" / "source" / "flightgear-ls8" / "ls8-flightgear.blend"
OUTPUT_GLB = ROOT / "public" / "models" / "sailplane" / "ls8-flightgear.glb"
INNER_CANOPY_MESHES = (
    "canopy.glass.int",
    "canopy.window.int",
    "canopy.window.small_window.int",
)


def orient_faces_inward(obj: bpy.types.Object) -> None:
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()

    # The canopy is an open shell.  Pointing each face toward the shell's
    # volume is more reliable than Blender's closed-volume recalculation.
    reference = sum((vert.co for vert in bm.verts), Vector()) / len(bm.verts)
    outward_faces = [
        face
        for face in bm.faces
        if face.normal.dot(reference - face.calc_center_median()) < 0.0
    ]
    if outward_faces:
        bmesh.ops.reverse_faces(bm, faces=outward_faces)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.update()
    print(f"Oriented {obj.name}: reversed {len(outward_faces)} faces")


def main() -> None:
    for name in INNER_CANOPY_MESHES:
        obj = bpy.data.objects.get(name)
        if obj is None or obj.type != "MESH":
            raise RuntimeError(f"Missing LS8 inner canopy mesh: {name}")
        orient_faces_inward(obj)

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
    print(f"Exported refined LS8 canopy: {OUTPUT_GLB}")


main()
