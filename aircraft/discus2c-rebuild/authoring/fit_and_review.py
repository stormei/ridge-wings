import bpy,math
from mathutils import Vector
s=bpy.context.scene
# Correct bolster width against the authored fuselage, preserving the contoured section.
for name in ['RB | Left fitted side bolster','RB | Right fitted side bolster']:
 o=bpy.data.objects[name];side=1 if 'Left' in name else -1
 for v in o.data.vertices:v.co.x-=side*.025
for o in bpy.data.objects:
 if 'Side bolster tailored seam' in o.name:
  for sp in o.data.splines:
   for p in sp.points:p.co.x-=.025 if p.co.x>0 else -.025
# Native material response, retaining procedural weave/grain and neutral studio lights.
for name,c in [('RB | Moulded composite',(.018,.023,.027)),('RB | Charcoal fabric',(.025,.033,.041))]:
 m=bpy.data.materials[name];p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*c,1);m.diffuse_color=(*c,1)
# Flatten the pressure window's cap shading so the tiny LCD remains legible.
for o in bpy.data.objects:
 if o.type=='MESH' and any(k in o.name for k in ['LCD','display','screen','window','continuous dashboard','formed red master','sculpted frame','shaped transponder']):
  for p in o.data.polygons:
   if abs(p.normal.y)>.95:p.use_smooth=False
canopy=bpy.data.objects['RB | Canopy acrylic surface'];canopy.hide_render=True
s.render.resolution_x=1400;s.render.resolution_y=1100;s.cycles.samples=56
cam=s.camera;cam.data.type='ORTHO';cam.data.ortho_scale=1.95;cam.location=(.90,.30,.95);cam.rotation_euler=(Vector((0,-.72,-.025))-cam.location).to_track_quat('-Z','Y').to_euler();s.render.filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/cockpit-review.png';bpy.ops.render.render(write_still=True)
cam.data.type='PERSP';cam.data.lens=27;cam.location=(0,-.22,.305);cam.rotation_euler=(Vector((0,-.98,.025))-cam.location).to_track_quat('-Z','Y').to_euler();s.render.filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/pilot-eye-review.png';bpy.ops.render.render(write_still=True)
canopy.hide_render=False
cam.data.type='ORTHO';cam.data.ortho_scale=20;cam.location=(10,-12,9);cam.rotation_euler=(Vector((0,1,.4))-cam.location).to_track_quat('-Z','Y').to_euler();s.render.filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/aircraft-review.png';bpy.ops.render.render(write_still=True)
canopy.hide_render=True
for a in bpy.context.screen.areas:
 if a.type=='VIEW_3D':
  v=a.spaces.active;v.region_3d.view_location=(0,-.7,-.02);v.region_3d.view_distance=2.0;v.region_3d.view_rotation=(Vector((0,-.7,-.02))-Vector((.9,.3,.95))).to_track_quat('-Z','Y');v.region_3d.view_perspective='ORTHO';v.shading.type='MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
print('FIT_AND_THREE_VIEW_REVIEW_READY')
