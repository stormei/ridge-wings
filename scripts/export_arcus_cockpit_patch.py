import bpy
s=bpy.data.scenes.get('RidgeWing cockpit refinement')
bpy.context.window.scene=s
targets=[o for o in s.objects if o.type=='MESH' and (o.get('arcus_refined_geometry') or o.get('arcus_contact_receiver'))]
placeholders={}
for o in s.objects:o.select_set(o in targets)
for o in targets:
 o['arcus_patch_node']=o.get('simulator_node_name',o.name)
 originals=list(o.get('arcus_patch_materials',[m.name for m in o.data.materials]))
 for i,name in enumerate(originals):
  if name not in placeholders:
   m=bpy.data.materials.new('ARCUS_PATCH | '+name);m.use_nodes=True
   p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
   p.inputs['Base Color'].default_value=(.5,.5,.5,1)
   placeholders[name]=m
  o.data.materials[i]=placeholders[name]
 o.data.uv_layers.active_index=0;o.data.uv_layers[0].active_render=True
bpy.context.view_layer.objects.active=targets[0]
formats=[i.identifier for i in bpy.ops.export_scene.gltf.get_rna_type().properties['export_format'].enum_items]
modes=[i.identifier for i in bpy.ops.export_scene.gltf.get_rna_type().properties['export_materials'].enum_items]
# Blender's dynamic export_format enum is empty through RNA in 5.2. The
# successfully validated GLB option is explicit here for reproducible exports.
bpy.ops.export_scene.gltf(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/public/models/arcus-s/cockpit-refinement-v1.glb',export_format='GLB',use_selection=True,use_active_scene=True,export_extras=True,export_materials=next(i for i in modes if i=='EXPORT'),export_animations=False,export_cameras=False,export_lights=False,export_texcoords=True,export_normals=True)
print('Exported',len(targets),'objects; aircraft equivalent triangles',s.get('arcus_refined_triangles'))

