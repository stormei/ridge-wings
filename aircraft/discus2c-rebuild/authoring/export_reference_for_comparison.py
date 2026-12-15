"""Local-only reference preview. Run in the private neutral-reference session.
The imported geometry is never added to the rebuilt model or its export.
"""
import bpy,re
s=bpy.context.scene
for o in s.objects:
 if o.type=='ARMATURE':o.data.pose_position='REST'
for name in ['TAIL_RUDDER','TAIL_ELEVATOR']:
 o=bpy.data.objects.get('REF_GF_EXT | '+name)
 if o and o.rotation_mode=='QUATERNION':o.rotation_quaternion=(1,0,0,0)
def material(name,color,trans=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.22
 if trans:p.inputs['Transmission Weight'].default_value=trans;p.inputs['IOR'].default_value=1.47;p.inputs['Roughness'].default_value=.06
 return m
clay=material('REFERENCE | Neutral exterior',(.72,.76,.79));dark=material('REFERENCE | Neutral interior',(.065,.075,.085));glass=material('REFERENCE | Clear canopy',(.93,.97,1),1)
skip=['FROST','BLUR','ENVOCC','PREFLIGHT','PITOT_COVER','WHEEL_CHOCK','ICOSPHERE','DECAL','EXT_REG','CANOPY_FRAME_EXT']
interior=['INT_SHELL','INT_DASH','INT_GLARESHIELD','INT_PADDING','SEAT_','STICK_GRAB','INT_CONTROL_STICK_BRAKE_HANDLE','INT_RUDDER_LEFT','INT_RUDDER_RIGHT','CANOPY_GLASS_CLEAR']
selected=[];bpy.ops.object.select_all(action='DESELECT')
for o in s.objects:
 if o.type!='MESH':continue
 ext=o.name.startswith('REF_GF_EXT |') and not any(t in o.name.upper() for t in skip)
 inside=o.name.startswith('REF_GF |') and any(o.name.split(' | ')[-1].startswith(t) for t in interior)
 if not(ext or inside):continue
 o.hide_set(False);o.hide_render=False;o.select_set(True);o.data.materials.clear();o.data.materials.append(glass if 'CANOPY_GLASS_CLEAR' in o.name else (clay if ext else dark));o['comparison_reference_only']=True;o['reference_role']='canopy' if 'CANOPY_GLASS_CLEAR' in o.name else ('skin' if ext else 'interior');selected.append(o)
bpy.context.view_layer.update();bpy.context.view_layer.objects.active=selected[0]
try:bpy.ops.export_scene.gltf(export_format='')
except TypeError as error:
 if 'GLB' not in re.findall("'([^']+)'",str(error)):raise
 bpy.ops.export_scene.gltf(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/reference-only/discus-msfs/imported-reference-preview.glb',export_format='GLB',use_selection=True,export_apply=True,export_animations=False,export_skins=False,export_extras=True)
print('LOCAL_REFERENCE_COMPARISON_EXPORTED',len(selected),'MESH_OBJECTS')
# Do not save the temporary neutral material substitutions into the imported reference file.
bpy.ops.wm.open_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend',use_scripts=False)
print('REBUILT_AUTHORING_FILE_RESTORED')
