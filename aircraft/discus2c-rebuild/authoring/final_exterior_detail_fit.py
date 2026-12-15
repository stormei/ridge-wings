import bpy
from mathutils import Vector
# Match wheel envelope measurements while retaining our own revolve topology.
targets=[('RB | Main tyre',[-.0436044112,-.0550917834,-.6458389759],[.0445696861,.3055244088,-.2852227688]),('RB | Tail tyre',[-.0304121654,4.2347259521,-.1680228710],[.0305508543,4.3686132431,-.0341359824])]
for name,lo,hi in targets:
 o=bpy.data.objects[name];oldlo=[min(v.co[i] for v in o.data.vertices) for i in range(3)];oldhi=[max(v.co[i] for v in o.data.vertices) for i in range(3)]
 for v in o.data.vertices:
  for i in range(3):v.co[i]=lo[i]+(v.co[i]-oldlo[i])/(oldhi[i]-oldlo[i])*(hi[i]-lo[i])
 o['fit']='Reference bounding dimensions only; own original revolved tyre topology'
# Remove duplicate inspection cameras left by repeated exports.
for o in list(bpy.data.objects):
 if o.type=='CAMERA' and o.name.startswith('RB |') and '.00' in o.name:bpy.data.objects.remove(o,do_unlink=True)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
print('FINAL_EXTERIOR_DETAILS_FITTED')
