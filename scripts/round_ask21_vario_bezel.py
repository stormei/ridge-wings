"""Regularize the native variometer's oversized scallops, preserving UV artwork.

Only the outer annular band is adjusted; dial, needles, screws and animation
pivots stay untouched. Rebake the panel AO after running this script.
"""
from pathlib import Path
import math
import bpy
ROOT=Path(__file__).resolve().parents[1]
path=ROOT/'public/models/sailplane/ask21-panel.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(path))
for obj in bpy.context.scene.objects:
    if obj.name!='ASK21_NATIVE_front_vario_mc-cready' or obj.get('ask21CircularBezel'):continue
    # glTF XY dial plane is Blender XZ. The native ring is centred at zero.
    for vertex in obj.data.vertices:
        x,z=vertex.co.x,vertex.co.z;r=math.hypot(x,z)
        t=max(0,min(1,(r-.0385)/.002));t=t*t*(3-2*t)
        if r>0:
            scale=(r+(.0418-r)*t)/r
            vertex.co.x*=scale;vertex.co.z*=scale
    obj.data.update()
    obj['ask21CircularBezel']=True
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
    export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
