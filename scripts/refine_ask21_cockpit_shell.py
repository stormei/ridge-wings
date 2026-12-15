"""Refine only the close front cockpit shell; retain original UVs and markers.

Run against the current refined GLB, then rebake with -- --shell-only.
No runtime subdivision, new mesh objects or draw calls are introduced.
"""
from pathlib import Path
import sys
import bpy
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(Path(__file__).parent))
from ask21_mesh_quality import refine_curved_mesh
path=ROOT/'public/models/sailplane/ask21-flightgear.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(path))
for obj in bpy.context.scene.objects:
    if obj.type!='MESH' or obj.name!='interiorF' or obj.get('ask21FrontShellRefined'):continue
    refine_curved_mesh(obj,2,preserve_boundary=True)
    obj['ask21FrontShellRefined']=True
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
    export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
