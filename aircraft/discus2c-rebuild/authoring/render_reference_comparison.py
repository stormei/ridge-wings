import bpy
from mathutils import Vector
s=bpy.context.scene
try:s.render.engine='BLENDER_WORKBENCH'
except TypeError:pass
s.display.shading.light='FLAT';s.display.shading.color_type='SINGLE';s.display.shading.single_color=(1,1,1);s.display.shading.show_shadows=False;s.display.shading.show_cavity=False;s.display.shading.show_specular_highlight=False
for a in bpy.context.screen.areas:
 if a.type=='VIEW_3D':
  a.spaces.active.shading.light='FLAT';a.spaces.active.shading.color_type='SINGLE';a.spaces.active.shading.single_color=(1,1,1);a.spaces.active.shading.show_cavity=False;a.spaces.active.shading.show_shadows=False
s.render.film_transparent=True;s.render.image_settings.color_mode='RGBA';s.render.resolution_x=1600;s.render.resolution_y=1000;s.render.resolution_percentage=100
source_names=['MAIN_FUSELAGE','TAIL_RUDDER','WING_LEFT','WING_RIGHT','ALIERON_INNER_LEFT','ALIERON_OUTTER_LEFT','ALIERON_INNER_RIGHT','ALIERON_OUTTER_RIGHT','TAIL_STAB','TAIL_ELEVATOR','GEAR_MAIN_TIRE','GEAR_BACK_TIRE']
source=[bpy.data.objects['REF_GF_EXT | '+n] for n in source_names]+[bpy.data.objects['REF_GF | CANOPY_GLASS_CLEAR']]
own=[o for o in s.objects if o.name.startswith('CHECK_OWN |') and (o.get('exterior_fit') or any(k in o.name for k in ['Main tyre','Tail tyre'])) and o.type=='MESH']
cam=s.camera;cam.data.type='ORTHO'
views=[('top',(0,1.3,15),(0,1.3,0),19.0),('side',(15,1.4,.35),(0,1.4,.35),7.6),('front',(0,-15,.36),(0,1,.36),19.0)]
for title,loc,target,scale in views:
 cam.location=loc;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=scale
 for tag,group in [('reference',source),('rebuilt',own)]:
  keep=set(group)
  for o in s.objects:
   if o.type=='MESH':o.hide_render=o not in keep
  s.render.filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/reference-only/discus-msfs/comparison/'+title+'-'+tag+'.png';bpy.ops.render.render(write_still=True)
print('SIX_ALIGNED_SILHOUETTES_RENDERED')
