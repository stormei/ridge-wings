"""Bake crest sun occlusion and measured riparian crowns. See the terrain source notes."""
import argparse
from math import cos, radians, sin, tan
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parents[1] / "public/terrain/trollveggen"
parser = argparse.ArgumentParser()
parser.add_argument("surface_tiff", help="Kartverket DOM export on the valley DTM grid")
args = parser.parse_args()

# Surveyed horizon along the light direction fitted to the aerial photograph.
crest = np.array(Image.open(root / "crest-dtm.png").convert("RGB"))
height = (crest[..., 0].astype(np.float32)*256 + crest[..., 1])*.1
height = np.asarray(Image.fromarray(height).resize((550,575), Image.Resampling.BOX))
rows, cols = height.shape
east_step = 111320*cos(radians(62.4835))*.044/cols
south_step = 111320*.021/rows
slope = np.zeros_like(height)
for distance in np.geomspace(6, 1400, 100):
    x = round(sin(radians(165))*distance/east_step)
    y = round(-cos(radians(165))*distance/south_step)
    near = np.s_[max(0,-y):min(rows,rows-y),max(0,-x):min(cols,cols-x)]
    far = np.s_[max(0,y):min(rows,rows+y),max(0,x):min(cols,cols+x)]
    np.maximum(slope[near], (height[far]-height[near])/np.hypot(x*east_step,y*south_step), out=slope[near])
occlusion = np.clip((slope-tan(radians(49)))/(tan(radians(51))-tan(radians(49))),0,1)
Image.fromarray(np.uint8(occlusion*255)).filter(ImageFilter.GaussianBlur(.65)).save(root/"crest-sun.png")

ground = np.fromfile(root/"valley-dtm.u16", dtype="<u2").reshape(800,840)*.1
surface = np.asarray(Image.open(args.surface_tiff))
if surface.shape != ground.shape:
    raise ValueError("DOM must match the valley DTM grid")
# Stand outlines traced in a 600 px north-up preview of valley-floor.jpg.
# Leave fields, railway, bridge approaches and gravel bars outside the stands.
stands = [
 [(360,104),(379,108),(381,136),(372,163),(367,193),(356,214),(351,197),(360,164)],
 [(350,268),(365,282),(374,303),(357,335),(340,359),(329,378),(304,393),(302,382),(325,358),(344,327)],
 [(388,348),(395,344),(387,372),(367,393),(341,402),(330,417),(318,425),(315,415),(325,396),(352,388),(375,371)],
 [(269,455),(285,435),(300,426),(310,429),(307,446),(280,467),(262,494),(255,531),(252,544),(243,533),(249,489)],
 [(252,470),(245,505),(239,533),(223,554),(188,561),(173,516),(209,480)],
 [(279,499),(299,475),(320,467),(337,468),(336,487),(317,495),(308,526),(288,541),(276,528)]
]
mask = Image.new("L",(600,600))
draw = ImageDraw.Draw(mask)
for stand in stands:
    draw.polygon(stand,fill=255)
j,i = np.indices(ground.shape)
lat = 62.536-(j+.5)*.056/800
lon = 7.709+(i+.5)*.126/840
x = ((lon+180)/360*65536-34174)*50
y = ((1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)*32768-18078)*50
inside = (x>=0)&(x<600)&(y>=0)&(y<600)
inside &= np.asarray(mask)[y.astype(int).clip(0,599),x.astype(int).clip(0,599)]>0
lift = np.where(inside & (surface-ground>=3) & (surface-ground<=35),surface-ground,0)
# Height plus its east/south gradients perturb geometry and lighting together.
dz,dx = np.gradient(lift,.056*111320/800,.126*111320*cos(radians(62.30))/840)
rgb = np.stack([lift*6,np.clip(dx,-3,3)*40+128,np.clip(dz,-3,3)*40+128],axis=-1)
Image.fromarray(np.uint8(np.rint(rgb))).save(root/"rauma-crowns.png")
print("Measured crown samples:",np.count_nonzero(lift),"peak metres:",lift.max())
