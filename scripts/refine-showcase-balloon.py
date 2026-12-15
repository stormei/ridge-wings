"""Refine the CC0 envelope for close scenic flybys; retain the source GLB."""
from pathlib import Path
import bpy

ROOT=Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'public/models/balloons/envelope.glb'))
panels=[o for o in bpy.context.scene.objects if o.type=='MESH' and any(m and m.name.startswith('canvas') for m in o.data.materials)]
bpy.ops.object.select_all(action='DESELECT')
for o in panels:o.select_set(True)
bpy.context.view_layer.objects.active=panels[0]
bpy.ops.object.join()
envelope=bpy.context.object
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
# glTF quantization duplicates border vertices between coloured primitives.
bpy.ops.mesh.remove_doubles(threshold=.004)
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')
for polygon in envelope.data.polygons:polygon.use_smooth=True
sub=envelope.modifiers.new('Smooth fabric envelope','SUBSURF')
sub.levels=2;sub.render_levels=2
bpy.ops.object.modifier_apply(modifier=sub.name)
envelope.name='Refined fabric envelope'
for o in bpy.context.scene.objects:
 if o.type=='MESH' and o!=envelope:
  for polygon in o.data.polygons:polygon.use_smooth=True
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/balloons/envelope-refined.glb'),export_format='GLB',export_animations=False)
print('Refined envelope exported',len(envelope.data.polygons),'faces')
