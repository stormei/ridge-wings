"""Pack the matched visibility atlas and vertex data in the simulator Blender scene.
Run on the simulator staging copy after the bake. No release archive required.
"""
import base64, gzip, hashlib, json, struct, bpy
import numpy as np
from pathlib import Path

scene=bpy.context.scene
release=scene['as33me_release']
assert release in ('D-KLME v1.2 • Flightline','D-KLME v1.1 • Revision 15 • Flightline')
folder=Path(bpy.data.filepath).resolve().parent
payload=(folder/'master-visibility.bin').read_bytes()
data=gzip.decompress(payload)
size=struct.unpack_from('<I',data)[0]
header=json.loads(data[4:size+4])
assert header['version']==2 and header['bounces']==2
assert header['source']==hashlib.sha256((folder/'AS33-Me-electric-v1.glb').read_bytes()).hexdigest()
w,h=header['size']
atlas=np.frombuffer(data,dtype='<f2',count=w*h*4,offset=size+4)
assert np.isfinite(atlas).all()
name=('Me 1.1 R15' if 'Revision 15' in release else 'Me 1.2')+' | contact, sky, bounce, tint'
image=bpy.data.images.get(name) or bpy.data.images.new(name,width=w,height=h,alpha=True,float_buffer=True)
image.use_fake_user=True
image.colorspace_settings.name='Non-Color'
image.alpha_mode='CHANNEL_PACKED'
image.pixels.foreach_set(atlas.astype('f4'))
image.file_format='OPEN_EXR'
image.pack()
assert image.packed_file
# Retain the exact GPU data as well, including vertex order and the tile table.
text=bpy.data.texts.get('master-visibility.bin.base64') or bpy.data.texts.new('master-visibility.bin.base64')
text.use_fake_user=True
text.from_string(base64.encodebytes(payload).decode('ascii'))
assert base64.b64decode(text.as_string())==payload
scene['lighting_sha256']=hashlib.sha256(payload).hexdigest()
scene['lighting_glb_sha256']=header['source']
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath,compress=True)
print('Embedded',name,scene['lighting_sha256'])
