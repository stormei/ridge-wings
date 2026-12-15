"""Targeted offline refinement of ASK21 glazing and curved cockpit frames."""
from pathlib import Path
import sys
import bpy
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(Path(__file__).parent))
from ask21_mesh_quality import refine_curved_mesh
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets/source/flightgear-ask21/ask21-flightgear.blend'))
for obj in bpy.context.scene.objects:
    if obj.type!='MESH':continue
    if obj.name.startswith('GLASS_'):
        refine_curved_mesh(obj,2,preserve_boundary=True)
    elif obj.name.startswith('canopy.'):
        # Spend geometry on the pilot's close front rim; secondary/rear rails
        # need only one level. No subdivision runs in the browser.
        levels=2 if obj.name in {'canopy.frontframe','canopy.frontframe.2'} else 1
        refine_curved_mesh(obj,levels,preserve_boundary=False)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/sailplane/ask21-flightgear.glb'),export_format='GLB',export_yup=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
