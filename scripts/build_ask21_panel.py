"""Import the original ASK21 front panel and XML-positioned instruments.

blender --background --python scripts/build_ask21_panel.py
Source revision is pinned in fetch-ask21-panel.mjs; GPL-2.0-or-later.
"""
import sys
import math
import json
import xml.etree.ElementTree as ET
from pathlib import Path
import bpy
from mathutils import Vector, Matrix
sys.path.insert(0,str(Path(__file__).parent))
from build_flightgear_ask21 import parse_ac, ac_to_blender, fg_to_blender, create_material
from ask21_mesh_quality import refine_curved_mesh
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'assets/source/flightgear-ask21/panel'
bpy.ops.wm.read_factory_settings(use_empty=True)
cache={}

def number(e,tag,default=0):
    return float(e.findtext(tag,str(default))) if e is not None else default

def resolve(xml,reference):
    if reference.startswith('Aircraft/ASK21/Models/Interior/Panel/'):
        return SOURCE/reference.split('Panel/',1)[1]
    return xml.parent/reference

def load(xml,label,parent=None,offset=None):
    definition=ET.parse(xml).getroot()
    group=bpy.data.objects.new('ASK21_NATIVE_'+label,None)
    bpy.context.collection.objects.link(group)
    group.parent=parent
    if offset is not None:
        group.location=fg_to_blender(Vector([number(offset,k+'-m') for k in ('x','y','z')]))
        # FlightGear Euler: roll about forward X, pitch about right Y, heading Z.
        group.rotation_euler=(math.radians(number(offset,'pitch-deg')),
                              -math.radians(number(offset,'roll-deg')),
                              math.radians(number(offset,'heading-deg')))
    materials,tree=parse_ac(resolve(xml,definition.findtext('path')))
    objects={}
    texroot=xml.parent/definition.findtext('texture-path','')
    def visit(node,location=Vector((0,0,0))):
        loc=location+node.location
        if node.kind=='poly' and node.vertices:
            surfaces=[s for s in node.surfaces if len(s.refs)>=3 and (s.flags&15)==0]
            if surfaces:
                mesh=bpy.data.meshes.new(label+'_'+node.name)
                mesh.from_pydata([ac_to_blender(v+loc) for v in node.vertices],[],[tuple(r[0] for r in s.refs) for s in surfaces]);mesh.update()
                obj=bpy.data.objects.new('ASK21_NATIVE_'+label+'_'+node.name,mesh)
                bpy.context.collection.objects.link(obj);obj.parent=group
                obj['ask21Native']=True;obj['sourceObject']=node.name
                used=sorted(set(s.material for s in surfaces))
                for i in used:
                    key=(str(texroot/node.texture) if node.texture else '',str(materials[i]))
                    if key not in cache:
                        glass=materials[i]['trans']>.5
                        mat=create_material('ASK21_native_'+node.name,materials[i],node.texture,texroot,glass=glass)
                        shader=mat.node_tree.nodes.get('Principled BSDF')
                        shader.inputs['Roughness'].default_value=.12 if glass else .65
                        if glass:
                            shader.inputs['Base Color'].default_value=(*materials[i]['rgb'],1)
                            shader.inputs['Alpha'].default_value=1-materials[i]['trans']
                            shader.inputs['Transmission Weight'].default_value=0
                        # Several original dial surrounds and compass windows use
                        # PNG alpha instead of AC3D's material transparency.
                        for tex in [n for n in mat.node_tree.nodes if n.type=='TEX_IMAGE']:
                            if tex.image.channels==4 and min(tex.image.pixels[3::4])<.99:
                                mat.node_tree.links.new(tex.outputs['Alpha'],mat.node_tree.nodes.get('Principled BSDF').inputs['Alpha'])
                                mat.surface_render_method='DITHERED'
                        cache[key]=mat
                    mesh.materials.append(cache[key])
                uv=mesh.uv_layers.new(name='UVMap')
                for poly,s in zip(mesh.polygons,surfaces):
                    poly.material_index=used.index(s.material);poly.use_smooth=bool(s.flags&16)
                    for loop,ref in zip(poly.loop_indices,s.refs):uv.data[loop].uv=ref[1:]
                objects[node.name]=obj
        for child in node.children:visit(child,loc)
    visit(tree)
    for animation in definition.findall('animation'):
        kind=animation.findtext('type')
        names=[e.text for e in animation.findall('object-name')]
        # Training covers and alternate faces must not obscure the default gauges.
        if kind=='select' and 'partialpanel' in ET.tostring(animation,encoding='unicode'):
            for name in names:
                if name in objects:objects[name].hide_render=True;objects[name].hide_set(True)
        if kind!='rotate' or not animation.findtext('property'):continue
        axis=animation.find('axis');center=animation.find('center')
        if axis is None:continue
        if axis.find('x') is not None:
            direction=fg_to_blender(Vector([number(axis,k) for k in ('x','y','z')]))
            pivot=fg_to_blender(Vector([number(center,k+'-m') for k in ('x','y','z')]))
        else:
            start=Vector([number(axis,k+'1-m') for k in ('x','y','z')]);end=Vector([number(axis,k+'2-m') for k in ('x','y','z')])
            pivot=fg_to_blender(start);direction=fg_to_blender(end-start)
        if direction.length<1e-8:continue
        direction.normalize()
        # Export metadata in glTF coordinates, runtime retains native XML calibration.
        data={'property':animation.findtext('property'),'factor':number(animation,'factor',1),'offset':number(animation,'offset-deg'),
              'axis':[direction.x,direction.z,-direction.y],
              'min':number(animation,'min-deg',-1e12),'max':number(animation,'max-deg',1e12),
              'entries':[[number(e,'ind'),number(e,'dep')] for e in animation.findall('interpolation/entry')]}
        p=bpy.data.objects.new('ASK21_NATIVE_'+label+'_animation_'+str(len(bpy.data.objects)),None)
        bpy.context.collection.objects.link(p);p.parent=group;p.location=pivot;p['nativeAnimation']=json.dumps(data)
        for name in names:
            if name in objects:
                obj=objects[name];obj.parent=p;obj.location=-pivot
    for child in definition.findall('model'):
        name=child.findtext('name','instrument')
        if name in {'wind','asi-1','asi-2','alt-ft','vario-1'}:continue
        load(resolve(xml,child.findtext('path')),label+'_'+name,group,child.find('offsets'))
    return group

load(SOURCE/'panelF.xml','front')
for obj in list(bpy.context.scene.objects):
    if obj.type=='MESH' and obj.get('sourceObject') in {'panelF1','panelF2'}:
        refine_curved_mesh(obj,2 if obj.get('sourceObject')=='panelF1' else 1,
                           bevel_width=.003 if obj.get('sourceObject')=='panelF1' else 0)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/sailplane/ask21-panel.glb'),export_format='GLB',export_yup=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False,use_visible=True)
print('Original ASK21 front panel exported',len(bpy.data.objects),'objects')
