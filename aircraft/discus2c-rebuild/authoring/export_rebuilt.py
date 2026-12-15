"""Export authored hierarchy and keep the source editable."""
import bpy,re,math,json
from mathutils import Vector
s=bpy.context.scene;root=bpy.data.objects['DISCUS_REBUILT'];s.frame_set(1)
assert not any(o.name.startswith('REF_GF') for o in bpy.data.objects)
assert not any(i.source=='FILE' for i in bpy.data.images)
objects=[root]+list(root.children_recursive);copies=[]
visibility=[(o,o.hide_get()) for o in objects]
for o in objects:o.hide_set(False)
for o in objects:
 if o.type not in ['CURVE','FONT']:continue
 dup=o.copy();dup.data=o.data.copy();dup.name=o.name+' | export mesh';s.collection.objects.link(dup);bpy.ops.object.select_all(action='DESELECT');dup.select_set(True);bpy.context.view_layer.objects.active=dup;bpy.ops.object.convert(target='MESH');copies.append(bpy.context.object)
bpy.ops.object.select_all(action='DESELECT')
for o in objects:
 if o.type not in ['CURVE','FONT']:o.select_set(True)
for o in copies:o.select_set(True)
bpy.context.view_layer.objects.active=root
try:bpy.ops.export_scene.gltf(export_format='')
except TypeError as error:
 formats=re.findall("'([^']+)'",str(error))
 if 'GLB' not in formats:raise
 bpy.ops.export_scene.gltf(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/discus2c-rebuilt.glb',export_format='GLB',use_selection=True,export_apply=True,export_extras=True,export_animations=False)
for o in copies:bpy.data.objects.remove(o,do_unlink=True)
for o,hidden in visibility:o.hide_set(hidden)
bpy.ops.object.select_all(action='DESELECT');root.select_set(True);bpy.context.view_layer.objects.active=root
# Inspection cameras are retained separately from the exported aircraft.
studio=bpy.data.collections['REBUILD | Inspection studio']
views=[('Cockpit',(.90,.30,.95),(0,-.72,-.025),1.95),('Top',(0,1,15),(0,1,0),20),('Side',(15,1,.2),(0,1,.2),8),('Front',(0,-15,.2),(0,1,.2),20)]
for name,loc,target,scale in views:
 o=bpy.data.objects.get('RB | '+name+' inspection')
 if o is None:
  d=bpy.data.cameras.new('RB | '+name+' inspection');o=bpy.data.objects.new(d.name,d);studio.objects.link(o)
 else:d=o.data
 o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler();d.type='ORTHO';d.ortho_scale=scale
s.camera=bpy.data.objects['RB | Cockpit inspection'];bpy.data.objects['RB | Canopy acrylic surface'].hide_render=False
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
print('AUTHORED_EXPORT_AND_EDITABLE_PROJECT_READY')
