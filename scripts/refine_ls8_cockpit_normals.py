"""Repair LS8 cockpit-shell shading without changing its silhouette.

The imported FlightGear shell contains coincident vertices at several smooth
surface boundaries.  Welding only those near-identical points and rebuilding
the normals removes the visible triangular/vertical facets.  Genuine moulded
corners remain sharp through an angle-based sharp-edge pass.
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
import bmesh


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND = ROOT / "assets" / "source" / "flightgear-ls8" / "ls8-flightgear.blend"
OUTPUT_GLB = ROOT / "public" / "models" / "sailplane" / "ls8-flightgear.glb"
TUB_MESHES = ("interior", "interior2", "nose.int")


def rebuild_normals(obj: bpy.types.Object) -> None:
    mesh = obj.data
    before = len(mesh.vertices)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00002)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    # Preserve actual corners while allowing the curved tub to interpolate
    # continuously across the former imported vertex boundaries.
    mesh.set_sharp_from_angle(angle=math.radians(52.0))
    mesh.update()
    print(f"Refined {obj.name}: {before} -> {len(mesh.vertices)} vertices")


def main() -> None:
    for name in TUB_MESHES:
        obj = bpy.data.objects.get(name)
        if obj is None or obj.type != "MESH":
            raise RuntimeError(f"Missing LS8 cockpit tub mesh: {name}")
        rebuild_normals(obj)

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
    print(f"Exported refined LS8 cockpit: {OUTPUT_GLB}")


main()
