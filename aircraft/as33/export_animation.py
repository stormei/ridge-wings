"""Export the AS 33 with independently mixable Blender NLA controls.

Open AS33-18m.blend and run this file in Blender. Each control track keys a
single local quaternion or translation per node. Neutral mesh transforms are
exported independently of clip sampling so nested pivots retain their rest pose.
"""
import bpy
import json
import struct
from pathlib import Path
from tempfile import TemporaryDirectory

s = bpy.context.scene
if not s.get("mechanisms") or not bpy.data.filepath:
    raise RuntimeError("Open the rigged AS33-18m.blend before exporting")
selected = list(bpy.context.selected_objects)
frame = s.frame_current
try:
    with TemporaryDirectory() as workdir:
        # Encode independent NLA tracks directly, with their authored local transforms.
        # The Blender NLA baker can alter nested unkeyed transforms while sampling another track.
        s.frame_set(0);bpy.context.view_layer.update()
        out = Path(bpy.data.filepath).parent
        for o in list(bpy.context.selected_objects):o.select_set(False)
        for col in list(s.collection.children)[:4]:
         for o in col.objects:o.select_set(True)
        p=out/'AS33-18m.glb';tmp=Path(workdir)/'neutral.glb'
        bpy.ops.export_scene.gltf(filepath=str(tmp),use_selection=True,use_active_scene=True,export_apply=True,export_format='GLB',export_animations=False)
        data=tmp.read_bytes();size=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+size]);buf=bytearray(data[28+size:]);nodes={o['name']:i for i,o in enumerate(doc['nodes'])}
        def accessor(rows,type_,bounds=False):
         while len(buf)%4:buf.append(0)
         off=len(buf)
         for row in rows:buf.extend(struct.pack('<'+'f'*len(row),*row))
         idx=len(doc['bufferViews']);doc['bufferViews'].append(dict(buffer=0,byteOffset=off,byteLength=len(buf)-off))
         a=dict(bufferView=idx,componentType=5126,count=len(rows),type=type_)
         if bounds:a.update(min=[rows[0][0]],max=[rows[-1][0]])
         doc['accessors'].append(a);return len(doc['accessors'])-1
        clips={}
        for o in s.objects:
         if o.name not in nodes or not o.animation_data:continue
         for tr in o.animation_data.nla_tracks:
            strip=tr.strips[0];bag=strip.action.layers[0].strips[0].channelbag(strip.action_slot)
            curves=sorted(bag.fcurves,key=lambda fc:fc.array_index);frames=[k.co.x for k in curves[0].keyframe_points]
            rotation=curves[0].data_path=='rotation_quaternion';rows=[]
            for f in frames:
                values=[fc.evaluate(f) for fc in curves]
                if rotation:
                    w,x,y,z=values;row=[x,z,-y,w]
                    if rows and sum(a*b for a,b in zip(row,rows[-1]))<0:row=[-a for a in row]
                else:x,y,z=values;row=[x,z,-y]
                rows.append(row)
            clip=clips.setdefault(tr.name,dict(name=tr.name,samplers=[],channels=[]))
            si=len(clip['samplers']);clip['samplers'].append(dict(input=accessor([[f*s.render.fps_base/s.render.fps] for f in frames],'SCALAR',True),output=accessor(rows,'VEC4' if rotation else 'VEC3'),interpolation='LINEAR'))
            clip['channels'].append(dict(sampler=si,target=dict(node=nodes[o.name],path='rotation' if rotation else 'translation')))
        # The flexible lips have measured poses on either side of neutral.
        # Put their morph weights on the same timeline as the rudder hinge.
        for seal in (o for o in s.objects if o.get('rudder_seal_angles')):
            angles = list(seal['rudder_seal_angles'])
            node_index = nodes[seal.name]
            mesh = doc['meshes'][doc['nodes'][node_index]['mesh']]
            if len(mesh['primitives'][0].get('targets', [])) != len(angles):
                raise ValueError(f'Missing morph targets on {seal.name}')
            clip = clips['Rudder']
            hinge = next(c for c in clip['channels'] if c['target']['node'] == nodes['Rudder hinge axis'])
            times = doc['accessors'][clip['samplers'][hinge['sampler']]['input']]
            start, end = times['min'][0], times['max'][0]
            poses = sorted([0, *angles])
            keys = [[start + (end-start)*(angle-poses[0])/(poses[-1]-poses[0])] for angle in poses]
            weights = [[float(angle == target)] for angle in poses for target in angles]
            sampler = len(clip['samplers'])
            clip['samplers'].append(dict(input=accessor(keys, 'SCALAR', True),
                                         output=accessor(weights, 'SCALAR'), interpolation='LINEAR'))
            clip['channels'].append(dict(sampler=sampler, target=dict(node=node_index, path='weights')))
        doc['animations']=list(clips.values());doc['buffers'][0]['byteLength']=len(buf)
        chunk=json.dumps(doc,separators=(',',':')).encode();chunk+=b' '*((-len(chunk))%4)
        p.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(chunk)+len(buf),len(chunk),0x4e4f534a)+chunk+struct.pack('<II',len(buf),0x004e4942)+buf)
finally:
    s.frame_set(frame)
    for obj in list(bpy.context.selected_objects):
        obj.select_set(False)
    for obj in selected:
        obj.select_set(True)
