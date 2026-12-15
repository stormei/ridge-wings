"""Build a genuinely skinned AS33 pilot from the CC0 MakeHuman source.
Run in Blender background mode. No spatial/UV-based runtime mesh warping.
"""
import bpy,math,json,importlib.util
from pathlib import Path
from mathutils import Vector,Quaternion,Matrix
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'assets/source/makehuman-ask21-pilot/pilot-base.fbx'
OUT=ROOT/'public/models/sailplane/as33-rigged-pilot.glb'
BLEND=ROOT/'aircraft/as33-me/authoring/as33-pilot-seated.blend'
REPORT=ROOT/'reports/as33-rigged-pilot.json'
spec=importlib.util.spec_from_file_location('donor',ROOT/'scripts/build_ask21_pilot.py');donor=importlib.util.module_from_spec(spec);spec.loader.exec_module(donor)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(SOURCE))
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE');parts=[o for o in bpy.context.scene.objects if o.type=='MESH']
root=bpy.data.objects.new('AS33_PILOT_METRE_FRAME',None);bpy.context.scene.collection.objects.link(root)
for o in list(bpy.context.scene.objects):
 if o!=root and o.parent is None:o.parent=root
wrist_rest={};foot_rest={}
for side in ['L','R']:
 b=rig.pose.bones['wrist.'+side];d=(b.tail-b.head).normalized();n=(rig.pose.bones['finger2-1.'+side].head-rig.pose.bones['finger5-1.'+side].head).cross(d).normalized()
 if n.y>0:n.negate()
 n=(n-d*n.dot(d)).normalized();x=d.cross(n).normalized();frame=Matrix((x,d,n)).transposed()
 wrist_rest[side]=(frame,b.matrix.to_quaternion(),n.copy())
 b=rig.pose.bones['foot.'+side];d=b.tail-b.head;d.z=0;d.normalize();n=Vector((0,0,-1));frame=Matrix((d.cross(n),d,n)).transposed();foot_rest[side]=(frame,b.matrix.to_quaternion())
root.scale=(.1,)*3;root.rotation_euler=(math.radians(-55),0,0)
bpy.context.view_layer.update()
def joint(name,tail=False):
 b=rig.pose.bones[name];return rig.matrix_world@(b.tail if tail else b.head)
root.location+=Vector((0,1.28,.36))-joint('spine05');bpy.context.view_layer.update()
# Share the lift of the head across the cervical chain instead of kinking it.
for name,degrees in [('neck01',18),('neck02',12),('neck03',10),('head',15)]:
 b=rig.pose.bones[name];axis=(rig.matrix_world.to_3x3()@b.matrix.to_3x3()).inverted()@Vector((1,0,0))
 b.rotation_mode='QUATERNION';b.rotation_quaternion=Quaternion(axis.normalized(),math.radians(degrees));bpy.context.view_layer.update()
# Fingers are posed against the actual grip cylinders after wrist placement.
for bone in rig.pose.bones:
 if bone.name.startswith('finger'):bone.rotation_mode='QUATERNION';bone.rotation_quaternion=Quaternion()
bpy.context.view_layer.update()
targets=[]
def set_world_rotation(name,q):
 b=rig.pose.bones[name];world=rig.matrix_world@b.matrix;loc,old,scale=world.decompose();b.matrix=rig.matrix_world.inverted()@Matrix.LocRotScale(loc,q,scale);bpy.context.view_layer.update()
def rotate_chain(name,from_direction,to_direction):
 b=rig.pose.bones[name];q=from_direction.normalized().rotation_difference(to_direction.normalized());world=rig.matrix_world@b.matrix;loc,old,scale=world.decompose();b.matrix=rig.matrix_world.inverted()@Matrix.LocRotScale(loc,q@old,scale);bpy.context.view_layer.update()
def ik(name,target,pole,joint_name,chain=4,foot=False):
 side=name.split('.')[-1]
 if foot:
  direction=Vector((0,-.2182296,.9758974)).normalized();normal=Vector((0,-.9758974,-.2182296)).normalized();frame=Matrix((direction.cross(normal),direction,normal)).transposed();source,rest=foot_rest[side];q=frame.to_quaternion()@source.to_quaternion().inverted()@rest;upper='upperleg01.'+side;lower='lowerleg01.'+side
 else:
  d=Vector((0,-1,0));n=Vector((1 if side=='R' else -1,0,0));frame=Matrix((d.cross(n),d,n)).transposed();source,rest,_=wrist_rest[side];q=frame.to_quaternion()@source.to_quaternion().inverted()@rest;upper='upperarm01.'+side;lower='lowerarm01.'+side
 # Explicit two-bone solution: the knee/elbow is selected by its anatomical
 # pole, so the solver cannot flip to a crossed or backwards limb branch.
 head=joint(upper);middle=joint(lower);end=joint(name);tail=joint(name,True)
 target_joint=Vector(target)-(q@Vector((0,(tail-end).length,0)))
 a=(middle-head).length;b=(end-middle).length;direction=target_joint-head;length=direction.length;direction.normalize()
 along=(a*a-b*b+length*length)/(2*length);bend=Vector(pole)-head;bend-=direction*bend.dot(direction);bend.normalize();middle_goal=head+direction*along+bend*math.sqrt(max(0,a*a-along*along))
 rotate_chain(upper,joint(lower)-joint(upper),middle_goal-joint(upper))
 rotate_chain(lower,joint(name)-joint(lower),target_joint-joint(lower))
 set_world_rotation(name,q)
 return None
ik('wrist.R',(-.015,1.2535,.585),(-.22,1.42,.43),'lowerarm01.R')
ik('wrist.L',(.222,1.159,.52),(.24,1.40,.42),'lowerarm01.L')
ik('foot.R',(-.09,.515,.51),(-.13,.77,.65),'lowerleg01.R',foot=True)
ik('foot.L',(.09,.515,.51),(.13,.77,.65),'lowerleg01.L',foot=True)
bpy.context.view_layer.update()
# Place each knuckle row beside the grip, then articulate all three phalanges
# around the grip surface. Bone lengths and skin weights remain intact.
for side,center,radius,sign,pole in [
 ('R',Vector((.013,1.2535,.565)),.033,1,Vector((-.22,1.42,.43))),
 ('L',Vector((.222,1.159,.52)),.022,-1,Vector((.24,1.40,.42)))]:
 average=sum((joint(f'finger{f}-1.{side}') for f in range(2,6)),Vector())/4
 wanted=center+Vector((-.048 if side=='R' else .040,-.005,0))
 shifted=joint('wrist.'+side,True)+wanted-average
 ik('wrist.'+side,shifted,pole,'lowerarm01.'+side)
 for finger in [2,3,4,5,1]:
  direction=sign if finger!=1 else -sign
  for section in [1,2,3]:
   name=f'finger{finger}-{section}.{side}';start=joint(name);end=joint(name,True);length=(end-start).length
   delta=Vector((center.x-start.x,center.y-start.y,0));distance=delta.length
   angle=math.atan2(start.y-center.y,start.x-center.x)
   candidates=[]
   if distance>1e-7:
    along=(length*length-radius*radius+distance*distance)/(2*distance)
    height2=length*length-along*along
    if height2>=0 and abs(radius-length)<=distance<=radius+length:
     u=delta/distance;normal=Vector((-u.y,u.x,0));base=start+u*along
     candidates=[base+normal*math.sqrt(height2),base-normal*math.sqrt(height2)]
   if candidates:
    def score(point):
     target_angle=math.atan2(point.y-center.y,point.x-center.x);progress=(direction*(target_angle-angle))%math.tau
     return abs(progress-min(1.2,2*math.asin(min(.99,length/(2*radius)))))
    target=min(candidates,key=score)
   else:
    target=Vector((center.x+radius*math.cos(angle+direction*.8),center.y+radius*math.sin(angle+direction*.8),start.z))
   rotate_chain(name,joint(name,True)-joint(name),target-joint(name))
bpy.context.view_layer.update()
report={'standingHeightM':1.7696973,'metreScale':.1,'joints':{n:list(joint(n,tail)) for n,tail in [('spine05',False),('head',False),('head',True),('wrist.R',True),('wrist.L',True),('lowerleg01.R',False),('lowerleg01.L',False),('foot.R',True),('foot.L',True),('finger2-3.R',True),('finger3-3.R',True),('finger2-3.L',True)]}}
print('POSE_REPORT',json.dumps(report))
# Keep a rigged prototype for direct visual review before publishing the asset.
for im in bpy.data.images:
 if im.source=='FILE' and not Path(bpy.path.abspath(im.filepath)).exists():
  candidate=SOURCE.parent/'textures'/Path(im.filepath).name
  if candidate.exists():im.filepath=str(candidate);im.reload()
for o in parts:
 if o.name=='pilotMesh':
  import bmesh
  keep=[]
  for v in o.data.vertices:
   weights={o.vertex_groups[g.group].name:g.weight for g in v.groups}
   keep.append(sum(w for n,w in weights.items() if n.startswith(('head','neck','spine01','upperarm02','lowerarm','wrist','finger','metacarpal')))>0.05)
  bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table()
  gone=[face for face in bm.faces if not any(keep[v.index] for v in face.verts)]
  bmesh.ops.delete(bm,geom=gone,context='FACES');bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS');bm.to_mesh(o.data);bm.free()
 # Keep the source PBR colour texture directly connected for glTF export.
 for material in o.data.materials:
  if material and material.use_nodes and 'short02' not in o.name:
   shader=material.node_tree.nodes.get('Principled BSDF')
   if shader:
    alpha=shader.inputs.get('Alpha')
    for link in list(alpha.links):material.node_tree.links.remove(link)
    alpha.default_value=1
    shader.inputs['Roughness'].default_value=.82 if 'worksuit' in o.name else .68
    shader.inputs['Metallic'].default_value=0
    if shader.inputs.get('Specular IOR Level'):shader.inputs['Specular IOR Level'].default_value=.25
    if shader.inputs.get('Coat Weight'):shader.inputs['Coat Weight'].default_value=0
    if shader.inputs.get('Transmission Weight'):shader.inputs['Transmission Weight'].default_value=0
dg=bpy.context.evaluated_depsgraph_get()
report['partBounds']={}
for o in parts:
 e=o.evaluated_get(dg);mesh=e.to_mesh();vs=[e.matrix_world@v.co for v in mesh.vertices]
 report['partBounds'][o.name]={'min':[min(v[i] for v in vs) for i in range(3)],'max':[max(v[i] for v in vs) for i in range(3)]};e.to_mesh_clear()
print('PART_BOUNDS',json.dumps(report['partBounds']))
# Aircraft is review context only and never exported with the pilot.
before=set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'aircraft/as33-me/AS33-Me-electric.glb'))
airframe=[o for o in bpy.context.scene.objects if o not in before]
for o in airframe:
 if o.type=='EMPTY' and o.name.startswith('Rudder pedal carriage'):
  o.location.y-=.30
 if o.name=='Seat cushion':o.location.z-=.10
 if o.type=='MESH' and (o.name.startswith('Seat | contoured rear shell') or o.name.startswith('Backrest | insert piping') or o.name.startswith('Seat side bolster seam')):
  inverse=o.matrix_world.inverted()
  for vertex in o.data.vertices:
   point=o.matrix_world@vertex.co;t=max(0,min(1,(point.z-.35)/(.82-.35)));point.z-=.12*t*t*(3-2*t);vertex.co=inverse@point
  o.data.update()
 if o.type=='MESH' and ('acrylic' in o.name.lower() or 'panel' in o.name.lower() or 'wing' in o.name.lower()):o.hide_render=True
scene=bpy.context.scene;scene.world=bpy.data.worlds.new('AS33 Pilot Review');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.3,.35,.4,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.5
for loc,power,size in [((2,-1,4),900,4),((-3,1,2),600,3)]:
 bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object;l.data.energy=power;l.data.shape='DISK';l.data.size=size;donor.point_at(l,Vector((0,1.1,.6)))
bpy.ops.object.camera_add(location=(1.8,-.5,1.6));cam=bpy.context.object;cam.data.lens=65;donor.point_at(cam,Vector((0,1.1,.6)));scene.camera=cam
scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=1280;scene.render.resolution_y=900;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.filepath=str(ROOT/'reports/as33-rigged-pilot-review.png')
BLEND.parent.mkdir(parents=True,exist_ok=True);bpy.ops.wm.save_as_mainfile(filepath=str(BLEND));bpy.ops.render.render(write_still=True)
cam.location=(.75,1.95,1.8);cam.data.lens=55;donor.point_at(cam,Vector((.04,1.15,.52)));scene.render.filepath=str(ROOT/'reports/as33-rigged-pilot-hands.png');bpy.ops.render.render(write_still=True)
REPORT.write_text(json.dumps(report,indent=2))

# Publish a skinned seated rest pose only when explicitly requested by the
# authoring command. The original rig weights, not UV heuristics, drive limbs.
import sys
if '--export' in sys.argv:
 bpy.ops.object.select_all(action='DESELECT')
 for obj in parts:
  bpy.context.view_layer.objects.active=obj;obj.select_set(True)
  for modifier in list(obj.modifiers):
   if modifier.type=='ARMATURE':bpy.ops.object.modifier_apply(modifier=modifier.name)
  obj.select_set(False)
 bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='POSE');bpy.ops.pose.armature_apply(selected=False);bpy.ops.object.mode_set(mode='OBJECT');rig.select_set(False)
 for obj in parts:
  modifier=obj.modifiers.new('AS33 anatomical skin','ARMATURE');modifier.object=rig
  obj.name='AS33_PILOT_'+{'pilotMesh':'SKIN','male_worksuit01Mesh':'CLOTHING','short02Mesh':'HAIR','shoes03Mesh':'SHOES','low-polyMesh':'EYES'}[obj.name]
  obj['as33_pilot_part']=True
 # An unobtrusive four-point harness follows the seated chest surface.
 from mathutils.bvhtree import BVHTree
 cloth=next(o for o in parts if o.name.endswith('CLOTHING'));dg=bpy.context.evaluated_depsgraph_get();e=cloth.evaluated_get(dg);mesh=e.to_mesh();verts=[e.matrix_world@v.co for v in mesh.vertices];polys=[list(p.vertices) for p in mesh.polygons];surface=BVHTree.FromPolygons(verts,polys);e.to_mesh_clear()
 front=Vector((0,-.55,.835)).normalized();pelvis=joint('spine05');buckle=pelvis+front*.14+Vector((0,0,.025))
 webbing=donor.material('AS33 pilot restraint webbing',(.025,.03,.035,1),.9);metal=donor.material('AS33 pilot buckle',(.16,.17,.18,1),.3,.6);aux=[]
 for side in ['L','R']:
  start=joint('clavicle.'+side,True)+front*.02
  points=[]
  for i in range(12):
   p=start.lerp(buckle,i/11);hit=surface.ray_cast(p+front*.4,-front,1.0)[0];points.append((hit+front*.008) if hit is not None else p)
  aux.append(donor.add_strap('AS33_PILOT_HARNESS_'+side,points,.035,webbing))
  hip=pelvis+Vector((.16 if side=='L' else -.16,0,.015));aux.append(donor.add_strap('AS33_PILOT_LAP_'+side,[hip,hip.lerp(buckle,.5)+front*.015,buckle],.04,webbing))
 bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.029,depth=.012,location=buckle,rotation=(math.pi/2,0,0));clip=bpy.context.object;clip.name='AS33_PILOT_BUCKLE';clip.data.materials.append(metal);aux.append(clip)
 eyes=next(o for o in parts if o.name.endswith('EYES'));eye_center=sum((eyes.matrix_world@v.co for v in eyes.data.vertices),Vector())/len(eyes.data.vertices)
 head_center=eye_center+Vector((0,.092,-.012));headgear=[];donor.add_headset(head_center,headgear)
 rotate=Matrix.Translation(head_center)@Matrix.Rotation(math.pi,4,'Z')@Matrix.Translation(-head_center)
 for obj in headgear:
  obj.matrix_world=rotate@obj.matrix_world
  world=obj.matrix_world.copy();obj.parent=rig;obj.parent_type='BONE';obj.parent_bone='head';obj.matrix_world=world
 for obj in aux:
  world=obj.matrix_world.copy();obj.parent=root;obj.matrix_world=world
 for obj in headgear+aux:
  if obj.type=='CURVE':
   bpy.context.view_layer.objects.active=obj;obj.select_set(True);bpy.ops.object.convert(target='MESH');obj.select_set(False)
  if obj.type=='MESH':
   bpy.context.view_layer.objects.active=obj;obj.select_set(True)
   for modifier in list(obj.modifiers):bpy.ops.object.modifier_apply(modifier=modifier.name)
   obj.select_set(False)
 for image in bpy.data.images:
  if image.has_data and image.source=='FILE' and 'makehuman' in bpy.path.abspath(image.filepath):
   if max(image.size)>1024:
    scale=1024/max(image.size);image.scale(round(image.size[0]*scale),round(image.size[1]*scale))
   image.pack()
 root['as33_rigged_pilot']=True;root['standing_height_m']=1.7696973
 bpy.ops.object.select_all(action='DESELECT')
 for obj in [root,rig]+parts+aux+headgear:obj.select_set(True)
 bpy.context.view_layer.objects.active=rig
 bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',use_selection=True,export_apply=False,export_skins=True,export_animations=False,export_yup=True,export_extras=True)
 print('EXPORTED_RIGGED_PILOT',OUT)
