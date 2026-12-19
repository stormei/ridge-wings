"""Run in Blender on the approved AS33 Me Blender master, in a clean staging directory.
After -- pass the matching packed master GLB, previous Flightline GLB, and output folder.
Keep the aircraft hierarchy, adapt the cockpit finish and add exterior motion channels.
"""
import bpy,sys,struct,json,re,hashlib
from pathlib import Path
from mathutils import Quaternion
master,legacy,output=map(Path,sys.argv[sys.argv.index('--')+1:])
def read(p):
    b=p.read_bytes()
    n=struct.unpack_from('<I',b,12)[0]
    return json.loads(b[20:20+n]),bytearray(b[28+n:])
# Keep the matched input set together, including the separate pilot
# whose pose and knee fit distinguish revision 15 from earlier builds.
manifest=master.with_name('working.json')
revision15=manifest.exists()
if revision15:
    meta=json.loads(manifest.read_text())
    assert (meta['registration'],meta['version'],meta['revision'])==('D-KLME','1.1','15')
    assert master.name==meta['animated_export']
    assert Path(bpy.data.filepath).name==meta['blender_file']
    for path in (master,Path(bpy.data.filepath),master.parent/meta['pilot_export']):
        assert hashlib.sha256(path.read_bytes()).hexdigest()==meta['sha256'][path.resolve().relative_to(master.parent.resolve()).as_posix()]
    assert output.resolve()!=master.parent.resolve()
    (output/'AS33-Me-pilot-fit.glb').write_bytes((master.parent/meta['pilot_export']).read_bytes())
g,body=read(master)
old,blob=read(legacy)
scene=bpy.context.scene
scene.frame_set(1)
assert 'R2 Flight deck' in scene.objects and len(g['animations'])==17
assert not any(i for i in bpy.data.images if i.source=='FILE' and not i.packed_file)
lookup={o['name']:i for i,o in enumerate(g['nodes'])}
# The packed Vent action also keyed both rudder seals at rest. Keep their
# shape keys exclusively in Rudder or the mixer averages two different poses.
vent=next(a for a in g['animations'] if a['name']=='Vent')
samplers=vent['samplers']
vent['channels']=[c for c in vent['channels'] if 'rudder seal' not in g['nodes'][c['target']['node']]['name']]
assert len(vent['channels'])==12
vent['samplers']=[samplers[c['sampler']] for c in vent['channels']]
for i,c in enumerate(vent['channels']):c['sampler']=i

expected={'Powerplant cycle':18,'FlapDetents':6,'Ailerons':6,'Elevator':1,'Rudder':3,'MainWheelSpin':1,'TailWheelSpin':1}
start={'Powerplant cycle':180,'FlapDetents':2010,'Ailerons':2120,'Elevator':2190,'Rudder':2260,'MainWheelSpin':2330,'TailWheelSpin':2400}
skip={'Flap selector carriage','Flap selector unlocking hinge','Stick roll pivot','Stick pitch pivot','Rudder pedal carriage -1','Rudder pedal carriage 1'}
def samples(i):
    a=old['accessors'][i]
    v=old['bufferViews'][a['bufferView']]
    assert a['componentType']==5126 and not v.get('byteStride')
    count=a['count']*{'VEC4':4,'VEC3':3,'SCALAR':1}[a['type']]
    return struct.unpack_from('<%df'%count,blob,v['byteOffset']+a.get('byteOffset',0))
# The runtime channels also live in the simulator Blender file, as linear
# curves on the actual pivots. Convert Y-up glTF local transforms into Z-up.
def animate(obj,path,times,values,clip):
    width=len(values)//len(times)
    assert len(values)==width*len(times)
    targets=[]
    if path=='weights':
        blocks=obj.data.shape_keys.key_blocks[1:]
        assert len(blocks)==width
        targets=[(b,'value') for b in blocks]
    else:
        assert obj.matrix_parent_inverse.is_identity and not obj.constraints
        if path=='rotation':obj.rotation_mode='QUATERNION'
        targets=[(obj,{'rotation':'rotation_quaternion','translation':'location','scale':'scale'}[path])]
    for target,key in targets:target.keyframe_insert(key,frame=1)
    for j,t in enumerate(times):
        frame=start[clip]+t*24
        a=values[j*width:(j+1)*width]
        if path=='weights':
            for i,b in enumerate(blocks):b.value=a[i]
        elif path=='rotation':
            q=Quaternion((a[3],a[0],-a[2],a[1]))
            q.make_compatible(obj.rotation_quaternion)
            obj.rotation_quaternion=q
        elif path=='scale':obj.scale=(a[0],a[2],a[1])
        else:obj.location=(a[0],-a[2],a[1])
        for target,key in targets:target.keyframe_insert(key,frame=frame)
    for target,key in targets:
        ad=target.id_data.animation_data
        for fc in ad.action.layers[0].strips[0].channelbag(ad.action_slot).fcurves:
            for p in fc.keyframe_points:p.interpolation='LINEAR'
added={}
def accessor(index):
    if index in added:return added[index]
    src=old['accessors'][index]
    v=old['bufferViews'][src['bufferView']]
    a=v['byteOffset']
    body.extend(b'\0'*(-len(body)%4))
    g['bufferViews'].append(dict(v,buffer=0,byteOffset=len(body)))
    body.extend(blob[a:a+v['byteLength']])
    added[index]=len(g['accessors'])
    g['accessors'].append(dict(src,bufferView=len(g['bufferViews'])-1))
    return added[index]
for a in old['animations']:
    label=a['name']
    if label not in expected:continue
    clip=dict(name=label,samplers=[],channels=[])
    if label!='Powerplant cycle':scene.timeline_markers.new(label,frame=start[label])
    for channel in a['channels']:
        original=old['nodes'][channel['target']['node']]
        name=original['name']
        if name in skip:continue
        key=name if name in lookup else name+'.002'
        if key not in lookup:
            print('Unmatched', name)
            continue
        idx=lookup[key]
        for k,rest in [('translation',[0]*3),('scale',[1]*3),('rotation',[0,0,0,1])]:
            assert max(abs(u-v) for u,v in zip(g['nodes'][idx].get(k,rest),original.get(k,rest)))<1e-4,(key,k)
        sampler=a['samplers'][channel['sampler']]
        path=channel['target']['path']
        assert sampler.get('interpolation','LINEAR')=='LINEAR'
        animate(scene.objects[key],path,samples(sampler['input']),samples(sampler['output']),label)
        clip['channels'].append(dict(sampler=len(clip['samplers']),target=dict(node=idx,path=path)))
        clip['samplers'].append(dict(sampler,input=accessor(sampler['input']),output=accessor(sampler['output'])))
    assert len(clip['channels'])==expected[label],(label,len(clip['channels']))
    g['animations'].append(clip)
    print('Export',label, len(clip['channels']))
assert len(g['animations'])==24
# Clean scale artwork has the hub and recess shadows only. The simulator
# casts the moving shadows. Pack both the authoring scene and the export.
for key in ('speed','mechanical'):
    path=output/'faces'/(key+'.png')
    image=bpy.data.images[key+'.png']
    image.unpack(method='REMOVE')
    image.filepath=str(path.resolve())
    image.reload()
    image.pack()
    mesh=next(m for m in g['nodes'] if m['name']=='R2 '+key)
    material=g['materials'][g['meshes'][mesh['mesh']]['primitives'][0]['material']]
    tex=g['textures'][material['pbrMetallicRoughness']['baseColorTexture']['index']]
    im=g['images'][tex['source']]
    data=path.read_bytes()
    body.extend(b'\0'*(-len(body)%4))
    im['bufferView']=len(g['bufferViews'])
    g['bufferViews'].append(dict(buffer=0,byteOffset=len(body),byteLength=len(data)))
    body.extend(data)
    assert image.packed_file and image.packed_file.size==len(data)

if revision15:
    # The master is double-sided. Point the liner and toe board inward
    # for the simulator's single-hemisphere visibility bake. Preserve the
    # author's vertex order, UVs, split normals and animation bindings.
    def view(data):
        body.extend(b'\0'*(-len(body)%4))
        g['bufferViews'].append(dict(buffer=0,byteOffset=len(body),byteLength=len(data)))
        body.extend(data)
        return len(g['bufferViews'])-1
    def reorient(index,normal):
        source=g['accessors'][index]
        span=g['bufferViews'][source['bufferView']]
        assert 'byteStride' not in span and 'sparse' not in source
        count=source['count']
        fmt='f' if normal else {5121:'B',5123:'H',5125:'I'}[source['componentType']]
        assert (source['componentType']==5126 if normal else count%3==0)
        codec=struct.Struct('<'+str(count*3 if normal else count)+fmt)
        values=list(codec.unpack_from(body,span.get('byteOffset',0)+source.get('byteOffset',0)))
        if normal:
            values=[-x for x in values]
        else:
            values[1::3],values[2::3]=values[2::3],values[1::3]
        acc=dict(source,bufferView=view(codec.pack(*values)),byteOffset=0)
        if normal and 'min' in acc:
            acc['min'],acc['max']=[-v for v in source['max']],[-v for v in source['min']]
        g['accessors'].append(acc)
        return len(g['accessors'])-1
    for key in ('R2 Formed liner','R2 Toe board'):
        mesh=scene.objects[key].data
        mesh.flip_normals()
        mesh.update()
        idx=g['nodes'][lookup[key]]['mesh']
        assert sum(n.get('mesh')==idx for n in g['nodes'])==1
        for p in g['meshes'][idx]['primitives']:
            p['indices']=reorient(p['indices'],False)
            att=p['attributes']
            att['NORMAL']=reorient(att['NORMAL'],True)
    # Share the simulator's directional carbon maps between Blender exports.
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from as33me_panel_twill import author_twill, pack_twill
    board=bpy.data.materials['R2 | Panel carbon | clear resin']
    pack_twill(g,board,author_twill(board),view)
    from as33me_cabin_finish import finish_cabin, tune_cabin_response
    finish_cabin(g)
    from as33me_cabin_relief import author_relief
    author_relief(g,body,view,output)
    tune_cabin_response(g)
    from as33me_wing_flex import author_wing_flex
    author_wing_flex(scene,g,body,view)
    from as33me_exterior import author_exterior
    author_exterior(scene,g,body,view,output)
scene.frame_end=2450
scene.frame_set(1)
release='1.1' if revision15 else '1.0'
label='D-KLME v1.1 • Revision 15' if revision15 else 'D-KLME v1.0'
scene['as33me_release']=label+' • Flightline'
if revision15:
    scene['source_blend_sha256']=meta['sha256'][meta['blender_file']]
    scene['source_pilot_sha256']=meta['sha256'][meta['pilot_export']]
scene['approved_glb_sha256']=hashlib.sha256(master.read_bytes()).hexdigest()
scene['legacy_motion_sha256']=hashlib.sha256(legacy.read_bytes()).hexdigest()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str((output/'AS33-Me-electric.blend').resolve()),compress=True,copy=True)
body.extend(b'\0'*(-len(body)%4))
g['buffers'][0]['byteLength']=len(body)
g['scenes'][g.get('scene',0)]['name']='AS 33 Me · '+label
g['asset']['extras']={'master':scene['approved_glb_sha256'],'variant':'as33me','version':release}
if revision15:
    g['asset']['extras'].update(revision=15,registration='D-KLME',pilot=scene['pilot_glb_sha256'],blender=scene['source_blend_sha256'],sourcePilot=scene['source_pilot_sha256'])
js=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode()
js+=b' '*(-len(js)%4)
(output/'AS33-Me-electric-v1.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(body),len(js),b'JSON')+js+struct.pack('<I4s',len(body),b'BIN\0')+body)

