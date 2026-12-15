import bpy, math
from mathutils import Vector
scene=bpy.data.scenes.new('Bjorli ground crew · original');bpy.context.window.scene=scene

def material(name,c):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=.82;return m
skin=material('Warm skin',(.53,.31,.19));jacket=material('Soaring club navy fleece',(.035,.095,.14));trousers=material('Charcoal outdoor trousers',(.065,.073,.07));boot=material('Brown hiking boots',(.09,.065,.042));hi=material('Safety vest reflective tape',(.74,.72,.55));cap=material('Canvas cap',(.52,.23,.06));black=material('Sunglasses',(.008,.012,.014))

def ellipsoid(name,p,size,m):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=p);o=bpy.context.object;o.name=name;o.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
 for f in o.data.polygons:f.use_smooth=True
 return o

def limb(name,a,b,r,m):
 a,b=Vector(a),Vector(b);o=ellipsoid(name,(a+b)/2,(r,r,(b-a).length/2+r*.3),m);o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler();return o
for side in [-1,1]:
 x=side*.115
 ellipsoid('Hiking boot',(x,-.06,.085),(.095,.17,.085),boot)
 limb('Trouser lower leg',(x,0,.18),(x,.015,.54),.075,trousers)
 limb('Trouser thigh',(x,.015,.54),(side*.09,0,.94),.09,trousers)
 ellipsoid('Trouser knee',(x,-.015,.53),(.077,.082,.09),trousers)
ellipsoid('Fleece torso',(0,0,1.16),(.225,.125,.31),jacket)
ellipsoid('Collar',(0,0,1.43),(.115,.105,.045),jacket)
limb('Neck',(0,0,1.4),(0,0,1.52),.065,skin)
ellipsoid('Head',(0,-.01,1.63),(.105,.095,.14),skin)
ellipsoid('Nose',(0,-.105,1.63),(.025,.03,.035),skin)
for side in [-1,1]:
 ellipsoid('Ear',(side*.105,0,1.63),(.018,.027,.04),skin)
 ellipsoid('Sunglass lens',(side*.046,-.1,1.67),(.04,.015,.025),black)
ellipsoid('Cap crown',(0,.005,1.735),(.112,.102,.057),cap)
ellipsoid('Cap brim',(0,-.105,1.724),(.115,.095,.012),cap)
limb('Left sleeve',(-.20,0,1.37),(-.29,-.02,1.13),.07,jacket)
limb('Left forearm',(-.29,-.02,1.13),(-.26,-.12,.99),.06,jacket)
ellipsoid('Left hand',(-.26,-.12,.96),(.042,.035,.065),skin)
limb('Right sleeve',(.20,0,1.37),(.31,-.025,1.17),.07,jacket)
limb('Right forearm',(.31,-.025,1.17),(.33,-.19,1.19),.055,jacket)
ellipsoid('Right hand',(.33,-.20,1.19),(.04,.065,.035),skin)
# Fleece zip, cuffs and radio give the figure readable ground-crew detail.
limb('Zip',(0,-.126,1.0),(0,-.126,1.4),.006,hi)
ellipsoid('Handheld radio',(.33,-.23,1.24),(.027,.025,.065),black)
limb('Radio antenna',(.33,-.23,1.29),(.33,-.23,1.4),.004,black)
for o in scene.objects:o.select_set(True)
bpy.context.view_layer.objects.active=next(iter(scene.objects));bpy.ops.object.join();o=bpy.context.object;o.name='Bjorli soaring ground crew'
scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bpy.ops.export_scene.gltf(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/public/models/bjorli/ground-crew.glb',use_selection=True,use_active_scene=True,export_apply=True)
print('Ground crew exported; height',o.dimensions.z)
