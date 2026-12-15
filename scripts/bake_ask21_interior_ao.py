"""Bake separate contact-only ASK21 shell/panel AO atlases.

Run after refine_ask21_mesh.py, build_ask21_panel.py and finish_ask21_panel_edges.py:
  blender --background --python scripts/bake_ask21_interior_ao.py
Use -- --panel-only to rebake a rebuilt panel without changing the shell atlas.
Use -- --shell-only for cockpit-shell refinement without changing the panel.
Original colour UVs, textures, markers and XML animation metadata stay intact.
"""
from pathlib import Path
import re
import bpy
import sys

ROOT=Path(__file__).resolve().parents[1]
MODELS=ROOT/'public/models/sailplane'
TEXTURES=ROOT/'public/textures/aircraft'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(MODELS/'ask21-flightgear.glb'))
airframe=set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=str(MODELS/'ask21-panel.glb'))
panel=set(bpy.context.scene.objects)-airframe

def shell_target(o):
    return o.type=='MESH' and re.match(r'^(interior|noseint|nose\.int|canopy[._]|seat[FR]|armrest|stick-|pedal|trim-|airvent|releasecable-)',o.name,re.I) and 'glass' not in o.name.lower()

def panel_target(o):
    s=o.get('sourceObject','').lower()
    return o.type=='MESH' and (s in {'panelf1','panelf2','ring','bezel','body','knob','reset'} or 'screw' in s or 'knob' in s)

# Occupants, transparent artwork, needles and optical surfaces cannot leave
# permanent dark silhouettes. Sunlight direction is deliberately not baked.
for o in bpy.context.scene.objects:
    if o.type!='MESH':continue
    n=o.name.lower();s=o.get('sourceObject','').lower()
    if 'glass' in n or 'pilot' in n or 'sliding_window' in n or 'needle' in s or s in {'shadow','face2','face2.001','vitre','gctr','minctr','maxctr'}:
        o.hide_render=True

scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=24
scene.cycles.use_denoising=False

def bake(objects,label,size,distance):
    targets=[o for o in objects if not o.hide_render and (shell_target(o) if label=='shell' else panel_target(o))]
    if not targets:raise RuntimeError('No AO targets for '+label)
    bpy.ops.object.select_all(action='DESELECT')
    for o in targets:
        o.select_set(True)
        # The original colour unwrap stays at channel 0. Dedicated non-overlap
        # UVs are packed across the whole atlas, not independently per mesh.
        while len(o.data.uv_layers)>1:o.data.uv_layers.remove(o.data.uv_layers[-1])
        o.data.uv_layers.new(name='AOMap');o.data.uv_layers.active_index=1
        o.data.uv_layers[1].active_render=True;o['ask21AoGroup']=label
        # Separate bake materials prevent a shared source atlas from routing
        # a non-target or a different bake into this output.
        for slot in o.material_slots:
            if slot.material:slot.material=slot.material.copy()
    bpy.context.view_layer.objects.active=targets[0]
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.012)
    bpy.ops.object.mode_set(mode='OBJECT')
    image=bpy.data.images.new('ASK21_'+label+'_AO',width=size,height=size,alpha=False)
    image.generated_color=(1,1,1,1);image.colorspace_settings.name='Non-Color'
    temp=[]
    for o in targets:
        for slot in o.material_slots:
            m=slot.material
            if not m or not m.use_nodes:continue
            nodes=m.node_tree.nodes;links=m.node_tree.links
            output=next(n for n in nodes if n.type=='OUTPUT_MATERIAL' and n.is_active_output)
            original=output.inputs['Surface'].links[0].from_socket
            tex=nodes.new('ShaderNodeTexImage');tex.image=image;nodes.active=tex
            ao=nodes.new('ShaderNodeAmbientOcclusion');ao.samples=24;ao.inputs['Distance'].default_value=distance
            emission=nodes.new('ShaderNodeEmission');links.new(ao.outputs['Color'],emission.inputs['Color']);links.new(emission.outputs[0],output.inputs['Surface'])
            temp.append((m,output,original,tex,ao,emission))
    bpy.ops.object.bake(type='EMIT',margin=12,use_clear=True)
    image.filepath_raw=str(TEXTURES/('ask21-'+label+'-ao.png'));image.file_format='PNG';image.save()
    for m,output,original,*nodes in temp:
        m.node_tree.links.new(original,output.inputs['Surface'])
        for node in nodes:m.node_tree.nodes.remove(node)
    for o in targets:
        o.data.uv_layers.active_index=0;o.data.uv_layers[0].active_render=True
    print('AO baked:',label,len(targets),'meshes',size,'pixels',flush=True)

panel_only='--panel-only' in sys.argv
shell_only='--shell-only' in sys.argv
if panel_only and shell_only:raise ValueError('Choose one bake target')
if not panel_only:bake(airframe,'shell',1024,.20)
if not shell_only:bake(panel,'panel',2048,.055)
# Export all objects again, including those excluded only from the AO rays.
for o in bpy.context.scene.objects:o.hide_render=False
exports=[(panel,'ask21-panel.glb')] if panel_only else [(airframe,'ask21-flightgear.glb')] if shell_only else [(airframe,'ask21-flightgear.glb'),(panel,'ask21-panel.glb')]
for objects,filename in exports:
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(MODELS/filename),export_format='GLB',export_yup=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False,use_selection=True)
print('ASK21 AO-ready models exported',flush=True)
