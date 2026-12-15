"""Restore the D-KLME panel in the electric aircraft's game asset."""
import io
import json
import struct
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

path = Path(__file__).resolve().parents[1] / 'aircraft/as33-me/AS33-Me-electric.glb'
raw = path.read_bytes()
end = 20 + struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:end])
buf = bytearray(raw[end+8:end+8+doc['buffers'][0]['byteLength']])
nodes = {n['name']: n for n in doc['nodes']}
panel = nodes['Instrument faces • photo layout']
if panel.get('extras', {}).get('dklmeDashboard'):
    raise SystemExit(0)

# The original cases, switch markings and placards still use panel coordinates.
group = nodes.get('Starboard electrical isolation assembly')
if group:
    for index in group.pop('children', []):
        part = doc['nodes'][index]
        if part['name'] == 'Isolation control mounting plate':
            part.pop('mesh', None)
        else:
            panel['children'].append(index)
    roots = doc['scenes'][doc.get('scene', 0)]['nodes']
    roots.remove(doc['nodes'].index(group))
for index in list(panel['children']):
    part = doc['nodes'][index]
    if part['name'].startswith('Upper readout |'):
        panel['children'].remove(index)
        part.pop('mesh', None)
    elif part['name'].startswith(('VHF ', 'Radio key legend', 'Magnetic compass', 'Compass face', 'Compass screw', 'Compass |')):
        part.pop('translation', None)

def face_material(node):
    primitive = doc['meshes'][nodes[node]['mesh']]['primitives'][0]
    return doc['materials'][primitive['material']]

def base_image(material):
    texture = material['pbrMetallicRoughness']['baseColorTexture']['index']
    image = doc['images'][doc['textures'][texture]['source']]
    view = doc['bufferViews'][image['bufferView']]
    start = view.get('byteOffset', 0)
    return image, Image.open(io.BytesIO(buf[start:start+view['byteLength']])).convert('RGB')

def embed(image, pixels):
    stream = io.BytesIO()
    pixels.save(stream, 'PNG')
    payload = stream.getvalue()
    buf.extend(bytes(-len(buf)%4))
    image.update(bufferView=len(doc['bufferViews']), mimeType='image/png')
    doc['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=len(payload)))
    buf.extend(payload)

radio, atlas = base_image(face_material('VHF radio readout'))
# Replace just the display island. The neighbouring switch legends and compass
# share this atlas. Master artwork is oversampled for clean small digits.
w, h = atlas.size
bounds = tuple(round(a*b) for a,b in zip((.1375,1/6,.4375,23/60),(w,h,w,h)))
screen = Image.new('RGB',(480,260),'#b9c9df')
pen = ImageDraw.Draw(screen)
def label(x,y,text,size,colour):
    pen.text((x,y),text,font=ImageFont.truetype('Arial.ttf',size),fill=colour)
pen.rectangle((0,0,480,36),fill='#292e35')
label(10,1,'ASGN  CHN',28,'white')
label(365,1,'BARO',28,'white')
label(10,28,'118.650',91,'#222735')
label(253,122,'120.130',40,'#485266')
pen.rectangle((0,176,480,260),fill='#323743')
label(12,179,'F 860',26,'#d9e4ec')
label(295,183,'846',61,'#f1f3ee')
atlas.paste(screen.resize((bounds[2]-bounds[0],bounds[3]-bounds[1]),Image.Resampling.LANCZOS),bounds[:2])
embed(radio,atlas)

fascia, weave = base_image(face_material('Instrument faces • photo layout'))
weave = ImageEnhance.Contrast(weave).enhance(1.7)
embed(fascia,ImageEnhance.Brightness(weave).enhance(1.30))
panel.setdefault('extras',{})['dklmeDashboard']=True
doc['buffers'][0]['byteLength']=len(buf)
buf.extend(bytes(-len(buf)%4))
header=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode()
header+=b' '*(-len(header)%4)
tmp=path.with_suffix('.tmp')
tmp.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(buf),len(header),0x4e4f534a)+header+struct.pack('<II',len(buf),0x004e4942)+buf)
tmp.replace(path)
