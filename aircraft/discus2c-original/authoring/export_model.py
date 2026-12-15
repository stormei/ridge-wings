"""Export only the independently authored aircraft hierarchy through Blender MCP."""
import bpy,re
from mathutils import Vector
s=bpy.context.scene;s.frame_set(1);root=bpy.data.objects['DISCUS2C_ORIGINAL']
bpy.data.objects['Canopy | original acrylic loft'].hide_render=False
originals=[root]+list(root.children_recursive);copies=[]
for o in originals:
 if o.type not in ['CURVE','FONT']:continue
 dup=o.copy();dup.data=o.data.copy();dup.name=o.name+' | export mesh';s.collection.objects.link(dup)
 bpy.ops.object.select_all(action='DESELECT');dup.select_set(True);bpy.context.view_layer.objects.active=dup;bpy.ops.object.convert(target='MESH');copies.append(bpy.context.object)
bpy.ops.object.select_all(action='DESELECT')
for o in originals:
 if o.type not in ['CURVE','FONT']:o.select_set(True)
for o in copies:o.select_set(True)
bpy.context.view_layer.objects.active=root
try:bpy.ops.export_scene.gltf(export_format='')
except TypeError as error:
 valid=re.findall("'([^']+)'",str(error));formats=[v for v in valid if v=='GLB']
 if not formats:raise
 bpy.ops.export_scene.gltf(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/discus2c-original.glb',export_format=formats[0],use_selection=True,export_animations=True,export_animation_mode='ACTIONS',export_apply=True,export_extras=True)
for o in copies:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.object.select_all(action='DESELECT');root.select_set(True);bpy.context.view_layer.objects.active=root
# Focus the live Blender viewport on the revised interior without construction overlays.
camera=s.camera;camera.data.type='ORTHO';camera.location=(.68,2.32,1.90);camera.rotation_euler=(Vector((0,1.22,.60))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=1.72
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  view=area.spaces.active;view.overlay.show_extras=False;view.overlay.show_relationship_lines=False;view.overlay.show_floor=False
  view.region_3d.view_location=(0,1.27,.60);view.region_3d.view_distance=2.0;view.region_3d.view_rotation=camera.rotation_euler.to_quaternion();view.region_3d.view_perspective='ORTHO'
# Keep neutral canopy/controls and the complete editable source in the saved file.
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('UPDATED_COCKPIT_EXPORT_AND_PROJECT_SAVED')
