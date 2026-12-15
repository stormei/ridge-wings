"""Photo pass 4, reproducible from the saved pass-3 GLBs.
References: club SA907297 packing hall, SA907302 apron training photo and
2021 club briefing aerial. No reference photograph is used as a texture.
"""
import bpy, math
from mathutils import Vector
ROOT='/Users/eivindstormyr/Documents/ChatGPT/flightsim'
previous=bpy.context.window.scene
scene=bpy.data.scenes.new('Bjorli photo pass 4 · people removed')
bpy.context.window.scene=scene

def mat(name,color,rough=.9):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1)
 p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough
 return m
def box(name,xyz,size,material):
 bpy.ops.mesh.primitive_cube_add(size=1,location=xyz);o=bpy.context.object;o.name=name;o.dimensions=size
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(material);return o
def beam(name,a,b,r,material):
 a,b=Vector(a),Vector(b);d=b-a
 bpy.ops.mesh.primitive_cylinder_add(vertices=8,radius=r,depth=d.length,location=(a+b)/2)
 o=bpy.context.object;o.name=name;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();o.data.materials.append(material);return o
def material_named(objects,prefix):
 return next(m for o in objects if o.type=='MESH' for m in o.data.materials if m and m.name.startswith(prefix))
def join_export(objects,asset):
 meshes=[o for o in objects if o.type=='MESH'];bpy.ops.object.select_all(action='DESELECT')
 for o in meshes:o.select_set(True)
 bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join();o=bpy.context.object
 o.name='Bjorli '+asset+' · photo pass 4';bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 unique=[];remap=[]
 for material in o.data.materials:
  if material not in unique:unique.append(material)
  remap.append(unique.index(material))
 indices=[remap[polygon.material_index] for polygon in o.data.polygons]
 o.data.materials.clear()
 for material in unique:o.data.materials.append(material)
 for polygon,index in zip(o.data.polygons,indices):polygon.material_index=index
 bpy.ops.export_scene.gltf(filepath=ROOT+'/public/models/bjorli/'+asset+'.glb',use_selection=True,use_active_scene=True,export_apply=True)
 return o

for asset in ['hangar','clubhouse','community']:
 before=set(scene.objects)
 bpy.ops.import_scene.gltf(filepath=ROOT+'/assets/source/bjorli/photo-pass4-base/'+asset+'.glb')
 imported=set(scene.objects)-before;bpy.context.view_layer.update()
 for o in imported:
  world=o.matrix_world.copy();o.parent=None;o.matrix_world=world
 if asset!='community':
  aliases={'Bjorli folded zinc detail':'Galvanized hardware','Bjorli aged trim detail':'Warm painted trim','Bjorli door seals':'Hangar interior','Bjorli ventilation recess':'Hangar interior','Bjorli step aggregate':'Concrete foundation','Bjorli terrace joinery':'Oiled terrace timber'}
  for o in imported:
   if o.type!='MESH':continue
   for i,m in enumerate(o.data.materials):
    for prefix,target in aliases.items():
     if m and m.name.startswith(prefix):o.data.materials[i]=material_named(imported,target);break
  steel=material_named(imported,'Galvanized hardware')
  p=next(n for n in steel.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(.22,.25,.25,1);p.inputs['Roughness'].default_value=.72;p.inputs['Metallic'].default_value=.35
  glass=material_named(imported,'Blue grey glazing');p=next(n for n in glass.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(.085,.115,.12,1);p.inputs['Roughness'].default_value=.24;p.inputs['Metallic'].default_value=.12
 if asset=='hangar':
  cream=material_named(imported,'Hangar cream insulated lining');dark=material_named(imported,'Hangar interior');steel=material_named(imported,'Galvanized hardware')
  # Original typesetting matching the words visible in SA907297, no logo copied.
  box('Packing hall banner backing',(1.8,7.255,3.45),(8.6,.025,.78),cream)
  bpy.ops.object.text_add(location=(1.8,7.23,3.34),rotation=(math.pi/2,0,0))
  text=bpy.context.object;text.name='LESJA FALLSKJERMKLUBB interior banner';text.data.body='LESJA FALLSKJERMKLUBB';text.data.align_x='CENTER';text.data.size=.39;text.data.extrude=0;text.data.materials.append(dark);bpy.ops.object.convert(target='MESH')
  p=next(n for n in cream.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(.78,.76,.68,1);p.inputs['Emission Color'].default_value=(.08,.072,.054,1);p.inputs['Emission Strength'].default_value=1
  # Photo-visible small noticeboard and stove/flue beside the packing area.
  box('Packing hall noticeboard frame',(9.9,7.24,2.9),(1.15,.05,.8),dark)
  box('Packing hall noticeboard paper',(9.9,7.20,2.9),(1.04,.018,.69),cream)
  box('Packing hall stove body',(-7.15,5.8,.74),(.58,.48,.9),dark)
  beam('Packing hall stove flue',(-7.15,5.8,1.19),(-7.15,5.8,3.3),.105,steel)
  beam('Packing hall flue elbow',(-7.15,5.8,3.3),(-7.15,6.5,3.65),.105,steel)
  # The real mat has fine ribbing/checking, rather than a flat red slab.
  packing=material_named(imported,'Red wall-to-wall parachute packing mat')
  image=bpy.data.images.new('Original woven packing mat · photo pass 4',width=256,height=256)
  pixels=[]
  for y in range(256):
   for x in range(256):
    rib=1 if (x+y)%5==0 else 0;grain=(((x*17+y*31)%29)/29-.5)*.025
    pixels.extend((.47-rib*.025+grain,.175-rib*.012+grain,.165-rib*.012+grain,1))
  image.pixels=pixels;image.pack()
  nodes=packing.node_tree.nodes;principled=next(n for n in nodes if n.type=='BSDF_PRINCIPLED');tex=nodes.new('ShaderNodeTexImage');tex.image=image;packing.node_tree.links.new(tex.outputs['Color'],principled.inputs['Base Color']);principled.inputs['Roughness'].default_value=.98;principled.inputs['Emission Color'].default_value=(.025,.007,.005,1);principled.inputs['Emission Strength'].default_value=1
 elif asset=='community':
  steel=material_named(imported,'Galvanized hardware');rubber=material_named(imported,'Tire rubber');red=material_named(imported,'Safety orange')
  plywood=mat('Training platform worn plywood',(.52,.34,.17));green=mat('Training creeper muted green',(.10,.24,.12))
  # Two plywood sheets and wheeled training boards visible in SA907302.
  # Positions are interpreted; keep them clear of parked gliders and lettering.
  for x in [-28.3,-25.7]:box('Training plywood sheet',(x,-23,.235),(2.58,3,.035),plywood)
  for i in range(4):
   x=-29+i*1.4;y=-26.3
   box('Skydiving training creeper',(x,y,.35),(1.05,.40,.055),green if i%2 else red)
   for dx in [-.36,.36]:
    for dy in [-.18,.18]:beam('Training creeper wheel',(x+dx,y+dy-.025,.295),(x+dx,y+dy+.025,.295),.055,rubber)
   beam('Training creeper axle',(x-.36,y,.30),(x+.36,y,.30),.018,steel)
 objects=set(scene.objects)-before
 if asset=='hangar':
  # Break rigid repeated hanging-bag shapes without extra vertices.
  for obj in imported:
   if obj.type!='MESH':continue
   for vertex in obj.data.vertices:
    x,y,z=vertex.co
    if -6.95<x<9 and 6.40<y<6.88 and .78<z<1.92:
     index=round((x+6.6)/.9);centre=-6.6+index*.9
     vertex.co.x=centre+(x-centre)*(.91+(index%4)*.045)+(1.75-z)*((index%5)-2)*.025
     vertex.co.z=1.75+(z-1.75)*(.91+(index%4)*.045)
 result=join_export(objects,asset)
 print(asset,'triangles',sum(len(p.vertices)-2 for p in result.data.polygons),'material slots',len(result.data.materials))
 if asset=='clubhouse':result.location.x=40

bpy.ops.wm.save_as_mainfile(filepath=ROOT+'/assets/source/bjorli/bjorli-photo-pass4.blend',copy=True)
bpy.context.window.scene=previous
print('Restored scene:',previous.name)
