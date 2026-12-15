import bpy, math
from mathutils import Vector
OUT='/Users/eivindstormyr/Documents/ChatGPT/flightsim'
scene=bpy.data.scenes.new('Bjorli airfield · original scenery')
bpy.context.window.scene=scene

def mat(name,c,rough=.7,metal=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True
 p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 return m
red=mat('Weathered pale grey timber',(.48,.49,.43));trim=mat('Warm painted trim',(.8,.79,.72));roof=mat('Standing seam graphite zinc',(.075,.09,.10),.68,.38);wood=mat('Oiled terrace timber',(.24,.15,.08));glass=mat('Blue grey glazing',(.055,.13,.18),.16,.4);steel=mat('Galvanized hardware',(.43,.47,.48),.35,.75);rubber=mat('Tire rubber',(.018,.022,.024));white=mat('Gelcoat ivory',(.84,.85,.80),.32);dark=mat('Hangar interior',(.065,.07,.065));orange=mat('Safety orange',(.85,.17,.025));concrete=mat('Concrete foundation',(.32,.33,.30))

def box(name,loc,size,material,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(material)
 if bevel:
  m=o.modifiers.new('Soft manufactured edges','BEVEL');m.width=bevel;m.segments=2
  bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=m.name)
 return o

def beam(name,a,b,r,material):
 a,b=Vector(a),Vector(b);v=b-a;bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=r,depth=v.length,location=(a+b)/2);o=bpy.context.object;o.name=name;o.rotation_euler=v.to_track_quat('Z','Y').to_euler();o.data.materials.append(material);return o

def building(name,w,d,h,rise,club=False):
 before=set(scene.objects)
 box(name+' foundation',(0,0,.12),(w+.4,d+.4,.24),concrete)
 box(name+' rear',(0,d/2,h/2),(w,.18,h),red)
 for x in [-w/2,w/2]:box(name+' side',(x,0,h/2),(.18,d,h),red)
 if club:box(name+' front',(0,-d/2,h/2),(w,.18,h),red)
 else:
  box('Hangar door header',(0,-d/2,h-.3),(w,.22,.6),red)
  for x in [-w*.39,w*.39]:box('Sliding door leaf',(x,-d/2-.15,(h-.6)/2),(w*.22,.12,h-.6),roof)
  box('Hangar concrete floor',(0,0,.06),(w,d,.12),concrete)
 for x in [-w/2,w/2]:
  mesh=bpy.data.meshes.new(name+' gable mesh');mesh.from_pydata([(x,-d/2,h),(x,d/2,h),(x,0,h+rise)],[],[(0,1,2),(2,1,0)]);mesh.materials.append(red)
  obj=bpy.data.objects.new(name+' gable',mesh);scene.collection.objects.link(obj)
 for side in [-1,1]:
  o=box(name+' roof',(0,side*d/4,h+rise/2),(w+.8,math.hypot(d/2,rise)+.6,.12),roof);o.rotation_euler.x=-side*math.atan2(rise,d/2)
  for x in range(int(-w/2),int(w/2)+1):beam('Roof seam',(x,side*.02,h+rise+.09),(x,side*(d/2+.2),h-.02),.018,steel)
 for y in [-d/2,d/2]:
  for x in [-w/2,w/2]:box('Corner flashing',(x,y,h/2),(.16,.22,h),trim)
  beam('Rain gutter',(-w/2-.3,y,h),(w/2+.3,y,h),.075,steel)
  beam('Downpipe',(w/2,y,h),(w/2,y,.15),.045,steel)
 for x in [i*.21-w/2 for i in range(int(w/.21))]:
  if club:box('Painted front battens',(x,-d/2-.11,h/2),(.035,.035,h),red)
 if club:
  for x in [-w*.34,-w*.13,w*.13,w*.34]:
   box('Window surround',(x,-d/2-.15,h*.58),(1.45,.12,1.5),trim,.025)
   box('Window glass',(x,-d/2-.23,h*.58),(1.22,.025,1.25),glass)
   box('Window mullion',(x,-d/2-.25,h*.58),(.045,.04,1.28),trim)
  box('Entrance door',(0,-d/2-.17,1.1),(1,.12,2.2),trim,.02)
  box('Deck',(0,-d/2-2,.23),(w,3.8,.25),wood)
  for x in range(int(-w/2),int(w/2)+1):box('Deck plank joint',(x,-d/2-2,.36),(.016,3.8,.012),dark)
 else:
  for y in [-d*.35,0,d*.35]:
   for x in [-w/2+.3,w/2-.3]:beam('Steel portal column',(x,y,0),(x,y,h),.10,steel)
   beam('Portal tie',(-w/2,y,h),(w/2,y,h),.09,steel)
 # Details supported by the club's real hangar photograph SA907297.
 if not club:
  cream=mat('Hangar cream insulated lining',(.72,.72,.65),.9)
  packing=mat('Red wall-to-wall parachute packing mat',(.38,.085,.075),.97)
  light=mat('Warm fluorescent diffuser',(.9,.88,.73),.55)
  node=next(n for n in light.node_tree.nodes if n.type=='BSDF_PRINCIPLED');node.inputs['Emission Color'].default_value=(1,.92,.72,1);node.inputs['Emission Strength'].default_value=.65
  box('Red parachute packing mat',(2.4,0,.27),(w-5.6,d-.5,.025),packing)
  box('Insulated rear lining',(2.3,d/2-.12,h/2),(w-5.2,.04,h-.2),cream)
  box('Corrugated insulated ceiling',(0,0,h-.12),(w-.3,d-.3,.055),cream)
  for x in [i*.28-w/2+.3 for i in range(int((w-.6)/.28))]:box('Ceiling corrugation',(x,0,h-.17),(.035,d-.4,.035),trim)
  for x in [-w*.3,0,w*.3]:
   for y in [-d*.25,d*.25]:box('Long ceiling light',(x,y,h-.24),(1.8,.12,.07),light,.025)
  # Enclosed manifest/briefing end; room placement is interpreted from the club description.
  box('Manifest end partition',(-w/2+4.5,0,2.15),(.12,d-.3,4.3),cream)
  box('Manifest counter',(-w/2+2.2,-d/2+.7,1.02),(4,.8,.12),wood,.02)
  for x in [-w/2+1.2,-w/2+3.2]:
   box('Upper room window frame',(x,-d/2-.15,3.6),(1.1,.15,1),trim,.02)
   box('Upper room window glass',(x,-d/2-.24,3.6),(.94,.025,.83),glass)
  for x in [-6,-3,0,3,6,9]:
   beam('Rig rack upright',(x,d/2-.5,.3),(x,d/2-.5,2.3),.035,steel)
  beam('Rig hanging rail',(-7,d/2-.5,2.1),(10,d/2-.5,2.1),.035,steel)
  rig_colors=[mat('Parachute rig red',(.42,.045,.025)),mat('Parachute rig blue',(.035,.1,.24)),mat('Parachute rig gold',(.55,.37,.045))]
  for i in range(18):
   x=-6.6+i*.9
   box('Parachute container main',(x,d/2-.66,1.34),(.4,.26,.68),dark,.09)
   box('Parachute container flap',(x,d/2-.81,1.36),(.29,.055,.37),rig_colors[i%3],.055)
   beam('Reserve handle',(x+.1,d/2-.86,1.55),(x+.17,d/2-.86,1.65),.02,orange)
   for side in [-1,1]:beam('Rig harness strap',(x+side*.13,d/2-.88,.9),(x+side*.17,d/2-.88,1.72),.022,dark)
  for x in [1,4,7]:
   box('Briefing chair seat',(x,-1,.46),(.52,.52,.1),dark,.04);box('Briefing chair back',(x,-.75,.85),(.52,.1,.6),dark,.04)
   for dx in [-.2,.2]:beam('Chair frame',(x+dx,-1.2,.05),(x+dx,-.8,.5),.025,steel)
 if club:
  box('Chimney',(-w*.2,d*.15,h+rise+.3),(.32,.32,1.4),roof,.035)
  for x in [-w*.34,-w*.13,w*.13,w*.34]:
   box('Window sill drip edge',(x,-d/2-.26,h*.58-.79),(1.55,.27,.055),trim)
   box('Recessed window upper frame',(x,-d/2-.26,h*.58+.77),(1.5,.12,.07),trim)
 # Narrow cladding ribs, door hardware and lamps read correctly at walking distance.
 for y in [i*.23-d/2 for i in range(int(d/.23))]:
  for x in [-w/2-.105,w/2+.105]:box('Siding batten',(x,y,h/2),(.035,.045,h-.12),red)
 for x in [i*.23-w/2 for i in range(int(w/.23))]:box('Rear siding batten',(x,d/2+.105,h/2),(.045,.035,h-.12),red)
 for x in [-w/2+.5,w/2-.5]:
  box('Exterior lamp housing',(x,-d/2-.25,h-.5),(.27,.18,.15),roof,.02)
  box('Lamp lens',(x,-d/2-.35,h-.53),(.2,.025,.065),trim)
 if club:
  for x in [-w*.34,-w*.13,w*.13,w*.34]:
   box('Rear window frame',(x,d/2+.16,h*.58),(1.45,.12,1.5),trim,.02)
   box('Rear window pane',(x,d/2+.23,h*.58),(1.22,.025,1.25),glass)
   box('Rear window crossbar',(x,d/2+.25,h*.58),(.045,.04,1.28),trim)
  box('Door handle',(.36,-d/2-.26,1.08),(.04,.04,.19),steel,.01)
 else:
  for x in [-w*.44,w*.44]:
   box('Sliding door pull',(x,-d/2-.25,1.35),(.05,.07,.45),steel,.01)
  box('Door rail',(0,-d/2-.3,h-.57),(w,.12,.12),steel)
  for x in [-w*.3,0,w*.3]:
   box('Interior packing bench',(x,d*.28,.85),(3,1,.12),wood,.02)
   for dx in [-1.1,1.1]:box('Bench leg',(x+dx,d*.28,.42),(.1,.8,.8),steel)
 if not club:
  bpy.ops.object.text_add(location=(0,-d/2-.28,h-.42),rotation=(math.pi/2,0,0))
  label=bpy.context.object;label.name='Original Bjorli hangar lettering';label.data.body='BJORLI  ENLB';label.data.align_x='CENTER';label.data.size=.35;label.data.extrude=.003;label.data.materials.append(trim)
  bpy.ops.object.convert(target='MESH')
 # Bake components into one object by material to keep draw calls bounded.
 objs=list(set(scene.objects)-before)
 for o in scene.objects:o.select_set(False)
 for o in objs:o.select_set(True)
 bpy.context.view_layer.objects.active=next(obj for obj in objs if 'foundation' in obj.name);bpy.ops.object.join();o=bpy.context.object;o.name=name
 o.data.transform(o.matrix_world);o.matrix_world.identity()
 return o

hangar=building('Bjorli hangar · interpreted',27.7,14.8,4.6,3.8);hangar.location=(0,0,0)
club=building('Bjorli clubhouse · interpreted',24.4,9.5,3.2,2.1,True);club.location=(40,0,0)
# Equipment modeled independently, reusable in the simulator.
for i in range(3):
 x=16+i*4;y=-19
 box('Sailplane trailer shell',(x,y,1.0),(1.65,9.2,1.35),white,.22)
 box('Trailer chassis',(x,y,.4),(1.4,8.8,.13),steel)
 for side in [-1,1]:
  o=beam('Trailer wheel',(x+side*.86,y+.6,.42),(x+side*1.03,y+.6,.42),.33,rubber)
 beam('Trailer drawbar',(x,y-4.6,.43),(x,y-6.2,.43),.07,steel)
 box('Trailer rear reflector',(x,y+4.62,.8),(1.1,.035,.1),orange)
for x in [-34,-29,-24]:
 y=-32
 box('Picnic tabletop',(x,y,.78),(2,.8,.09),wood,.025)
 for side in [-1,1]:
  box('Picnic bench',(x,y+side*.65,.43),(2,.28,.08),wood,.02)
  for dx in [-.65,.65]:beam('Table trestle',(x+dx,y+side*.7,.08),(x+dx,y,.75),.045,steel)
for x in [2,5]:
 box('Wing rigging dolly',(x,-14,.35),(.75,1.1,.12),steel)
 for dx in [-.4,.4]:beam('Dolly wheel',(x+dx,-14,.2),(x+dx,-13.85,.2),.18,rubber)
 beam('Padded wing cradle',(x,-14,.4),(x,-14,1.1),.09,orange)
# Export groups separately using Blender's glTF exporter.
for obj in scene.objects:obj.select_set(False)
for name,objects in [('hangar',[hangar]),('clubhouse',[club]),('community',[o for o in scene.objects if o not in [hangar,club]])]:
 for o in scene.objects:o.select_set(o in objects)
 bpy.context.view_layer.objects.active=objects[0]
 # Clubhouse uses local origin in its standalone asset.
 old=club.location.copy()
 if name=='clubhouse':club.location=(0,0,0)
 bpy.ops.export_scene.gltf(filepath=OUT+'/public/models/bjorli/'+name+'.glb',use_selection=True,use_active_scene=True,export_apply=True)
 club.location=old
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/assets/source/bjorli/bjorli-airfield.blend',copy=True)
print('Bjorli assets exported',len(scene.objects))
