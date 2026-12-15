import bpy, bmesh, math
from mathutils import Vector, Matrix
ROOT='/Users/eivindstormyr/Documents/ChatGPT/flightsim'
for variant in range(3):
 s=bpy.data.scenes.new('Bjorli club member pose '+str(variant));bpy.context.window.scene=s
 bpy.ops.import_scene.fbx(filepath=ROOT+'/assets/source/makehuman-ask21-pilot/pilot-base.fbx')
 imported=list(s.objects);arm=next(o for o in imported if o.type=='ARMATURE')
 root=bpy.data.objects.new('Human metre scale',None);s.collection.objects.link(root)
 for o in imported:
  if o.parent is None:o.parent=root
 root.scale=(.102,.102,.102);bpy.context.view_layer.update()
 targets=[('wrist.L',(-.24,-.035,.96)),('wrist.R',(.25,-.03,.95))]
 if variant==1:targets=[('wrist.L',(-.23,-.11,1.1)),('wrist.R',(.4,-.25,1.32))]
 if variant==2:targets=[('wrist.L',(-.17,-.25,1.14)),('wrist.R',(.16,-.28,1.14))]
 for bone,p in targets:
  obj=bpy.data.objects.new('Pose target '+bone,None);s.collection.objects.link(obj);obj.location=p
  c=arm.pose.bones[bone].constraints.new('IK');c.target=obj;c.chain_count=5;c.use_tail=True
 arm.pose.bones['head'].rotation_mode='XYZ';arm.pose.bones['head'].rotation_euler.y=[-.08,.17,-.12][variant]
 bpy.context.view_layer.update();dep=bpy.context.evaluated_depsgraph_get();frozen=[]
 for o in imported:
  if o.type!='MESH':continue
  mesh=bpy.data.meshes.new_from_object(o.evaluated_get(dep));mesh.transform(o.matrix_world)
  if o.name.startswith('pilotMesh'):
   hidden=set()
   for v in o.data.vertices:
    if not v.groups:continue
    group=v.groups[0]
    for candidate in v.groups:
     if candidate.weight>group.weight:group=candidate
    name=o.vertex_groups[group.group].name
    if name.startswith(('spine','pelvis','upperleg','lowerleg','foot','toe','root','breast')):hidden.add(v.index)
   bm=bmesh.new();bm.from_mesh(mesh);bm.faces.ensure_lookup_table()
   bmesh.ops.delete(bm,geom=[f for f in bm.faces if all(v.index in hidden for v in f.verts)],context='FACES');bm.to_mesh(mesh);bm.free()
  texture='middleage_lightskinned_male_diffuse.png' if o.name.startswith('pilotMesh') else 'male_worksuit01_diffuse.png' if 'worksuit' in o.name else 'shoes03_diffuse.png' if 'shoes' in o.name else 'short02_diffuse.png' if 'short02' in o.name else 'brown_eye.png'
  mat=bpy.data.materials.new('Bjorli textured '+o.name);mat.use_nodes=True
  shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');shader.inputs['Roughness'].default_value=.82
  tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(ROOT+'/assets/source/makehuman-ask21-pilot/textures/'+texture,check_existing=True);mat.node_tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
  mesh.materials.clear();mesh.materials.append(mat)
  for f in mesh.polygons:f.material_index=0
  obj=bpy.data.objects.new('Club member '+o.name,mesh);s.collection.objects.link(obj);frozen.append(obj)
  for f in mesh.polygons:f.use_smooth=True
 # Keep clothing detail and skin textures from the existing CC0 source.
 mats={m for o in frozen for m in o.data.materials if m}
 for m in mats:
  if not m.use_nodes:continue
  p=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
  if p:p.inputs['Roughness'].default_value=.82
  for n in m.node_tree.nodes:
   if n.type=='TEX_IMAGE' and n.image:
    image=n.image
    if max(image.size)>1024:
     factor=1024/max(image.size);image.scale(round(image.size[0]*factor),round(image.size[1]*factor))
 for o in list(s.objects):
  if o not in frozen:bpy.data.objects.remove(o,do_unlink=True)
 vertices=[v.co for o in frozen for v in o.data.vertices];minimum=min(v.z for v in vertices);maximum=max(v.z for v in vertices);factor=1.78/(maximum-minimum)
 transform=Matrix.Scale(factor,4)@Matrix.Translation((0,0,-minimum))
 for o in frozen:o.data.transform(transform);o.select_set(True)
 bpy.context.view_layer.objects.active=frozen[0]
 bpy.ops.export_scene.gltf(export_image_format='JPEG' if 'JPEG' in [i.identifier for i in bpy.ops.export_scene.gltf.get_rna_type().properties['export_image_format'].enum_items] else 'AUTO',filepath=ROOT+'/public/models/bjorli/club-member-'+str(variant)+'.glb',use_selection=True,use_active_scene=True,export_apply=True)
 print('Club member variant',variant,'faces',sum(len(o.data.polygons) for o in frozen))
