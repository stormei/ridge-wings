import bpy, math
s=bpy.data.scenes.get('RidgeWing cockpit refinement')
bpy.context.window.scene=s
receivers=[o for o in s.objects if o.type=='MESH' and o.get('arcus_contact_receiver')]
for o in s.objects:
 if o.type!='MESH':continue
 name=o.get('simulator_node_name',o.name)
 mats=[m.name.lower() for m in o.data.materials if m]
 glass=any('glass' in n or 'acrylic' in n or 'decal' in n for n in mats)
 moving=any(t in name for t in ['GRIP','STICK','DIAL','NEEDLE','CANOPY','AIRBRAKE_','AILERON','FLAP_','RUDDER','ELEVATOR','PEDAL','GEAR_'])
 # Receivers are fixed mount surfaces; moving handles never cast a fixed bake.
 o.hide_render=glass or moving and o not in receivers
 if 'LIVERY' in name or 'SIGNS' in name or 'LCD' in name:o.hide_render=True
 o.select_set(o in receivers)
image=bpy.data.images.new('Arcus assembled cockpit contact AO',width=1024,height=1024,alpha=False,float_buffer=True)
image.colorspace_settings.name='Non-Color'
for o in receivers:
 o.data.uv_layers.active_index=2;o.data.uv_layers[2].active_render=True
 originals=[m.name for m in o.data.materials]
 o['arcus_patch_materials']=originals
 for i,orig in enumerate(originals):
  mat=bpy.data.materials.new('ARCUS_CONTACT_BAKE_'+str(i)+'_'+o.name)
  mat.use_nodes=True;nodes=mat.node_tree.nodes;nodes.clear()
  out=nodes.new('ShaderNodeOutputMaterial')
  ao=nodes.new('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=.075;ao.samples=32
  emit=nodes.new('ShaderNodeEmission');mat.node_tree.links.new(ao.outputs['AO'],emit.inputs['Color']);mat.node_tree.links.new(emit.outputs[0],out.inputs['Surface'])
  tex=nodes.new('ShaderNodeTexImage');tex.image=image;nodes.active=tex
  o.data.materials[i]=mat
try:s.render.engine='CYCLES'
except TypeError as e:print(e);raise
devices=[i.identifier for i in s.cycles.bl_rna.properties['device'].enum_items]
s.cycles.device=next(i for i in devices if i=='CPU')
s.cycles.samples=16;s.render.bake.margin=6;s.render.bake.use_selected_to_active=False
bpy.context.view_layer.objects.active=receivers[0]
types=[i.identifier for i in bpy.ops.object.bake.get_rna_type().properties['type'].enum_items]
print('Baking',len(receivers),'receiver surfaces',flush=True)
bpy.ops.object.bake(type=next(i for i in types if i=='EMIT'),use_clear=True,margin=6)
# Bound the bake: contacts can darken indirect illumination, never turn the
# full sidewall black or bake sunlight direction into the material.
pixels=list(image.pixels)
for i in range(0,len(pixels),4):
 value=.45+.55*max(0,min(1,pixels[i]))
 pixels[i]=value;pixels[i+1]=value;pixels[i+2]=value;pixels[i+3]=1
image.pixels=pixels
formats=[i.identifier for i in bpy.types.Image.bl_rna.properties['file_format'].enum_items]
image.file_format=next(i for i in formats if i=='PNG')
image.filepath_raw='/Users/eivindstormyr/Documents/ChatGPT/flightsim/public/textures/aircraft/arcus-s/cockpit-contact-v1.png'
image.save()
print('Saved contact map',image.size[:])

