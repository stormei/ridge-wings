"""Extract existing in-game ASK21 crew without changing source geometry/maps."""
import copy, json, struct, sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
data=(root/'public/models/sailplane/ask21-flightgear.glb').read_bytes()
size=struct.unpack_from('<I',data,12)[0]
src=json.loads(data[20:20+size]);binary=data[28+size:]
out={'asset':copy.deepcopy(src['asset']),'scene':0,'scenes':[{'nodes':[]}],
     'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],'materials':[],
     'textures':[],'images':[],'samplers':[],'buffers':[{}]}
single='--single' in sys.argv
maps={key:{} for key in out if isinstance(out[key],list)};blob=bytearray()
def ref(kind,index):
    if index in maps[kind]:return maps[kind][index]
    value=copy.deepcopy(src[kind][index]);new=len(out[kind]);maps[kind][index]=new;out[kind].append(value)
    if kind=='bufferViews':
        while len(blob)%4:blob.append(0)
        offset=value.get('byteOffset',0);blob.extend(binary[offset:offset+value['byteLength']]);value['byteOffset']=len(blob)-value['byteLength'];value['buffer']=0
    elif kind=='accessors':value['bufferView']=ref('bufferViews',value['bufferView'])
    elif kind=='images':value['bufferView']=ref('bufferViews',value['bufferView'])
    elif kind=='textures':
        value['source']=ref('images',value['source'])
        if 'sampler' in value:value['sampler']=ref('samplers',value['sampler'])
    elif kind=='materials':
        def walk(v):
            if isinstance(v,dict):
                for k,x in v.items():
                    if k.endswith('Texture') and isinstance(x,dict):x['index']=ref('textures',x['index'])
                    else:walk(x)
        walk(value)
    elif kind=='meshes':
        for p in value['primitives']:
            p['attributes']={k:ref('accessors',v) for k,v in p['attributes'].items()}
            p['indices']=ref('accessors',p['indices']);p['material']=ref('materials',p['material'])
    return new
for node in src['nodes']:
    if node.get('name') not in (('pilot',) if single else ('pilot','copilot')):continue
    node=copy.deepcopy(node);node['mesh']=ref('meshes',node['mesh']);out['scenes'][0]['nodes'].append(len(out['nodes']));out['nodes'].append(node)
while len(blob)%4:blob.append(0)
out['buffers'][0]['byteLength']=len(blob)
for k in list(out):
    if out[k]==[]:del out[k]
encoded=json.dumps(out,separators=(',',':')).encode();encoded+=b' '*((-len(encoded))%4)
result=struct.pack('<III',0x46546c67,2,28+len(encoded)+len(blob))+struct.pack('<II',len(encoded),0x4e4f534a)+encoded+struct.pack('<II',len(blob),0x004e4942)+blob
(root/'public/models/sailplane'/('ask21-single-crew.glb' if single else 'ask21-crew.glb')).write_bytes(result)
print(f'Extracted ASK21 crew: {len(result):,} bytes')
