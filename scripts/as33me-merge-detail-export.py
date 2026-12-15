"""Replace one patch mesh from a world-baked Blender detail export.

Retain every existing material, attachment, animation target and other mesh.
"""
import argparse, copy, json, struct
from pathlib import Path

def read_glb(path):
    raw=Path(path).read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    length=struct.unpack_from('<I',raw,20+size)[0]
    return json.loads(raw[20:20+size]),raw[28+size:28+size+length]

def merge_detail(patch_path,detail_path,target,slot=None):
    doc,binary=read_glb(patch_path);detail,extra=read_glb(detail_path)
    node=next(n for n in doc['nodes'] if n.get('extras',{}).get('as33ReplaceName')==target and (slot is None or n.get('extras',{}).get('as33MaterialSlot')==slot))
    source=next(n for n in detail['nodes'] if 'mesh' in n)
    assert not any(k in source for k in ['matrix','translation','rotation','scale']), 'Bake export coordinates first'
    old=doc['meshes'][node['mesh']]['primitives']
    assert len(old)==1, 'This operation is limited to a single material detail'
    previous=doc['accessors'][old[0]['indices']]['count']//3
    view_offset=len(doc['bufferViews']);accessor_offset=len(doc['accessors'])
    for view in detail['bufferViews']:
        view=copy.deepcopy(view);view['buffer']=0
        view['byteOffset']=view.get('byteOffset',0)+len(binary)
        doc['bufferViews'].append(view)
    for accessor in detail['accessors']:
        accessor=copy.deepcopy(accessor)
        if 'bufferView' in accessor:accessor['bufferView']+=view_offset
        doc['accessors'].append(accessor)
    primitives=copy.deepcopy(detail['meshes'][source['mesh']]['primitives'])
    assert len(primitives)==1
    for primitive in primitives:
        primitive['attributes']={k:v+accessor_offset for k,v in primitive['attributes'].items()}
        primitive['indices']+=accessor_offset;primitive['material']=old[0]['material']
    triangles=sum(doc['accessors'][p['indices']]['count']//3 for p in primitives)
    doc['meshes'][node['mesh']]['primitives']=primitives
    binary+=extra;doc['buffers'][0]['byteLength']=len(binary)
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*((-len(header))%4);binary+=b'\0'*((-len(binary))%4)
    Path(patch_path).write_bytes(struct.pack('<III',0x46546c67,2,28+len(header)+len(binary))+
        struct.pack('<II',len(header),0x4e4f534a)+header+
        struct.pack('<II',len(binary),0x004e4942)+binary)
    return {'mesh':node['mesh'],'previousTriangles':previous,'triangles':triangles,'triangleDelta':triangles-previous}

def append_detail(patch_path,detail_path):
    """Append a world-baked, textureless fitting with explicit runtime binding."""
    doc,binary=read_glb(patch_path);detail,extra=read_glb(detail_path)
    source=next(n for n in detail['nodes'] if 'mesh' in n)
    assert not any(k in source for k in ['matrix','translation','rotation','scale'])
    assert source.get('extras',{}).get('as33AttachTo') or source.get('extras',{}).get('as33ReplaceName')
    assert not detail.get('images') and not detail.get('textures'), 'Fitting materials must be textureless'
    material_map={}
    for i,material in enumerate(detail.get('materials',[])):
        existing=next((j for j,m in enumerate(doc['materials']) if m.get('name')==material.get('name')),None)
        if existing is None:
            existing=len(doc['materials']);doc['materials'].append(copy.deepcopy(material))
        material_map[i]=existing
    vo=len(doc['bufferViews']);ao=len(doc['accessors'])
    for view in detail['bufferViews']:
        v=copy.deepcopy(view);v['buffer']=0;v['byteOffset']=v.get('byteOffset',0)+len(binary);doc['bufferViews'].append(v)
    for accessor in detail['accessors']:
        a=copy.deepcopy(accessor)
        if 'bufferView'in a:a['bufferView']+=vo
        doc['accessors'].append(a)
    mesh=copy.deepcopy(detail['meshes'][source['mesh']])
    for primitive in mesh['primitives']:
        primitive['attributes']={k:v+ao for k,v in primitive['attributes'].items()}
        primitive['indices']+=ao;primitive['material']=material_map[primitive['material']]
    node=copy.deepcopy(source);node['mesh']=len(doc['meshes']);doc['meshes'].append(mesh)
    index=len(doc['nodes']);doc['nodes'].append(node);doc['scenes'][doc.get('scene',0)]['nodes'].append(index)
    binary+=extra;doc['buffers'][0]['byteLength']=len(binary)
    header=json.dumps(doc,separators=(',',':')).encode();header+=b' '*((-len(header))%4);binary+=b'\0'*((-len(binary))%4)
    Path(patch_path).write_bytes(struct.pack('<III',0x46546c67,2,28+len(header)+len(binary))+struct.pack('<II',len(header),0x4e4f534a)+header+struct.pack('<II',len(binary),0x004e4942)+binary)
    return {'node':node['name'],'triangles':sum(doc['accessors'][p['indices']]['count']//3 for p in mesh['primitives'])}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('patch');parser.add_argument('detail');parser.add_argument('target',nargs='?');parser.add_argument('--slot',type=int);parser.add_argument('--append',action='store_true')
    args=parser.parse_args()
    print(json.dumps(append_detail(args.patch,args.detail) if args.append else merge_detail(args.patch,args.detail,args.target,args.slot)))
