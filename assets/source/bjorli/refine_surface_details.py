"""Original maintenance details interpreted against real club photos; no copied scenery.
Reproducible from photo-pass5-base. Preserve the user's active Blender scene.
"""
import bpy, math
ROOT='/Users/eivindstormyr/Documents/ChatGPT/flightsim'
previous=bpy.context.window.scene
scene=bpy.data.scenes.new('Bjorli surface refinement · no people');bpy.context.window.scene=scene

def box(name,xyz,size,mat):
 bpy.ops.mesh.primitive_cube_add(size=1,location=xyz);o=bpy.context.object;o.name=name;o.dimensions=size
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat);return o

for asset in ['hangar','clubhouse']:
 before=set(scene.objects);bpy.ops.import_scene.gltf(filepath=ROOT+'/assets/source/bjorli/photo-pass5-base/'+asset+'.glb')
 imported=set(scene.objects)-before
 for o in imported:
  w=o.matrix_world.copy();o.parent=None;o.matrix_world=w
 materials=[m for o in imported if o.type=='MESH' for m in o.data.materials if m]
 trim=next(m for m in materials if m.name.startswith('Warm painted trim'))
 dark=next(m for m in materials if m.name.startswith('Hangar interior'))
 metal=next(m for m in materials if m.name.startswith('Standing seam graphite'))
 concrete=next(m for m in materials if m.name.startswith('Concrete foundation'))
 if asset=='hangar':
  # Open leaves retain the mapped opening, with shallow pressed-metal channels.
  for side in [-1,1]:
   center=side*27.7*.39
   for i in range(13):box('Hangar leaf pressed channel',(center-2.9+i*.48,-7.64,1.97),(.045,.035,3.82),metal)
   box('Door lower weather strip',(center,-7.665,.16),(5.9,.04,.16),dark)
  box('Worn concrete threshold',(0,-7.62,.12),(15.3,.72,.09),concrete)
  for x in [-6.9,0,6.9]:box('Threshold expansion joint',(x,-7.62,.168),(.025,.7,.006),dark)
 else:
  for side in [-1,1]:
   y=side*(9.5/2+.27)
   for x in [-24.4*.34,-24.4*.13,24.4*.13,24.4*.34]:
    box('Window lower sash',(x,y,3.2*.58-.2),(1.22,.035,.045),trim)
    for dx in [-.65,.65]:box('Window reveal shadow',(x+dx,y-side*.03,3.2*.58),(.045,.035,1.31),dark)
  box('Clubhouse door inset',(0,-5.0,1.1),(.78,.025,1.94),metal)
  box('Clubhouse door glazing',(0,-5.02,1.55),(.55,.02,.65),next(m for m in materials if m.name.startswith('Blue grey glazing')))
 meshes=[o for o in set(scene.objects)-before if o.type=='MESH'];bpy.ops.object.select_all(action='DESELECT')
 for o in meshes:o.select_set(True)
 bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join();o=bpy.context.object;o.name='Bjorli '+asset+' surface pass 5'
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 unique=[];remap=[]
 for m in o.data.materials:
  if m not in unique:unique.append(m)
  remap.append(unique.index(m))
 indices=[remap[p.material_index] for p in o.data.polygons];o.data.materials.clear()
 for m in unique:o.data.materials.append(m)
 for p,i in zip(o.data.polygons,indices):p.material_index=i
 bpy.ops.export_scene.gltf(filepath=ROOT+'/public/models/bjorli/'+asset+'.glb',use_selection=True,use_active_scene=True,export_apply=True)
 if asset=='clubhouse':o.location.x=40
 print(asset,len(o.data.polygons),len(unique))
bpy.ops.wm.save_as_mainfile(filepath=ROOT+'/assets/source/bjorli/bjorli-surface-pass5.blend',copy=True)
bpy.context.window.scene=previous
