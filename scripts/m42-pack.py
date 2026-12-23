"""Pack the original Norwegian cliff photo into the existing four-channel scan layout."""
import hashlib
import os
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageFilter

# Source and adaptation licence in ATTRIBUTION.md. Keep raw photos outside public.
photo = Path('tmp/m42/troll.jpg')
assert hashlib.sha256(photo.read_bytes()).hexdigest() == '89f2fea3eb0eb75d2b694e07c056135f12bf7400022dd306deaab2f1f5d90498'
root = Path('public/textures/terrain/bjorli')
size = (2048, 2048)
normal = Image.open(root/'ground-normal.jpg').resize(size, Image.Resampling.BICUBIC)
rock = Image.open('public/terrain/trollveggen/cliff-surface.png').getchannel('R').resize(size, Image.Resampling.BICUBIC)
# Exclude snow at the upper left and bottom right. Keep joints vertical.
wall = Image.open(photo).crop((48, 695, 1904, 2551)).convert('L').resize(size, Image.Resampling.LANCZOS)
def blur(radius):
    return np.asarray(wall.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32)
def channel(x):
    return Image.fromarray(np.clip(np.rint(x), 0, 255).astype(np.uint8))

# Remove broad baked illumination. The alpha channel retains long joints.
# The third channel blends chipped edges with the existing grain scan.
fine, mid, broad = blur(1.2), blur(7), blur(48)
joints = channel(128 + 1.08*(fine-broad) + .64*(np.asarray(wall)-fine))
chips = channel(128 + .74*(np.asarray(rock, dtype=np.float32)-128) + .86*(np.asarray(wall)-mid))
out = photo.with_name('wall.tga')
Image.merge('RGBA', (*normal.split()[:2], chips, joints)).save(out)
subprocess.run([os.getenv('BASISU','basisu'), '-ktx2','-uastc','-uastc_level','3',
                '-ktx2_zstandard_level','15','-y_flip','-mipmap','-mip_slow','-linear',
                '-file',str(out),'-output_file',str(root/'troll-wall.ktx2')],check=True)
