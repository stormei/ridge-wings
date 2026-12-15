"""Original interpreted maintenance/access details; no third-party scenery copied.
Apply once after build_airfield.py rebuilds the base GLBs.
Run through Blender MCP in a separate scene, preserving the user's other scenes.
The source .blend is a session copy; runtime GLB exports contain only each building.
"""
import bpy, math
from mathutils import Vector

ROOT='/Users/eivindstormyr/Documents/ChatGPT/flightsim'
previous_scene=bpy.context.window.scene
scene=bpy.data.scenes.new('Bjorli facilities refinement · no people')
bpy.context.window.scene=scene

def material(name,color,roughness=.75,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1)
 p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=roughness;p.inputs['Metallic'].default_value=metal
 return m

zinc=material('Bjorli folded zinc detail',(.25,.29,.30),.58,.55)
paint=material('Bjorli aged trim detail',(.65,.66,.59),.86)
rubber=material('Bjorli door seals',(.025,.03,.028),.98)
concrete=material('Bjorli step aggregate',(.26,.28,.25),.94)
timber=material('Bjorli terrace joinery',(.23,.18,.11),.91)
dark=material('Bjorli ventilation recess',(.045,.052,.047),.94)

def box(name,xyz,size,mat,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
 o=bpy.context.object;o.name=name;o.dimensions=size
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat)
 if bevel:
  modifier=o.modifiers.new('Small manufactured edge','BEVEL');modifier.width=bevel;modifier.segments=2
  bpy.ops.object.modifier_apply(modifier=modifier.name)
 return o

def beam(name,a,b,r,mat):
 a,b=Vector(a),Vector(b);delta=b-a
 bpy.ops.mesh.primitive_cylinder_add(vertices=8,radius=r,depth=delta.length,location=(a+b)/2)
 o=bpy.context.object;o.name=name;o.rotation_euler=delta.to_track_quat('Z','Y').to_euler();o.data.materials.append(mat);return o

results=[]
for asset,w,d,h,rise in [('hangar',27.7,14.8,4.6,3.8),('clubhouse',24.4,9.5,3.2,2.1)]:
 before=set(scene.objects)
 bpy.ops.import_scene.gltf(filepath=ROOT+'/public/models/bjorli/'+asset+'.glb')
 imported=set(scene.objects)-before
 for obj in imported:
  world=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=world
 # Folded ridge flashing and end fascia follow the existing roof, rather than
 # changing its mapped footprint, pitch or orientation.
 for side in [-1,1]:
  cap=box(asset+' ridge flashing',(0,side*.11,h+rise+.055),(w+.72,.29,.035),zinc)
  cap.rotation_euler.x=-side*math.atan2(rise,d/2)
  for end in [-1,1]:
   beam(asset+' gable fascia',(end*(w/2+.12),0,h+rise),(end*(w/2+.12),side*(d/2+.22),h-.04),.045,paint)
  # Visible gutter support straps, downpipe shoes and fixing collars.
  for i in range(1,int(w/2.6)+1):
   x=-w/2+i*2.6
   box(asset+' gutter bracket',(x,side*(d/2+.035),h-.055),(.055,.22,.055),zinc)
  for z in [.45,1.75,3.05]:
   if z<h:box(asset+' downpipe collar',(w/2,side*d/2,z),(.15,.16,.045),zinc)
  beam(asset+' downpipe outlet',(w/2,side*d/2,.23),(w/2,side*(d/2+.28),.13),.053,zinc)
 if asset=='hangar':
  # Open sliding leaves stay in their original positions. Add runners,
  # weather seals and the guide channel without narrowing the opening.
  for x in [-w*.39,w*.39]:
   for dx in [-w*.085,w*.085]:
    box('Hangar roller carriage',(x+dx,-d/2-.34,h-.54),(.24,.18,.15),zinc,.015)
    beam('Hangar hanger strap',(x+dx,-d/2-.25,h-.7),(x+dx,-d/2-.25,h-.4),.025,zinc)
   for offset in [-w*.11,w*.11]:
    box('Hangar vertical seal',(x+offset,-d/2-.225,(h-.6)/2),(.035,.045,h-.64),rubber)
  box('Hangar threshold guide',(0,-d/2-.22,.05),(w-.4,.19,.055),zinc)
  for x in [-w/2+.6,w/2-.6]:
   box('Hangar end stop',(x,-d/2-.34,h-.57),(.1,.24,.19),rubber,.015)
  # A modest service ventilation grille on the rear facade.
  box('Hangar service vent recess',(-w/2+1.25,d/2+.14,2.2),(.8,.055,.6),dark)
  for z in [1.96+i*.085 for i in range(7)]:
   slat=box('Hangar vent louvre',(-w/2+1.25,d/2+.19,z),(.85,.07,.035),zinc);slat.rotation_euler.x=.3
 else:
  # The existing terrace needs credible supports and two shallow access steps.
  front=-d/2-3.8
  box('Clubhouse lower access step',(0,front-.55,.085),(2.1,.65,.17),concrete,.015)
  box('Clubhouse upper access step',(0,front-.24,.225),(2.1,.42,.15),concrete,.015)
  for x in [-w/2+.35,-w*.25,0,w*.25,w/2-.35]:
   box('Terrace support pier',(x,-d/2-2,.105),(.25,.3,.21),concrete)
  # Low side rails leave the centre entrance and apron-facing terrace open.
  for side in [-1,1]:
   x=side*(w/2-.15)
   for y in [-d/2-.35,front+.2]:box('Terrace end post',(x,y,.78),(.09,.09,.9),timber,.008)
   box('Terrace end handrail',(x,-d/2-1.9,1.22),(.11,3.35,.08),timber,.008)
   box('Terrace end lower rail',(x,-d/2-1.9,.65),(.07,3.35,.07),timber)
  box('Clubhouse entrance threshold',(0,-d/2-.25,.38),(1.15,.36,.05),zinc)
  for x in [-.44,.44]:box('Clubhouse door frame',(x,-d/2-.26,1.25),(.055,.055,1.72),paint)
 # One mesh per building, material batching preserved.
 objects=set(scene.objects)-before
 meshes=[o for o in objects if o.type=='MESH']
 bpy.ops.object.select_all(action='DESELECT')
 for o in meshes:o.select_set(True)
 bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join();joined=bpy.context.object
 joined.name='Bjorli '+asset+' · facilities refinement'
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 bpy.ops.export_scene.gltf(filepath=ROOT+'/public/models/bjorli/'+asset+'.glb',use_selection=True,use_active_scene=True,export_apply=True)
 results.append((asset,len(joined.data.vertices),sum(len(p.vertices)-2 for p in joined.data.polygons),len(joined.data.materials)))

for obj in scene.objects:
 if obj.type=='MESH' and 'clubhouse' in obj.name:obj.location.x=40
# Save a separate source copy, retaining the user's current Blender file.
bpy.ops.wm.save_as_mainfile(filepath=ROOT+'/assets/source/bjorli/bjorli-facilities-refined.blend',copy=True)
bpy.context.window.scene=previous_scene
print('Refined building meshes (asset, vertices, triangles, material slots):',results)
